"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { JyutpingSyllable } from "../../../components/JyutpingSyllable";
import { SpeedCycleButton, usePlaybackSpeed } from "../../../components/SpeedCycleButton";
import { PROGRESS_EVENT } from "../../../components/SyncInit";
import { ToneContourGlyph } from "../../../components/ToneContourGlyph";
import { ToneLegend } from "../../../components/ToneLegend";
import { playAudioById, playToneExample, stopAudio } from "../../../lib/audio";
import {
  DIFFICULTY_INFO,
  loadDifficulty,
  loadRepetitionLevel,
  type DifficultyLevel,
  type PlaybackSpeed,
  type RepetitionLevel,
} from "../../../lib/display";
import {
  buildPlayRound,
  buildRetryStep,
  type ExerciseStep,
  type SessionTrack,
} from "../../../lib/exercises";
import {
  diagnoseChoiceMistake,
  diagnoseProductionMistake,
  diagnoseTileOrderMistake,
  diagnoseToneMistake,
  type DiagnosticFeedback,
} from "../../../lib/feedback";
import { gradeAnswer, gradePronunciation, type MatchResult } from "../../../lib/matching";
import {
  activeStageNumber,
  getSceneGateStatus,
  getSceneStages,
  getSceneStandard,
  LEVEL_ACCOMPLISHED_MASTERY,
} from "../../../lib/progression";
import {
  isRecognitionSupported,
  recognitionMessage,
  startListening,
  type RecognitionError,
  type RecognitionHandle,
} from "../../../lib/recognition";
import {
  playCorrectSfx,
  playFanfareSfx,
  playMissSfx,
  playPartialSfx,
  playPopSfx,
} from "../../../lib/sfx";
import {
  awardRoundCompletion,
  CERT_PASS_THRESHOLD,
  certifyLevel,
  loadProgress,
  recordActivityXp,
  recordMistake,
  recordVerdict,
  saveProgress,
  XP_PER_CORRECT,
  XP_PER_PARTIAL,
} from "../../../lib/srs";
import { pushProgress, pushStats } from "../../../lib/sync";
import { parseJyutping, TONE_INFO } from "../../../lib/tone";
import type { Tone, Verdict, VocabWord } from "../../../lib/types";
import { levelMeta, wordsForLevel } from "../../../lib/vocab";

const BLOCKED_ERRORS: RecognitionError[] = [
  "unsupported",
  "not-allowed",
  "service-blocked",
  "language",
];

const VERDICT_DOCK_STYLE: Record<Verdict, string> = {
  correct:
    "border-emerald-300 bg-emerald-50/95 dark:border-emerald-800 dark:bg-emerald-950/95",
  partial:
    "border-amber-300 bg-amber-50/95 dark:border-amber-800 dark:bg-amber-950/95",
  incorrect:
    "border-rose-300 bg-rose-50/95 dark:border-rose-800 dark:bg-rose-950/95",
};

const VERDICT_BTN_STYLE: Record<Verdict, string> = {
  correct:
    "border-emerald-700 bg-emerald-600 text-white hover:bg-emerald-500",
  partial:
    "border-amber-700 bg-amber-600 text-white hover:bg-amber-500",
  incorrect:
    "border-rose-700 bg-rose-600 text-white hover:bg-rose-500",
};

interface StepFeedback {
  verdict: Verdict;
  headline: string;
  detail: string;
  coachingTip?: string;
  xpGained: number;
  toneErrors?: number[];
  heard?: string;
  heardJyutping?: string;
  revealWord?: VocabWord;
  confusedWord?: VocabWord;
  toneContrast?: { guessed: Tone; actual: Tone; syllableText: string };
  queuedRetry?: boolean;
}

interface RoundMistakeNote {
  word: VocabWord;
  reason: string;
  tip: string;
}

interface CompletionSummary {
  stars: number;
  newlyStamped: boolean;
  bonusXp: number;
  totalRoundXp: number;
  streakDays: number;
  unlockedStageNumber: number | null;
  unlockedNextScene: boolean;
  masteryPct: number;
  accomplished: boolean;
  newlyCertified: boolean;
  isCertExam?: boolean;
  certPassed?: boolean;
  certScorePct?: number;
  missedWordIds: string[];
  mistakeNotes: RoundMistakeNote[];
}

function parseTrack(raw: string | null): SessionTrack {
  if (raw === "tones" || raw === "dictation" || raw === "repeat" || raw === "cert") return raw;
  return "play";
}

function parseDifficultyParam(raw: string | null): DifficultyLevel | null {
  if (raw === "beginner" || raw === "intermediate" || raw === "advanced") return raw;
  return null;
}

function parseReps(raw: string | null): RepetitionLevel | null {
  if (raw === "1") return 1;
  if (raw === "2") return 2;
  if (raw === "3") return 3;
  return null;
}

export function DictationSession({ level }: { level: number }) {
  const searchParams = useSearchParams();
  const track = parseTrack(searchParams.get("track"));
  const isCert = track === "cert";
  const skipToParam = searchParams.get("skipTo");
  const skipToLevel = skipToParam ? Number(skipToParam) : null;
  const stageParam = searchParams.get("stage");
  const parsedStage = stageParam ? Number(stageParam) : null;
  const repsParam = parseReps(searchParams.get("reps"));
  const difficultyParam = parseDifficultyParam(searchParams.get("difficulty"));

  const [steps, setSteps] = useState<ExerciseStep[] | null>(null);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("beginner");
  const [lockedReason, setLockedReason] = useState<string | null>(null);
  const [currentStageNum, setCurrentStageNum] = useState<number>(1);
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState<StepFeedback | null>(null);
  const [combo, setCombo] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [tally, setTally] = useState({ correct: 0, partial: 0, incorrect: 0 });
  const [missedWordIds, setMissedWordIds] = useState<string[]>([]);
  const [mistakeNotes, setMistakeNotes] = useState<RoundMistakeNote[]>([]);
  const [completion, setCompletion] = useState<CompletionSummary | null>(null);

  const [playing, setPlaying] = useState(false);
  const [speed] = usePlaybackSpeed();
  const [textOnly, setTextOnly] = useState(false);
  const [showToneRef, setShowToneRef] = useState(false);
  const [showDialogueHint, setShowDialogueHint] = useState(false);

  // Interactive step-local states
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);

  // Match Pairs state
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [selectedRightId, setSelectedRightId] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [matchWrongPair, setMatchWrongPair] = useState<{ left: string; right: string } | null>(null);
  const [matchMistakes, setMatchMistakes] = useState(0);

  // Tile Builder state
  const [pickedTileIds, setPickedTileIds] = useState<string[]>([]);

  // Speak & Dictation state
  const [answer, setAnswer] = useState("");
  const [canSpeak, setCanSpeak] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [micError, setMicError] = useState<RecognitionError | null>(null);
  const [micErrorCode, setMicErrorCode] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const micRef = useRef<RecognitionHandle | null>(null);
  const lastAutoplayedIdRef = useRef<string | null>(null);
  const speedRef = useRef<PlaybackSpeed>(1);
  const preRoundUnlockedStagesRef = useRef<number>(1);
  const preRoundNextSceneUnlockedRef = useRef<boolean>(false);
  const preRoundAccomplishedRef = useRef<boolean>(false);
  const retriedWordIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  const startNewRound = useCallback(
    (override?: {
      track?: SessionTrack;
      stageNumber?: number;
      reps?: RepetitionLevel;
      focusWordIds?: string[];
    }) => {
      const progress = loadProgress();
      const effectiveTrack = override?.track ?? track;
      const gate = getSceneGateStatus(level, progress);
      // Certification exams can be taken directly even on prerequisite scenes to skip ahead!
      if (!gate.unlocked && effectiveTrack !== "cert") {
        setLockedReason(gate.blockedReason ?? `Complete Scene ${level - 1} to unlock this scene.`);
        setSteps([]);
        return;
      }
      setLockedReason(null);

      const stages = getSceneStages(level, progress);
      preRoundUnlockedStagesRef.current = stages.filter((s) => s.unlocked).length;
      preRoundNextSceneUnlockedRef.current =
        level < 6 ? getSceneGateStatus(level + 1, progress).unlocked : false;
      preRoundAccomplishedRef.current = gate.accomplished;

      const stageToRun =
        override?.stageNumber ??
        (parsedStage && !Number.isNaN(parsedStage)
          ? parsedStage
          : activeStageNumber(level, progress));
      const repsToRun = override?.reps ?? repsParam ?? loadRepetitionLevel();
      const diffToRun = difficultyParam ?? loadDifficulty();
      setDifficulty(diffToRun);

      setCurrentStageNum(stageToRun);
      const nextSteps = buildPlayRound(level, progress, {
        track: effectiveTrack,
        stageNumber: stageToRun,
        reps: repsToRun,
        difficulty: diffToRun,
        focusWordIds: override?.focusWordIds,
      });

      setSteps(nextSteps);
      setIndex(0);
      setFeedback(null);
      setCombo(0);
      setSessionXp(0);
      setTally({ correct: 0, partial: 0, incorrect: 0 });
      setMissedWordIds([]);
      setMistakeNotes([]);
      retriedWordIdsRef.current = new Set();
      setCompletion(null);
      setSelectedOptionId(null);
      setPickedTileIds([]);
      setShowDialogueHint(false);
      setAnswer("");
      setMicError(null);
      setMicErrorCode(null);
      lastAutoplayedIdRef.current = null;
    },
    [difficultyParam, level, parsedStage, repsParam, track]
  );

  useEffect(() => {
    startNewRound();
    setCanSpeak(isRecognitionSupported());
  }, [startNewRound]);

  // Release microphone on unmount
  useEffect(() => () => micRef.current?.abort(), []);

  const step = steps?.[index] ?? null;

  // Reset Match Pairs selection whenever we land on a match-pairs step
  useEffect(() => {
    if (step?.kind === "match-pairs") {
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setMatchedIds([]);
      setMatchWrongPair(null);
      setMatchMistakes(0);
    }
  }, [step]);

  const playClip = useCallback(
    async (clipId: string, fallbackText: string, overrideRate?: PlaybackSpeed) => {
      setPlaying(true);
      try {
        await playAudioById(clipId, fallbackText, {
          onUnrecoverable: () => setTextOnly(true),
          rate: overrideRate ?? speedRef.current,
        });
      } catch {
        setTextOnly(true);
      } finally {
        setPlaying(false);
      }
    },
    []
  );

  // Autoplay ONLY when transitioning to a new step (index > 0).
  useEffect(() => {
    if (!step) return;
    if (step.kind === "dictation") {
      inputRef.current?.focus();
    }
    if (index === 0 || lastAutoplayedIdRef.current === step.id) return;
    lastAutoplayedIdRef.current = step.id;

    if (
      step.kind === "intro" ||
      step.kind === "listen-pick" ||
      step.kind === "tone-quiz" ||
      step.kind === "dictation" ||
      step.kind === "speak"
    ) {
      void playClip(step.word.id, step.word.traditional);
    } else if (step.kind === "dialogue-reply") {
      void playClip(step.dialogue.id, step.dialogue.promptTraditional);
    }
  }, [index, step, playClip]);

  const recordOutcome = useCallback(
    (
      verdict: Verdict,
      headline: string,
      detail: string,
      options?: {
        word?: VocabWord;
        extra?: Partial<MatchResult>;
        noPenalty?: boolean;
        diagnostic?: DiagnosticFeedback;
        allowInRoundRetry?: boolean;
        retryKind?: "listen-pick" | "pick-cantonese";
      }
    ) => {
      if (verdict === "correct") playCorrectSfx();
      else if (verdict === "partial") playPartialSfx();
      else playMissSfx();

      const baseXp =
        verdict === "correct" ? XP_PER_CORRECT : verdict === "partial" ? XP_PER_PARTIAL : 0;
      const xpGained = Math.round(baseXp * (DIFFICULTY_INFO[difficulty]?.xpMultiplier ?? 1));

      let queuedRetry = false;

      if (!options?.noPenalty) {
        setTally((c) => ({ ...c, [verdict]: c[verdict] + 1 }));
        setCombo((c) => (verdict === "correct" ? c + 1 : 0));
        setSessionXp((x) => x + xpGained);

        if (verdict !== "correct" && options?.word) {
          const missedWord = options.word;
          setMissedWordIds((prev) => (prev.includes(missedWord.id) ? prev : [...prev, missedWord.id]));
          if (options.diagnostic) {
            setMistakeNotes((prev) => {
              const filtered = prev.filter((n) => n.word.id !== missedWord.id);
              return [
                ...filtered,
                {
                  word: missedWord,
                  reason: options.diagnostic!.record.reason,
                  tip: options.diagnostic!.coachingTip,
                },
              ];
            });
          }
          // Adaptive in-round retry on regular rounds (never during formal Certification Tests!)
          if (
            !isCert &&
            verdict === "incorrect" &&
            options.allowInRoundRetry &&
            !retriedWordIdsRef.current.has(missedWord.id)
          ) {
            retriedWordIdsRef.current.add(missedWord.id);
            queuedRetry = true;
            setSteps((prev) =>
              prev
                ? [
                    ...prev,
                    buildRetryStep(
                      missedWord,
                      options.retryKind ?? "listen-pick",
                      difficulty === "advanced"
                    ),
                  ]
                : prev
            );
          }
        }

        if (!isCert) {
          const current = loadProgress();
          let next = options?.word
            ? recordVerdict(current, options.word.id, verdict)
            : recordActivityXp(current, verdict);
          if (verdict !== "correct" && options?.diagnostic) {
            next = recordMistake(next, options.diagnostic.record);
          }
          saveProgress(next);
          if (options?.word) {
            pushProgress(options.word.id, next.words[options.word.id]);
          }
          pushStats(next.stats);
          window.dispatchEvent(new Event(PROGRESS_EVENT));
        }
      }

      setFeedback({
        verdict,
        headline: options?.diagnostic ? options.diagnostic.headline : headline,
        detail: options?.diagnostic ? options.diagnostic.reason : detail,
        coachingTip: options?.diagnostic?.coachingTip,
        xpGained: options?.noPenalty || isCert ? 0 : xpGained,
        toneErrors: options?.extra?.toneErrors,
        heard: options?.extra?.heard,
        heardJyutping: options?.extra?.heardJyutping,
        revealWord: options?.word,
        confusedWord: options?.diagnostic?.confusedWord,
        toneContrast: options?.diagnostic?.toneContrast,
        queuedRetry,
      });
    },
    [difficulty, isCert]
  );

  const advance = useCallback(() => {
    micRef.current?.abort();
    micRef.current = null;
    setListening(false);
    setInterim("");
    setMicError(null);
    setMicErrorCode(null);
    setFeedback(null);
    setSelectedOptionId(null);
    setPickedTileIds([]);
    setShowDialogueHint(false);
    setAnswer("");
    setTextOnly(false);

    if (!steps) return;
    const nextIdx = index + 1;
    if (nextIdx >= steps.length) {
      const totalScored = tally.correct + tally.partial + tally.incorrect;
      const effectiveCorrect = tally.correct + tally.partial * 0.5;

      if (isCert) {
        const scoreRatio = totalScored > 0 ? effectiveCorrect / totalScored : 0;
        const certScorePct = Math.round(scoreRatio * 100);
        const certPassed = totalScored > 0 && scoreRatio >= CERT_PASS_THRESHOLD;
        const currentProgress = loadProgress();

        if (certPassed) {
          const certified = certifyLevel(currentProgress, level, wordsForLevel);
          saveProgress(certified.state);
          for (const wordId of certified.certifiedWordIds) {
            if (certified.state.words[wordId]) {
              pushProgress(wordId, certified.state.words[wordId]);
            }
          }
          pushStats(certified.state.stats);
          window.dispatchEvent(new Event(PROGRESS_EVENT));
          playFanfareSfx();

          setCompletion({
            stars: 3,
            newlyStamped: true,
            bonusXp: certified.bonusXp,
            totalRoundXp: certified.bonusXp,
            streakDays: certified.state.stats.streakDays,
            unlockedStageNumber: null,
            unlockedNextScene: level < 6,
            masteryPct: 100,
            accomplished: true,
            newlyCertified: true,
            isCertExam: true,
            certPassed: true,
            certScorePct,
            missedWordIds,
            mistakeNotes,
          });
        } else {
          playMissSfx();
          const curGate = getSceneGateStatus(level, currentProgress);
          setCompletion({
            stars: 1,
            newlyStamped: false,
            bonusXp: 0,
            totalRoundXp: 0,
            streakDays: currentProgress.stats.streakDays,
            unlockedStageNumber: null,
            unlockedNextScene: false,
            masteryPct: curGate.mastery,
            accomplished: curGate.accomplished,
            newlyCertified: false,
            isCertExam: true,
            certPassed: false,
            certScorePct,
            missedWordIds,
            mistakeNotes,
          });
        }
      } else {
        const result = awardRoundCompletion(loadProgress(), level, effectiveCorrect, totalScored);
        saveProgress(result.state);
        pushStats(result.state.stats);
        window.dispatchEvent(new Event(PROGRESS_EVENT));
        playFanfareSfx();

        // Check newly unlocked chronological stages, scenes & certification mastery!
        const postGate = getSceneGateStatus(level, result.state);
        const postUnlockedStages = getSceneStages(level, result.state).filter((s) => s.unlocked).length;
        const unlockedStageNumber =
          postUnlockedStages > preRoundUnlockedStagesRef.current ? postUnlockedStages : null;
        const postNextSceneUnlocked =
          level < 6 ? getSceneGateStatus(level + 1, result.state).unlocked : false;
        const unlockedNextScene = !preRoundNextSceneUnlockedRef.current && postNextSceneUnlocked;
        const newlyCertified = !preRoundAccomplishedRef.current && postGate.accomplished;

        setCompletion({
          stars: result.stars,
          newlyStamped: result.newlyStamped,
          bonusXp: result.bonusXp,
          totalRoundXp: sessionXp + result.bonusXp,
          streakDays: result.state.stats.streakDays,
          unlockedStageNumber,
          unlockedNextScene,
          masteryPct: postGate.mastery,
          accomplished: postGate.accomplished,
          newlyCertified,
          missedWordIds,
          mistakeNotes,
        });
      }
    }
    setIndex(nextIdx);
    if (typeof window !== "undefined") {
      try {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        window.scrollTo(0, 0);
      }
    }
  }, [index, isCert, level, missedWordIds, mistakeNotes, sessionXp, steps, tally]);

  const completeIntroStep = useCallback(
    (word: VocabWord) => {
      playPopSfx();
      const cur = loadProgress();
      const next = recordVerdict(cur, word.id, "partial");
      saveProgress(next);
      pushProgress(word.id, next.words[word.id]);
      pushStats(next.stats);
      setSessionXp((x) => x + XP_PER_PARTIAL);
      window.dispatchEvent(new Event(PROGRESS_EVENT));
      advance();
    },
    [advance]
  );

  // Desktop keyboard shortcuts: Enter/Space to continue, 1-4 to pick options, R to replay audio
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const inInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if (feedback) {
        if (event.key === "Enter" || (!inInput && event.key === " ")) {
          event.preventDefault();
          advance();
        }
        return;
      }

      if (!step || inInput) return;

      if (step.kind === "intro" && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        completeIntroStep(step.word);
        return;
      }

      if (event.key === "r" || event.key === "R") {
        if ("word" in step) {
          event.preventDefault();
          void playClip(step.word.id, step.word.traditional);
        } else if (step.kind === "dialogue-reply") {
          event.preventDefault();
          void playClip(step.dialogue.id, step.dialogue.promptTraditional);
        }
        return;
      }

      const num = Number(event.key);
      if (num >= 1 && num <= 6) {
        const optionIdx = num - 1;
        if (step.kind === "listen-pick" || step.kind === "pick-cantonese") {
          const opt = step.options[optionIdx];
          if (opt) {
            event.preventDefault();
            document
              .querySelector<HTMLButtonElement>(`[data-testid="option-${opt.id}"]`)
              ?.click();
          }
        } else if (step.kind === "dialogue-reply") {
          const opt = step.dialogue.options[optionIdx];
          if (opt) {
            event.preventDefault();
            document
              .querySelector<HTMLButtonElement>(`[data-testid="dialogue-opt-${opt.id}"]`)
              ?.click();
          }
        } else if (step.kind === "tone-quiz") {
          const toneChoice = step.toneChoices[optionIdx];
          if (toneChoice) {
            event.preventDefault();
            document
              .querySelector<HTMLButtonElement>(`[data-testid="tone-choice-${toneChoice}"]`)
              ?.click();
          }
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [advance, completeIntroStep, feedback, playClip, step]);

  function attemptMatch(leftId: string, rightId: string, matchWords: VocabWord[]) {
    if (leftId === rightId) {
      playCorrectSfx();
      const nextMatched = [...matchedIds, leftId];
      setMatchedIds(nextMatched);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setMatchWrongPair(null);

      const cur = loadProgress();
      const next = recordVerdict(cur, leftId, "correct");
      saveProgress(next);
      pushProgress(leftId, next.words[leftId]);
      pushStats(next.stats);

      if (nextMatched.length === matchWords.length) {
        const verdict: Verdict = matchMistakes <= 1 ? "correct" : "partial";
        recordOutcome(
          verdict,
          matchMistakes === 0 ? "Flawless match! ✨" : "All pairs matched!",
          matchMistakes === 0
            ? "You matched every Cantonese phrase without a single slip."
            : `Matched all ${matchWords.length} pairs with ${matchMistakes} gentle nudge${matchMistakes === 1 ? "" : "s"}.`
        );
      }
    } else {
      playMissSfx();
      setMatchMistakes((m) => m + 1);
      setMatchWrongPair({ left: leftId, right: rightId });
      window.setTimeout(() => {
        setMatchWrongPair(null);
        setSelectedLeftId(null);
        setSelectedRightId(null);
      }, 450);
    }
  }

  function startMicForWord(word: VocabWord) {
    if (feedback) return;
    if (listening) {
      // Tapping the mic again submits whatever was heard instead of discarding it!
      micRef.current?.stop();
      return;
    }
    // Stop any playing audio before grabbing the microphone (critical on Safari/iOS).
    stopAudio();
    setPlaying(false);
    setMicError(null);
    setMicErrorCode(null);
    setInterim("");
    setListening(true);
    micRef.current = startListening({
      onInterim: setInterim,
      onResult: (transcript, alternatives) => {
        micRef.current = null;
        setListening(false);
        setInterim("");
        setAnswer(transcript);
        try {
          const graded = gradePronunciation(transcript, word, alternatives);
          const diagnostic =
            graded.verdict !== "correct"
              ? diagnoseProductionMistake(word, "speak", graded.detail, graded.toneErrors)
              : undefined;
          recordOutcome(graded.verdict, "Sounds awesome! 🎤", graded.detail, {
            word,
            extra: graded,
            diagnostic,
          });
        } catch (error) {
          setMicError("unknown");
          setMicErrorCode((error as Error)?.message ?? "grade-failed");
        }
      },
      onError: (error, raw) => {
        micRef.current = null;
        setListening(false);
        setInterim("");
        setMicError(error);
        setMicErrorCode(raw ?? null);
      },
      onEnd: () => {
        micRef.current = null;
        setListening(false);
      },
    });
  }

  if (!steps) {
    return <p className="py-12 text-center text-sm text-stone-500">Setting up your round…</p>;
  }

  const meta = levelMeta(level);
  const standard = getSceneStandard(level);
  const nextSceneMeta = levelMeta(level + 1);
  const nextSceneStandard = nextSceneMeta ? getSceneStandard(nextSceneMeta.level) : null;

  if (lockedReason) {
    return (
      <div
        data-testid="scene-locked-gate"
        className="rounded-3xl border-2 border-dashed border-amber-300 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900"
      >
        <p className="text-4xl">🔒</p>
        <h1 className="mt-2 text-xl font-black">
          Scene {level} ({standard.cefr}) is Locked
        </h1>
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">{lockedReason}</p>
        <Link
          href={`/levels/${Math.max(1, level - 1)}`}
          className="mt-5 inline-flex min-h-[48px] items-center justify-center rounded-2xl border-b-4 border-rose-700 bg-rose-600 px-5 py-2.5 text-sm font-extrabold text-white"
        >
          Go to Scene {Math.max(1, level - 1)} →
        </Link>
      </div>
    );
  }

  // =========================================================================
  // Completion Celebration Screen
  // =========================================================================
  if (completion || index >= steps.length) {
    const summary = completion ?? {
      stars: 3,
      newlyStamped: false,
      bonusXp: 20,
      totalRoundXp: sessionXp,
      streakDays: 1,
      unlockedStageNumber: null,
      unlockedNextScene: false,
      masteryPct: 0,
      accomplished: false,
      newlyCertified: false,
      missedWordIds: [],
      mistakeNotes: [],
    };
    const nextUnlockedStage = summary.unlockedStageNumber;

    return (
      <div
        data-testid="session-complete"
        className="animate-pop rounded-3xl border-2 border-amber-300 bg-gradient-to-b from-amber-50 via-white to-rose-50/60 p-6 text-center shadow-md dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900"
      >
        <div
          className="mb-2 flex justify-center gap-2 text-4xl"
          aria-label={`${summary.stars} out of 3 stars`}
        >
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={
                n <= summary.stars
                  ? "animate-float text-amber-400 drop-shadow-sm"
                  : "text-stone-200 dark:text-slate-700"
              }
            >
              ★
            </span>
          ))}
        </div>

        <h1 className="text-2xl font-black text-stone-900 dark:text-stone-100">
          {summary.isCertExam
            ? summary.certPassed
              ? `🎓 ${standard.cefr} Certification Passed!`
              : "Almost There!"
            : "Round Complete! 🎉"}
        </h1>
        {summary.isCertExam ? (
          <p className="mt-1 text-sm font-bold text-stone-600 dark:text-stone-300">
            {summary.certPassed
              ? `You scored ${summary.certScorePct ?? 100}% — Scene ${level} is now 100% certified!`
              : `You scored ${summary.certScorePct ?? 0}% (need ${Math.round(CERT_PASS_THRESHOLD * 100)}% to certify and skip ahead).`}
          </p>
        ) : (
          <p className="mt-1 text-sm font-bold text-rose-600 dark:text-rose-400">
            hou2 sai1 lei6 aa3!{" "}
            <span className="font-han font-normal text-stone-500 dark:text-stone-400">好犀利呀</span>{" "}
            <span className="font-medium text-stone-500 dark:text-stone-400">(Awesome job!)</span>
          </p>
        )}

        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3 dark:border-slate-700 dark:bg-slate-800">
            <p className="text-[11px] font-bold uppercase text-amber-700 dark:text-amber-400">
              Earned
            </p>
            <p className="mt-0.5 text-lg font-black text-stone-900 dark:text-stone-100">
              +{summary.totalRoundXp} XP
            </p>
          </div>
          <div className="rounded-2xl border border-orange-200 bg-orange-50/80 p-3 dark:border-slate-700 dark:bg-slate-800">
            <p className="text-[11px] font-bold uppercase text-orange-700 dark:text-orange-400">
              Streak
            </p>
            <p className="mt-0.5 text-lg font-black text-stone-900 dark:text-stone-100">
              🔥 {summary.streakDays}d
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 dark:border-slate-700 dark:bg-slate-800">
            <p className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
              Score
            </p>
            <p className="mt-0.5 text-lg font-black text-stone-900 dark:text-stone-100">
              {tally.correct}/{tally.correct + tally.partial + tally.incorrect}
            </p>
          </div>
        </div>

        {/* Certification Mastery Progress */}
        <div
          data-testid="completion-mastery-box"
          className="mt-4 rounded-2xl border border-amber-200 bg-white/90 p-3.5 text-left dark:border-slate-800 dark:bg-slate-950/70"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
            <span className="text-stone-800 dark:text-stone-100">
              {summary.accomplished
                ? `🏆 ${standard.cefr} Certified!`
                : `${standard.cefr} Certification`}
            </span>
            <span className="text-amber-800 dark:text-amber-300">
              {summary.masteryPct}%
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-stone-200 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${
                summary.accomplished
                  ? "bg-emerald-500"
                  : "bg-gradient-to-r from-amber-400 to-rose-500"
              }`}
              style={{ width: `${summary.masteryPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-stone-600 dark:text-stone-400">
            {summary.newlyCertified
              ? `Congratulations! You reached 100% mastery and certified ${standard.cefr}.`
              : summary.accomplished
                ? `${standard.cefr} mastery complete—ready to keep moving forward!`
                : `Each correct answer levels up a phrase (0→5). Complete all stages and keep practicing until every phrase reaches 5/5 (100%) to certify.`}
          </p>
        </div>

        {nextUnlockedStage ? (
          <div
            data-testid="stage-unlocked-banner"
            className="animate-pop mt-3 rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-3.5 dark:border-emerald-700 dark:bg-emerald-950/40"
          >
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              🔓 Stage {nextUnlockedStage} Unlocked!
            </p>
            <p className="mt-0.5 text-xs text-emerald-900 dark:text-emerald-200">
              Ready for the next 4 phrases in {meta?.name ?? `Scene ${level}`}.
            </p>
          </div>
        ) : null}

        {summary.unlockedNextScene && nextSceneMeta && nextSceneStandard ? (
          <div
            data-testid="next-scene-unlocked-banner"
            className="animate-pop mt-3 rounded-2xl border-2 border-rose-400 bg-rose-50 p-3.5 dark:border-rose-700 dark:bg-rose-950/40"
          >
            <p className="text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300">
              🚀 New Level Unlocked!
            </p>
            <p className="mt-0.5 text-sm font-black text-stone-900 dark:text-stone-100">
              {nextSceneMeta.emoji} Scene {nextSceneMeta.level}: {nextSceneMeta.name} (
              {nextSceneStandard.cefr})
            </p>
          </div>
        ) : null}

        {summary.mistakeNotes.length > 0 ? (
          <div
            data-testid="round-coaching-recap"
            className="mt-4 rounded-2xl border-2 border-rose-200 bg-white p-4 text-left dark:border-rose-900/60 dark:bg-slate-950/70"
          >
            <p className="text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-400">
              🎯 Phrases to Lock In
            </p>
            <ul className="mt-2.5 space-y-2">
              {summary.mistakeNotes.map((note) => (
                <li
                  key={note.word.id}
                  className="flex items-start justify-between gap-2 rounded-xl bg-rose-50/60 p-2.5 dark:bg-slate-900"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                      {note.word.emoji} {note.word.jyutping}{" "}
                      <span className="font-han font-normal text-stone-500">
                        {note.word.traditional}
                      </span>{" "}
                      — {note.word.english}
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                      {note.reason}
                    </p>
                    <p className="mt-0.5 text-[11px] text-stone-600 dark:text-stone-400">
                      💡 {note.tip}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void playClip(note.word.id, note.word.traditional)}
                    aria-label={`Hear ${note.word.english}`}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs text-amber-900 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-200"
                  >
                    ▶
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Clean Progressive Actions: 1 Primary CTA + 1 Quiet Secondary Link */}
        <div className="mt-6 flex flex-col gap-2.5">
          {summary.isCertExam && summary.certPassed ? (
            (() => {
              const targetSkip =
                skipToLevel && skipToLevel > level && skipToLevel <= 6
                  ? skipToLevel
                  : level < 6
                    ? level + 1
                    : null;
              const targetMeta = targetSkip ? levelMeta(targetSkip) : null;
              const targetStd = targetSkip ? getSceneStandard(targetSkip) : null;
              return targetMeta && targetStd ? (
                <Link
                  href={`/levels/${targetMeta.level}`}
                  data-testid="skip-next-level-btn"
                  className="inline-flex min-h-[50px] w-full items-center justify-center rounded-xl border-b-4 border-emerald-700 bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-emerald-500 active:translate-y-0.5 active:border-b-0"
                >
                  Skip to Scene {targetMeta.level}: {targetMeta.name} ({targetStd.cefr}) →
                </Link>
              ) : (
                <Link
                  href="/"
                  className="inline-flex min-h-[50px] w-full items-center justify-center rounded-xl border-b-4 border-emerald-700 bg-emerald-600 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-emerald-500 active:translate-y-0.5 active:border-b-0"
                >
                  All Levels Certified — Back to Home 🏆
                </Link>
              );
            })()
          ) : summary.isCertExam && !summary.certPassed ? (
            <button
              type="button"
              data-testid="retake-cert-btn"
              onClick={() => startNewRound({ track: "cert" })}
              className="min-h-[50px] w-full rounded-xl border-b-4 border-rose-700 bg-rose-600 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
            >
              Retake {standard.cefr} Cert Test ▶
            </button>
          ) : nextUnlockedStage ? (
            <button
              type="button"
              data-testid="continue-next-stage-btn"
              onClick={() => startNewRound({ track: "play", stageNumber: nextUnlockedStage })}
              className="min-h-[50px] w-full rounded-xl border-b-4 border-rose-700 bg-rose-600 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
            >
              Continue to Stage {nextUnlockedStage} ▶
            </button>
          ) : summary.accomplished && nextSceneMeta && nextSceneStandard ? (
            <Link
              href={`/levels/${nextSceneMeta.level}`}
              className="inline-flex min-h-[50px] w-full items-center justify-center rounded-xl border-b-4 border-rose-700 bg-rose-600 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
            >
              Continue to Scene {nextSceneMeta.level} ({nextSceneStandard.cefr}) →
            </Link>
          ) : summary.missedWordIds.length > 0 ? (
            <button
              type="button"
              data-testid="repeat-missed-btn"
              onClick={() => startNewRound({ focusWordIds: summary.missedWordIds })}
              className="min-h-[50px] w-full rounded-xl border-b-4 border-rose-700 bg-rose-600 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
            >
              Practice Missed Phrases ({summary.missedWordIds.length}) ▶
            </button>
          ) : !summary.accomplished ? (
            <button
              type="button"
              data-testid="next-mastery-round-btn"
              onClick={() => startNewRound({ track: "repeat" })}
              className="min-h-[50px] w-full rounded-xl border-b-4 border-rose-700 bg-rose-600 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
            >
              Next Mastery Round ({summary.masteryPct}% → {LEVEL_ACCOMPLISHED_MASTERY}%) ▶
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startNewRound({ track: "repeat" })}
              className="min-h-[50px] w-full rounded-xl border-b-4 border-rose-700 bg-rose-600 px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
            >
              Practice Again ▶
            </button>
          )}

          {nextUnlockedStage && summary.missedWordIds.length > 0 ? (
            <button
              type="button"
              data-testid="repeat-missed-btn"
              onClick={() => startNewRound({ focusWordIds: summary.missedWordIds })}
              className="min-h-[42px] w-full rounded-xl text-xs font-bold text-amber-800 hover:underline dark:text-amber-300"
            >
              Or review {summary.missedWordIds.length} missed phrase
              {summary.missedWordIds.length === 1 ? "" : "s"} first
            </button>
          ) : null}

          <Link
            href={`/levels/${level}`}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border-2 border-stone-200 bg-white px-4 py-2 text-sm font-bold text-stone-700 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800 dark:text-stone-200"
          >
            Back to Scene
          </Link>
        </div>
      </div>
    );
  }

  if (!step) return null;

  const progressPct = Math.round((index / steps.length) * 100);
  const hideTileGloss = isCert || difficulty !== "beginner";
  const hideLiteralHints = isCert || difficulty !== "beginner";
  const hideDialoguePromptEnglish = isCert || difficulty !== "beginner";
  const hideDialogueOptionEnglish = isCert || difficulty === "advanced";

  return (
    <div
      data-testid="session-container"
      data-step-kind={step.kind}
      data-difficulty={difficulty}
      data-track={track}
      className={feedback ? "pb-44" : "pb-6"}
    >
      {/* Top Session Bar */}
      <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold">
        <Link
          href={`/levels/${level}`}
          className="inline-flex min-h-[40px] items-center rounded-lg px-1 text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
        >
          ✕ {meta ? `${meta.emoji} ${meta.name}` : `Scene ${level}`}
        </Link>

        <div className="flex items-center gap-1.5">
          {isCert ? (
            <span
              data-testid="cert-exam-badge"
              className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
            >
              🎓 {standard.cefr} Cert Test · {tally.correct}/{steps.length}
            </span>
          ) : (
            <>
              {difficulty !== "beginner" ? (
                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-extrabold text-violet-800 dark:bg-violet-950/70 dark:text-violet-300">
                  {DIFFICULTY_INFO[difficulty].badge}
                </span>
              ) : null}
              {combo >= 2 ? (
                <span
                  data-testid="combo-badge"
                  className="animate-pop rounded-full bg-orange-100 px-2.5 py-0.5 text-orange-700 dark:bg-orange-950 dark:text-orange-300"
                >
                  🔥 {combo} streak!
                </span>
              ) : null}
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                +{sessionXp} XP
              </span>
            </>
          )}
          <span className="text-stone-400">
            {index + 1}/{steps.length}
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2 overflow-hidden rounded-full bg-stone-200/80 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-[width] duration-300"
          style={{ width: `${Math.max(8, progressPct)}%` }}
        />
      </div>

      {/* Main Exercise Card */}
      <div className="animate-pop mt-3 rounded-3xl border-2 border-stone-200/90 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        {/* =============================================================== 1. INTRO */}
        {step.kind === "intro" ? (
          <div className="text-center">
            <span className="inline-block rounded-full bg-sky-100 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-700 dark:bg-sky-950 dark:text-sky-300">
              ✨ New Phrase · Stage {currentStageNum}
            </span>

            <div className="mt-2.5 text-4xl" aria-hidden="true">
              {step.word.emoji}
            </div>
            <h2 className="mt-1.5 text-xl font-black text-stone-900 sm:text-2xl dark:text-stone-100">
              {step.word.english}
            </h2>

            <div className="mt-3 flex flex-col items-center gap-1.5">
              <div className="flex flex-wrap justify-center gap-1.5 text-lg sm:text-xl">
                {parseJyutping(step.word.jyutping).map((syllable, pos) => (
                  <JyutpingSyllable key={`intro-${pos}`} syllable={syllable} />
                ))}
              </div>
              <p className="font-han text-lg text-stone-400 dark:text-stone-500">
                {step.word.traditional}
              </p>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                data-testid="play-audio-btn"
                onClick={() => void playClip(step.word.id, step.word.traditional)}
                disabled={playing}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border-b-4 border-amber-600 bg-amber-400 px-5 py-2 text-sm font-extrabold text-stone-900 transition hover:bg-amber-300 active:translate-y-0.5 active:border-b-0 disabled:opacity-60"
              >
                {playing ? "🔊 Playing…" : "🔊 Listen"}
              </button>
              <SpeedCycleButton
                speed={speed}
                onCycle={(next) => void playClip(step.word.id, step.word.traditional, next)}
              />
            </div>

            {step.word.literal || step.word.tip ? (
              <div className="mt-3.5 rounded-2xl bg-amber-50/80 p-3 text-left text-xs leading-relaxed text-stone-700 dark:bg-slate-800/80 dark:text-stone-300">
                {step.word.literal ? (
                  <p>
                    <strong className="text-amber-800 dark:text-amber-300">Literally:</strong>{" "}
                    &ldquo;{step.word.literal}&rdquo;
                  </p>
                ) : null}
                {step.word.tip ? (
                  <p className={step.word.literal ? "mt-1" : ""}>💡 {step.word.tip}</p>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              data-testid="intro-continue-btn"
              onClick={() => completeIntroStep(step.word)}
              className="mt-4 min-h-[48px] w-full rounded-2xl border-b-4 border-rose-700 bg-rose-600 px-4 py-2.5 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
            >
              Got it! Let&apos;s play →{" "}
              <span className="ml-1 hidden rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold sm:inline">
                Enter ↵
              </span>
            </button>
          </div>
        ) : null}

        {/* =============================================================== 2. LISTEN & PICK */}
        {step.kind === "listen-pick" ? (
          <div>
            {step.isRetry ? (
              <div className="mb-1.5 text-center">
                <span
                  data-testid="retry-badge"
                  className="inline-block rounded-full bg-amber-100 px-3 py-0.5 text-[11px] font-extrabold text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                >
                  🔁 Second Chance — Lock It In!
                </span>
              </div>
            ) : null}
            <p className="text-center text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              👂 Listen &amp; Pick the Meaning
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-testid="play-audio-btn"
                onClick={() => void playClip(step.word.id, step.word.traditional)}
                disabled={playing}
                aria-label="Play Cantonese phrase"
                className="flex h-16 w-16 items-center justify-center rounded-full border-b-4 border-rose-700 bg-rose-600 text-2xl text-white shadow-md transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0 disabled:opacity-60"
              >
                {playing ? "🔊" : "▶"}
              </button>
              <SpeedCycleButton speed={speed} onCycle={() => undefined} />
            </div>

            {textOnly ? (
              <p className="mt-2 text-center text-sm font-bold text-stone-700 dark:text-stone-300">
                {step.word.jyutping} ({step.word.traditional})
              </p>
            ) : null}

            <div className="mt-3.5 grid grid-cols-1 gap-2">
              {step.options.map((opt, optIdx) => {
                const isSelected = selectedOptionId === opt.id;
                const isRight = opt.id === step.word.id;
                let style =
                  "border-stone-200 bg-stone-50/70 hover:border-amber-400 hover:bg-amber-50/50 dark:border-slate-700 dark:bg-slate-800/70";
                if (feedback) {
                  if (isRight) {
                    style =
                      "border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200";
                  } else if (isSelected) {
                    style =
                      "animate-shake border-rose-400 bg-rose-50 text-rose-900 dark:bg-rose-950/50 dark:text-rose-200";
                  } else {
                    style = "border-stone-200 opacity-50 dark:border-slate-800";
                  }
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={feedback !== null}
                    data-testid={`option-${opt.id}`}
                    data-correct={isRight ? "true" : "false"}
                    onClick={() => {
                      setSelectedOptionId(opt.id);
                      if (isRight) {
                        recordOutcome(
                          "correct",
                          step.isRetry ? "Locked it in! 🔁🎉" : "Spot on! 🎉",
                          `${opt.jyutping} (${opt.traditional}) means "${opt.english}".`,
                          { word: step.word }
                        );
                      } else {
                        const diagnostic = diagnoseChoiceMistake(step.word, opt, "listen-pick");
                        recordOutcome("incorrect", diagnostic.headline, diagnostic.reason, {
                          word: step.word,
                          diagnostic,
                          allowInRoundRetry: !step.isRetry,
                          retryKind: "listen-pick",
                        });
                      }
                    }}
                    className={`flex min-h-[48px] w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition active:scale-[0.99] ${style}`}
                  >
                    <span className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-md border border-stone-300 bg-white text-[11px] font-bold text-stone-400 sm:inline-flex dark:border-slate-600 dark:bg-slate-900">
                      {optIdx + 1}
                    </span>
                    <span className="text-xl" aria-hidden="true">
                      {opt.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-sm font-bold">{opt.english}</span>
                      {feedback ? (
                        <span className="mt-0.5 block text-xs font-medium text-stone-500 dark:text-stone-400">
                          {opt.jyutping}{" "}
                          <span className="font-han">{opt.traditional}</span>
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* =============================================================== 3. PICK CANTONESE */}
        {step.kind === "pick-cantonese" ? (
          <div>
            {step.isRetry ? (
              <div className="mb-1.5 text-center">
                <span
                  data-testid="retry-badge"
                  className="inline-block rounded-full bg-amber-100 px-3 py-0.5 text-[11px] font-extrabold text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                >
                  🔁 Second Chance — Lock It In!
                </span>
              </div>
            ) : null}
            <p className="text-center text-xs font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              💬 How Do You Say This?
            </p>
            <div className="mt-2 text-center">
              <span className="text-3xl" aria-hidden="true">
                {step.word.emoji}
              </span>
              <h2 className="mt-1 text-lg font-black text-stone-900 sm:text-xl dark:text-stone-100">
                &ldquo;{step.word.english}&rdquo;
              </h2>
              {step.word.literal && !hideLiteralHints ? (
                <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                  Literally: &ldquo;{step.word.literal}&rdquo;
                </p>
              ) : null}
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-2">
              {step.options.map((opt, optIdx) => {
                const isSelected = selectedOptionId === opt.id;
                const isRight = opt.id === step.word.id;
                let style =
                  "border-stone-200 bg-stone-50/70 hover:border-teal-400 hover:bg-teal-50/40 dark:border-slate-700 dark:bg-slate-800/70";
                if (feedback) {
                  if (isRight) {
                    style = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50";
                  } else if (isSelected) {
                    style = "animate-shake border-rose-400 bg-rose-50 dark:bg-rose-950/50";
                  } else {
                    style = "border-stone-200 opacity-50 dark:border-slate-800";
                  }
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={feedback !== null}
                    data-testid={`option-${opt.id}`}
                    data-correct={isRight ? "true" : "false"}
                    onClick={() => {
                      setSelectedOptionId(opt.id);
                      void playClip(step.word.id, step.word.traditional);
                      if (isRight) {
                        recordOutcome(
                          "correct",
                          step.isRetry ? "Nailed it on the comeback! 🔁✨" : "Nailed it! ✨",
                          `"${step.word.english}" is ${step.word.jyutping}.`,
                          { word: step.word }
                        );
                      } else {
                        const diagnostic = diagnoseChoiceMistake(step.word, opt, "pick-cantonese");
                        recordOutcome("incorrect", diagnostic.headline, diagnostic.reason, {
                          word: step.word,
                          diagnostic,
                          allowInRoundRetry: !step.isRetry,
                          retryKind: "pick-cantonese",
                        });
                      }
                    }}
                    className={`flex min-h-[50px] w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition active:scale-[0.99] ${style}`}
                  >
                    <span className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-md border border-stone-300 bg-white text-[11px] font-bold text-stone-400 sm:inline-flex dark:border-slate-600 dark:bg-slate-900">
                      {optIdx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex flex-wrap gap-1 text-sm">
                          {parseJyutping(opt.jyutping).map((syl, pos) => (
                            <JyutpingSyllable
                              key={`${opt.id}-${pos}`}
                              syllable={syl}
                              showGlyph={false}
                            />
                          ))}
                        </span>
                        <span className="font-han text-base text-stone-400 dark:text-stone-500">
                          {opt.traditional}
                        </span>
                      </div>
                      {feedback ? (
                        <span
                          data-testid={`option-english-${opt.id}`}
                          className="mt-0.5 block text-xs font-semibold text-stone-600 dark:text-stone-300"
                        >
                          {opt.emoji} {opt.english}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* =============================================================== 4. MATCH PAIRS */}
        {step.kind === "match-pairs" ? (
          <div>
            <p className="text-center text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              🧩 Match the Pairs
            </p>

            <div className="mt-2.5 mb-1.5 grid grid-cols-2 gap-2 px-1 text-[11px] font-extrabold uppercase tracking-wider text-stone-400 dark:text-stone-500">
              <span>🔊 Cantonese</span>
              <span>Meaning</span>
            </div>

            <div
              data-testid="match-pairs-grid"
              className="grid grid-cols-2 auto-rows-fr gap-2"
            >
              {step.leftOrder.map((leftWord, rowIndex) => {
                const rightWord = step.rightOrder[rowIndex];
                const leftMatched = matchedIds.includes(leftWord.id);
                const leftSelected = selectedLeftId === leftWord.id;
                const leftWrong = matchWrongPair?.left === leftWord.id;

                const rightMatched = rightWord ? matchedIds.includes(rightWord.id) : false;
                const rightSelected = rightWord ? selectedRightId === rightWord.id : false;
                const rightWrong = rightWord ? matchWrongPair?.right === rightWord.id : false;

                return (
                  <Fragment key={`row-${rowIndex}`}>
                    <button
                      type="button"
                      disabled={leftMatched || feedback !== null}
                      data-testid={`match-left-${leftWord.id}`}
                      onClick={() => {
                        void playClip(leftWord.id, leftWord.traditional);
                        setSelectedLeftId(leftWord.id);
                        if (selectedRightId) {
                          attemptMatch(leftWord.id, selectedRightId, step.words);
                        }
                      }}
                      className={`relative flex h-full min-h-[64px] w-full flex-col items-center justify-center rounded-2xl border-2 px-2.5 py-2 text-center transition active:scale-[0.98] ${
                        leftMatched
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700 opacity-65 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : leftWrong
                            ? "animate-shake border-rose-500 bg-rose-50 dark:bg-rose-950/50"
                            : leftSelected
                              ? "border-amber-500 bg-amber-50 ring-2 ring-amber-400/40 dark:bg-amber-950/50"
                              : "border-stone-200 bg-white hover:border-amber-300 dark:border-slate-700 dark:bg-slate-800"
                      }`}
                    >
                      {leftMatched ? (
                        <span
                          aria-hidden="true"
                          className="absolute right-2 top-1.5 text-[11px] font-black text-emerald-600 dark:text-emerald-400"
                        >
                          ✓
                        </span>
                      ) : null}
                      <span className="text-sm font-extrabold leading-snug text-stone-900 dark:text-stone-100">
                        {leftWord.jyutping}
                      </span>
                      <span className="mt-0.5 font-han text-xs text-stone-400 dark:text-stone-500">
                        {leftWord.traditional}
                      </span>
                      {leftMatched ? (
                        <span className="mt-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          {leftWord.english}
                        </span>
                      ) : null}
                    </button>

                    {rightWord ? (
                      <button
                        type="button"
                        disabled={rightMatched || feedback !== null}
                        data-testid={`match-right-${rightWord.id}`}
                        onClick={() => {
                          playPopSfx();
                          setSelectedRightId(rightWord.id);
                          if (selectedLeftId) {
                            attemptMatch(selectedLeftId, rightWord.id, step.words);
                          }
                        }}
                        className={`relative flex h-full min-h-[64px] w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2.5 py-2 text-center text-xs font-bold transition active:scale-[0.98] sm:flex-row sm:gap-2 ${
                          rightMatched
                            ? "border-emerald-300 bg-emerald-50 text-emerald-700 opacity-65 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : rightWrong
                              ? "animate-shake border-rose-500 bg-rose-50 dark:bg-rose-950/50"
                              : rightSelected
                                ? "border-amber-500 bg-amber-50 ring-2 ring-amber-400/40 dark:bg-amber-950/50"
                                : "border-stone-200 bg-white hover:border-amber-300 dark:border-slate-700 dark:bg-slate-800"
                        }`}
                      >
                        {rightMatched ? (
                          <span
                            aria-hidden="true"
                            className="absolute right-2 top-1.5 text-[11px] font-black text-emerald-600 dark:text-emerald-400"
                          >
                            ✓
                          </span>
                        ) : null}
                        <span className="text-lg leading-none" aria-hidden="true">
                          {rightWord.emoji}
                        </span>
                        <span className="leading-snug">{rightWord.english}</span>
                      </button>
                    ) : null}
                  </Fragment>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* =============================================================== 5. TILE BUILDER */}
        {step.kind === "tile-build" ? (
          <div>
            <p className="text-center text-xs font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-400">
              🧱 Build the Phrase
            </p>
            <div className="mt-3 text-center">
              <span className="text-4xl" aria-hidden="true">
                {step.word.emoji}
              </span>
              <h2 className="mt-1 text-lg font-black text-stone-900 dark:text-stone-100">
                &ldquo;{step.word.english}&rdquo;
              </h2>
              {step.word.literal && !hideLiteralHints ? (
                <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                  Word order hint: &ldquo;{step.word.literal}&rdquo;
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void playClip(step.word.id, step.word.traditional)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-violet-100 px-3.5 text-xs font-bold text-violet-800 hover:bg-violet-200 dark:bg-violet-950 dark:text-violet-300"
                >
                  🔊 Hear a hint
                </button>
                <SpeedCycleButton speed={speed} onCycle={() => undefined} />
              </div>
            </div>

            {/* Answer Tray */}
            <div
              data-testid="tile-tray"
              className="mt-4 flex min-h-[68px] flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50/70 p-3 dark:border-slate-700 dark:bg-slate-950/60"
            >
              {pickedTileIds.length === 0 ? (
                <span className="text-xs font-medium text-stone-400">
                  Tap the tiles below in order…
                </span>
              ) : (
                pickedTileIds.map((tileId) => {
                  const tile = step.tiles.find((t) => t.id === tileId);
                  if (!tile) return null;
                  return (
                    <button
                      key={`picked-${tile.id}`}
                      type="button"
                      disabled={feedback !== null}
                      onClick={() => {
                        playPopSfx();
                        setPickedTileIds((prev) => prev.filter((id) => id !== tile.id));
                      }}
                      className="animate-pop rounded-xl border-2 border-violet-400 bg-violet-50 px-3 py-2 text-center shadow-sm dark:border-violet-500 dark:bg-violet-950/60"
                    >
                      <span className="block text-sm font-extrabold text-violet-900 dark:text-violet-200">
                        {tile.jyutping}
                      </span>
                      {!hideTileGloss ? (
                        <span className="block text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                          {tile.english}
                        </span>
                      ) : null}
                      <span className="block font-han text-[11px] text-violet-500/80 dark:text-violet-400/80">
                        {tile.traditional}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Tile Bank */}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {step.tiles.map((tile) => {
                const used = pickedTileIds.includes(tile.id);
                return (
                  <button
                    key={tile.id}
                    type="button"
                    disabled={used || feedback !== null}
                    data-testid={`tile-${tile.id}`}
                    onClick={() => {
                      playPopSfx();
                      setPickedTileIds((prev) => [...prev, tile.id]);
                    }}
                    className={`min-h-[54px] rounded-xl border-2 border-b-4 px-3.5 py-2 text-center transition ${
                      used
                        ? "border-stone-200 bg-stone-100 opacity-30 dark:border-slate-800 dark:bg-slate-900"
                        : "border-stone-300 bg-white hover:border-violet-400 active:translate-y-0.5 active:border-b-2 dark:border-slate-700 dark:bg-slate-800"
                    }`}
                  >
                    <span className="block text-sm font-extrabold text-stone-900 dark:text-stone-100">
                      {tile.jyutping}
                    </span>
                    {!hideTileGloss ? (
                      <span className="block text-[11px] font-semibold text-stone-600 dark:text-stone-300">
                        {tile.english}
                      </span>
                    ) : null}
                    <span className="block font-han text-[11px] text-stone-400 dark:text-stone-500">
                      {tile.traditional}
                    </span>
                  </button>
                );
              })}
            </div>

            {feedback === null ? (
              <button
                type="button"
                data-testid="tile-check-btn"
                disabled={pickedTileIds.length !== step.tiles.length}
                onClick={() => {
                  const builtChunks = pickedTileIds
                    .map((id) => step.tiles.find((t) => t.id === id))
                    .filter((t): t is NonNullable<typeof t> => Boolean(t));
                  const expectedChunks = step.word.chunks ?? [];
                  const built = builtChunks.map((c) => c.traditional).join("");
                  const expected = expectedChunks.map((c) => c.traditional).join("");
                  void playClip(step.word.id, step.word.traditional);
                  if (built === expected) {
                    recordOutcome(
                      "correct",
                      "Great sentence! 🧱✨",
                      `${step.word.jyutping} (${step.word.traditional}) — "${step.word.english}"`,
                      { word: step.word }
                    );
                  } else {
                    const diagnostic = diagnoseTileOrderMistake(
                      step.word,
                      builtChunks,
                      expectedChunks
                    );
                    recordOutcome("incorrect", diagnostic.headline, diagnostic.reason, {
                      word: step.word,
                      diagnostic,
                      allowInRoundRetry: true,
                      retryKind: "pick-cantonese",
                    });
                  }
                }}
                className="mt-5 min-h-[48px] w-full rounded-2xl border-b-4 border-violet-700 bg-violet-600 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-violet-500 active:translate-y-0.5 active:border-b-0 disabled:opacity-40"
              >
                Check phrase
              </button>
            ) : null}
          </div>
        ) : null}

        {/* =============================================================== 6. DIALOGUE REPLY */}
        {step.kind === "dialogue-reply" ? (
          <div>
            <p className="text-center text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              💬 Real Hong Kong Chat
            </p>
            <p className="mt-1.5 text-center text-xs font-medium text-stone-600 dark:text-stone-300">
              {step.dialogue.situation}
            </p>

            {/* Speaker Bubble */}
            <div className="mt-4 flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-2xl dark:bg-emerald-950/70">
                {step.dialogue.speakerEmoji}
              </div>
              <div className="flex-1 rounded-2xl rounded-tl-sm border-2 border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900 dark:bg-emerald-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                    {step.dialogue.speakerName}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="play-dialogue-btn"
                      onClick={() =>
                        void playClip(step.dialogue.id, step.dialogue.promptTraditional)
                      }
                      className="min-h-[36px] rounded-full bg-white px-3 py-1 text-xs font-bold text-emerald-700 shadow-sm hover:bg-emerald-100 dark:bg-slate-800 dark:text-emerald-300"
                    >
                      {playing ? "🔊 Playing…" : "🔊 Hear"}
                    </button>
                    <SpeedCycleButton
                      speed={speed}
                      onCycle={() => undefined}
                      className="!min-h-[36px] !px-2.5 !text-[11px]"
                    />
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1 text-base">
                  {parseJyutping(step.dialogue.promptJyutping).map((syl, pos) => (
                    <JyutpingSyllable key={`dlg-p-${pos}`} syllable={syl} showGlyph={false} />
                  ))}
                </div>
                <p className="mt-1 font-han text-sm text-stone-500 dark:text-stone-400">
                  {step.dialogue.promptTraditional}
                </p>
                {!hideDialoguePromptEnglish || showDialogueHint || feedback ? (
                  <p
                    data-testid="dialogue-english-prompt"
                    className="mt-2 border-t border-emerald-200/80 pt-1.5 text-xs font-semibold text-stone-700 dark:border-emerald-900 dark:text-stone-300"
                  >
                    &ldquo;{step.dialogue.promptEnglish}&rdquo;
                  </p>
                ) : !isCert ? (
                  <button
                    type="button"
                    onClick={() => setShowDialogueHint(true)}
                    className="mt-2 text-xs font-semibold text-emerald-700 underline dark:text-emerald-400"
                  >
                    Show English translation
                  </button>
                ) : null}
              </div>
            </div>

            <p className="mt-4 text-xs font-bold text-stone-500 dark:text-stone-400">
              How do you reply?
            </p>
            <div className="mt-2 space-y-2">
              {step.dialogue.options.map((opt, optIdx) => {
                const isSelected = selectedOptionId === opt.id;
                const isRight = opt.id === step.dialogue.correctOptionId;
                let style =
                  "border-stone-200 bg-white hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800";
                if (feedback) {
                  if (isRight) {
                    style = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50";
                  } else if (isSelected) {
                    style = "animate-shake border-rose-400 bg-rose-50 dark:bg-rose-950/50";
                  } else {
                    style = "border-stone-200 opacity-50 dark:border-slate-800";
                  }
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={feedback !== null}
                    data-testid={`dialogue-opt-${opt.id}`}
                    data-correct={isRight ? "true" : "false"}
                    onClick={() => {
                      setSelectedOptionId(opt.id);
                      if (isRight) {
                        recordOutcome("correct", "Natural Cantonese! 💬", opt.explanation);
                      } else {
                        recordOutcome("incorrect", "Not quite for this moment!", opt.explanation);
                      }
                    }}
                    className={`flex w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition active:scale-[0.99] ${style}`}
                  >
                    <span className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-md border border-stone-300 bg-white text-[11px] font-bold text-stone-400 sm:inline-flex dark:border-slate-600 dark:bg-slate-900">
                      {optIdx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                        {opt.jyutping}
                      </p>
                      <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                        <span className="font-han">{opt.traditional}</span>
                        {!hideDialogueOptionEnglish || feedback ? (
                          <>
                            {" "}
                            ·{" "}
                            <span className="font-semibold text-stone-700 dark:text-stone-300">
                              {opt.english}
                            </span>
                          </>
                        ) : null}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* =============================================================== 7. TONE DETECTIVE */}
        {step.kind === "tone-quiz" ? (
          <div className="text-center">
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              🎵 Tone Detective
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              Listen closely! Which tone melody belongs on the highlighted syllable?
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-testid="play-audio-btn"
                onClick={() => void playClip(step.word.id, step.word.traditional)}
                disabled={playing}
                className="flex h-16 w-16 items-center justify-center rounded-full border-b-4 border-amber-600 bg-amber-400 text-2xl text-stone-900 shadow-sm transition hover:bg-amber-300 active:translate-y-0.5 active:border-b-0"
              >
                {playing ? "🔊" : "▶"}
              </button>
              <SpeedCycleButton speed={speed} onCycle={() => undefined} />
            </div>

            <p className="mt-3 text-sm font-bold text-stone-700 dark:text-stone-300">
              {step.word.emoji} {step.word.english} ·{" "}
              <span className="font-han text-stone-400 dark:text-stone-500">
                {step.word.traditional}
              </span>
            </p>

            <div className="mt-3 flex flex-wrap justify-center gap-2 text-lg">
              {parseJyutping(step.word.jyutping).map((syl, pos) =>
                pos === step.syllableIndex && !feedback ? (
                  <span
                    key={`mystery-${pos}`}
                    className="inline-flex items-center gap-1 rounded-xl border-2 border-amber-500 bg-amber-100 px-3 py-1 font-extrabold text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                  >
                    {syl.base}
                    <span className="rounded bg-amber-500 px-1.5 text-sm text-white">?</span>
                  </span>
                ) : (
                  <JyutpingSyllable key={`tq-${pos}`} syllable={syl} />
                )
              )}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {step.toneChoices.map((toneChoice: Tone) => {
                const info = TONE_INFO[toneChoice];
                const isRight = toneChoice === step.correctTone;
                const isSelected = selectedOptionId === String(toneChoice);
                return (
                  <button
                    key={toneChoice}
                    type="button"
                    disabled={feedback !== null}
                    data-testid={`tone-choice-${toneChoice}`}
                    data-correct={isRight ? "true" : "false"}
                    onClick={() => {
                      setSelectedOptionId(String(toneChoice));
                      if (isRight) {
                        recordOutcome(
                          "correct",
                          `Good ears! Tone ${toneChoice} 🎵`,
                          `Tone ${toneChoice} is ${info.contour} (like ${info.example.jyutping} ${info.example.traditional}).`,
                          { word: step.word }
                        );
                      } else {
                        const diagnostic = diagnoseToneMistake(
                          step.word,
                          step.syllableIndex,
                          toneChoice,
                          step.correctTone
                        );
                        recordOutcome("partial", diagnostic.headline, diagnostic.reason, {
                          word: step.word,
                          extra: { toneErrors: [step.syllableIndex] },
                          diagnostic,
                        });
                      }
                    }}
                    className={`flex min-h-[60px] items-center gap-2.5 rounded-2xl border-2 px-3 py-2.5 text-left transition active:scale-[0.98] ${
                      feedback
                        ? isRight
                          ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50"
                          : isSelected
                            ? "animate-shake border-rose-400 bg-rose-50 dark:bg-rose-950/50"
                            : "border-stone-200 opacity-50 dark:border-slate-800"
                        : `${info.bg} ${info.border} hover:brightness-95`
                    }`}
                  >
                    <ToneContourGlyph tone={toneChoice} className="shrink-0" />
                    <div className="min-w-0">
                      <div className={`text-sm font-extrabold ${info.text}`}>Tone {toneChoice}</div>
                      <div className="truncate text-[11px] font-medium text-stone-600 dark:text-stone-400">
                        {info.contour} · {info.example.jyutping} ({info.example.english})
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* =============================================================== 8. SPEAK IT */}
        {step.kind === "speak" ? (
          <div className="text-center">
            <p className="text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              🎤 Say It Out Loud!
            </p>
            <div className="mt-3 text-4xl" aria-hidden="true">
              {step.word.emoji}
            </div>
            <p className="mt-1 text-base font-extrabold text-stone-900 dark:text-stone-100">
              {step.word.english}
            </p>
            {step.word.literal ? (
              <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                Literally: &ldquo;{step.word.literal}&rdquo;
              </p>
            ) : null}

            <div className="mt-3 rounded-2xl border border-stone-200 bg-stone-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex flex-wrap justify-center gap-1.5 text-lg">
                {parseJyutping(step.word.jyutping).map((syl, pos) => (
                  <JyutpingSyllable key={`sp-${pos}`} syllable={syl} />
                ))}
              </div>
              <p className="mt-2 font-han text-xl text-stone-500 dark:text-stone-400">
                {step.word.traditional}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void playClip(step.word.id, step.word.traditional)}
                disabled={playing}
                className="min-h-[44px] rounded-full border-2 border-stone-200 bg-white px-4 text-xs font-bold text-stone-700 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800 dark:text-stone-200"
              >
                {playing ? "🔊 Playing…" : "🔊 Hear example"}
              </button>
              <SpeedCycleButton speed={speed} onCycle={() => undefined} />
            </div>

            {canSpeak ? (
              <div className="mt-4">
                <button
                  type="button"
                  data-testid="speak-mic-btn"
                  onClick={() => startMicForWord(step.word)}
                  disabled={feedback !== null}
                  className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full border-4 text-2xl transition active:scale-95 disabled:opacity-50 ${
                    listening
                      ? "animate-pulse border-rose-500 bg-rose-100 dark:bg-rose-950"
                      : "border-rose-300 bg-rose-50 hover:border-rose-500 dark:border-rose-800 dark:bg-rose-950/40"
                  }`}
                  aria-label={listening ? "Tap to finish and check" : "Tap to speak"}
                >
                  {listening ? "⏹" : "🎤"}
                </button>
                <p className="mt-2 text-xs font-semibold text-stone-600 dark:text-stone-300">
                  {listening
                    ? interim
                      ? `Heard: "${interim}" — tap stop to check now`
                      : "Listening… say the phrase, then pause or tap stop"
                    : "Tap the mic and say the phrase!"}
                </p>
                {listening ? (
                  <button
                    type="button"
                    onClick={() => {
                      micRef.current?.abort();
                      micRef.current = null;
                      setListening(false);
                      setInterim("");
                    }}
                    className="mt-1.5 text-[11px] font-semibold text-stone-400 underline hover:text-stone-600"
                  >
                    Cancel listening
                  </button>
                ) : null}
                {micError ? (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {recognitionMessage(micError)}
                    {micErrorCode && BLOCKED_ERRORS.includes(micError) ? ` (${micErrorCode})` : ""}
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-4 text-xs text-stone-500 dark:text-stone-400">
                Voice check works in Safari (iOS/Mac) and Chrome/Edge—try saying it out loud to
                yourself!
              </p>
            )}

            {feedback === null ? (
              <button
                type="button"
                data-testid="skip-speak-btn"
                onClick={() => {
                  playPopSfx();
                  advance();
                }}
                className="mt-4 min-h-[44px] w-full rounded-xl border-2 border-stone-200 px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-50 dark:border-slate-700 dark:text-stone-300 dark:hover:bg-slate-800"
              >
                {canSpeak ? "Can't speak right now — continue →" : "I said it out loud! Continue →"}
              </button>
            ) : null}
          </div>
        ) : null}

        {/* =============================================================== 9. DICTATION */}
        {step.kind === "dictation" ? (
          <div>
            <p className="text-center text-xs font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              ⌨️ Dictation Challenge
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                data-testid="play-audio-btn"
                onClick={() => void playClip(step.word.id, step.word.traditional)}
                disabled={playing}
                aria-label="Play audio"
                className="flex h-16 w-16 items-center justify-center rounded-full border-b-4 border-rose-700 bg-rose-600 text-2xl text-white transition active:translate-y-0.5 active:border-b-0 disabled:opacity-60"
              >
                {playing ? "🔊" : "▶"}
              </button>
              <SpeedCycleButton speed={speed} onCycle={() => undefined} />
            </div>
            <p className="mt-3 text-center text-base font-extrabold text-stone-900 dark:text-stone-100">
              {step.word.emoji} &ldquo;{step.word.english}&rdquo;
            </p>
            <p className="mt-1 text-center text-xs text-stone-500 dark:text-stone-400">
              Type Jyutping (e.g. <code>nei5 hou2</code>) or characters.
            </p>

            <form
              className="mt-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (feedback) {
                  advance();
                  return;
                }
                const graded = gradeAnswer(answer, step.word);
                const diagnostic =
                  graded.verdict !== "correct"
                    ? diagnoseProductionMistake(step.word, "dictation", graded.detail, graded.toneErrors)
                    : undefined;
                recordOutcome(graded.verdict, "Exact match! 🎉", graded.detail, {
                  word: step.word,
                  extra: graded,
                  diagnostic,
                });
              }}
            >
              <input
                ref={inputRef}
                type="text"
                data-testid="dictation-input"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                readOnly={feedback !== null}
                placeholder="Type Jyutping (e.g. nei5 hou2)…"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="w-full rounded-2xl border-2 border-stone-200 bg-stone-50 px-4 py-3 text-center font-medium outline-none focus:border-rose-400 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:focus:border-rose-400"
              />
              {feedback === null ? (
                <button
                  type="submit"
                  data-testid="dictation-submit-btn"
                  className="mt-3 min-h-[48px] w-full rounded-2xl border-b-4 border-rose-700 bg-rose-600 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
                >
                  Check answer
                </button>
              ) : null}
            </form>

            {feedback === null ? (
              <button
                type="button"
                onClick={() =>
                  recordOutcome(
                    "incorrect",
                    "No worries — here it is!",
                    "Listen again and remember the melody.",
                    { word: step.word }
                  )
                }
                className="mt-2.5 w-full text-center text-xs font-semibold text-stone-500 underline dark:text-stone-400"
              >
                Show me the answer
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Collapsible 6-Tone Reference (keeps every exercise compact on one screen) */}
      <div className="mt-3">
        {showToneRef ? (
          <div>
            <button
              type="button"
              data-testid="session-tone-toggle"
              onClick={() => setShowToneRef(false)}
              className="mb-2 text-xs font-bold text-stone-500 hover:text-stone-800 dark:text-stone-400"
            >
              Hide 6-tone reference ▴
            </button>
            <ToneLegend />
          </div>
        ) : (
          <button
            type="button"
            data-testid="session-tone-toggle"
            onClick={() => setShowToneRef(true)}
            className="flex min-h-[40px] w-full items-center justify-between rounded-2xl border border-stone-200 bg-white/80 px-4 py-1.5 text-xs font-bold text-stone-500 transition hover:border-amber-300 hover:text-stone-800 dark:border-slate-800 dark:bg-slate-900 dark:text-stone-400"
          >
            <span>🎵 6 Cantonese Tones Reference</span>
            <span>Show ▾</span>
          </button>
        )}
      </div>

      {/* Zero-Scroll Sticky Bottom Feedback Dock */}
      {feedback ? (
        <div
          data-testid="step-feedback"
          data-verdict={feedback.verdict}
          className={`animate-slide-up fixed inset-x-0 bottom-0 z-30 border-t-2 shadow-[0_-8px_28px_rgba(0,0,0,0.12)] backdrop-blur-md ${VERDICT_DOCK_STYLE[feedback.verdict]}`}
        >
          <div className="mx-auto w-full max-w-2xl px-4 pt-3 pb-[calc(0.85rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <h3 className="truncate text-sm font-black text-stone-900 dark:text-stone-100">
                  {feedback.headline}
                </h3>
                {feedback.xpGained > 0 ? (
                  <span className="shrink-0 rounded-full bg-amber-200/90 px-2 py-0.5 text-[11px] font-extrabold text-amber-900 dark:bg-amber-900 dark:text-amber-200">
                    +{feedback.xpGained} XP
                  </span>
                ) : null}
              </div>

              {feedback.revealWord ? (
                <button
                  type="button"
                  onClick={() =>
                    void playClip(feedback.revealWord!.id, feedback.revealWord!.traditional)
                  }
                  aria-label={`Replay ${feedback.revealWord.english}`}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-stone-200/80 bg-white/90 text-xs shadow-sm transition hover:bg-white active:scale-95 dark:border-slate-700 dark:bg-slate-900"
                >
                  🔊
                </button>
              ) : null}
            </div>

            {/* Compact, bounded details so Continue stays pinned on screen without scrolling */}
            <div className="mt-1.5 max-h-[30vh] space-y-2 overflow-y-auto">
              {feedback.verdict === "correct" && feedback.revealWord ? (
                <p className="text-xs font-semibold text-stone-700 dark:text-stone-200">
                  <span className="font-extrabold text-stone-900 dark:text-stone-100">
                    {feedback.revealWord.jyutping}
                  </span>{" "}
                  <span className="font-han text-stone-500 dark:text-stone-400">
                    {feedback.revealWord.traditional}
                  </span>{" "}
                  — {feedback.revealWord.english}
                </p>
              ) : (
                <>
                  <p className="text-xs leading-snug text-stone-700 dark:text-stone-300">
                    {feedback.detail}
                  </p>

                  {feedback.revealWord ? (
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white/80 px-2.5 py-1.5 text-xs dark:bg-slate-900/75">
                      <span className="flex flex-wrap gap-1">
                        {parseJyutping(feedback.revealWord.jyutping).map((syl, pos) => (
                          <JyutpingSyllable
                            key={`rev-${pos}`}
                            syllable={syl}
                            showGlyph={false}
                            flagged={feedback.toneErrors?.includes(pos)}
                          />
                        ))}
                      </span>
                      <span className="font-han text-stone-500 dark:text-stone-400">
                        {feedback.revealWord.traditional}
                      </span>
                      <span className="font-bold text-stone-700 dark:text-stone-200">
                        — {feedback.revealWord.english}
                      </span>
                    </div>
                  ) : null}

                  {feedback.coachingTip ? (
                    <p
                      data-testid="coaching-tip"
                      className="rounded-xl bg-white/75 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-stone-800 dark:bg-slate-900/70 dark:text-stone-200"
                    >
                      💡 {feedback.coachingTip}
                    </p>
                  ) : null}

                  {feedback.confusedWord && feedback.revealWord ? (
                    <div
                      data-testid="ab-phrase-contrast"
                      className="grid grid-cols-2 gap-1.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void playClip(
                            feedback.confusedWord!.id,
                            feedback.confusedWord!.traditional
                          )
                        }
                        className="flex min-h-[40px] items-center justify-between gap-1.5 rounded-xl border border-rose-300 bg-white/90 px-2.5 py-1.5 text-left text-[11px] transition hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900"
                      >
                        <span className="min-w-0 truncate">
                          <span className="block text-[9px] font-bold uppercase text-rose-600 dark:text-rose-400">
                            You picked
                          </span>
                          <span className="font-bold text-stone-900 dark:text-stone-100">
                            {feedback.confusedWord.jyutping}
                          </span>
                        </span>
                        <span className="shrink-0">🔊</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void playClip(feedback.revealWord!.id, feedback.revealWord!.traditional)
                        }
                        className="flex min-h-[40px] items-center justify-between gap-1.5 rounded-xl border border-emerald-400 bg-white/90 px-2.5 py-1.5 text-left text-[11px] transition hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900"
                      >
                        <span className="min-w-0 truncate">
                          <span className="block text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                            Correct
                          </span>
                          <span className="font-bold text-stone-900 dark:text-stone-100">
                            {feedback.revealWord.jyutping}
                          </span>
                        </span>
                        <span className="shrink-0">🔊</span>
                      </button>
                    </div>
                  ) : null}

                  {feedback.toneContrast ? (
                    <div
                      data-testid="ab-tone-contrast"
                      className="grid grid-cols-2 gap-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => void playToneExample(feedback.toneContrast!.guessed)}
                        className="flex min-h-[40px] items-center justify-between gap-1 rounded-xl border border-rose-300 bg-white/90 px-2.5 py-1.5 text-left text-[11px] font-bold text-stone-800 hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:text-stone-200"
                      >
                        <span className="truncate">
                          Tone {feedback.toneContrast.guessed}{" "}
                          {TONE_INFO[feedback.toneContrast.guessed].arrow} (guessed)
                        </span>
                        <span className="shrink-0">🔊</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void playToneExample(feedback.toneContrast!.actual)}
                        className="flex min-h-[40px] items-center justify-between gap-1 rounded-xl border border-emerald-400 bg-white/90 px-2.5 py-1.5 text-left text-[11px] font-bold text-stone-800 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-stone-200"
                      >
                        <span className="truncate">
                          Tone {feedback.toneContrast.actual}{" "}
                          {TONE_INFO[feedback.toneContrast.actual].arrow} (actual)
                        </span>
                        <span className="shrink-0">🔊</span>
                      </button>
                    </div>
                  ) : null}

                  {feedback.queuedRetry ? (
                    <p
                      data-testid="queued-retry-notice"
                      className="text-[11px] font-bold text-amber-800 dark:text-amber-300"
                    >
                      🔁 Coming back at the end of this round so you can lock it in!
                    </p>
                  ) : null}

                  {feedback.heard ? (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400">
                      Heard: <span className="font-han">{feedback.heard}</span>
                      {feedback.heardJyutping ? ` · ${feedback.heardJyutping}` : ""}
                    </p>
                  ) : null}
                </>
              )}
            </div>

            <button
              type="button"
              data-testid="next-step-btn"
              onClick={advance}
              className={`mt-2.5 min-h-[48px] w-full rounded-2xl border-b-4 px-4 py-2.5 text-sm font-extrabold transition active:translate-y-0.5 active:border-b-0 ${VERDICT_BTN_STYLE[feedback.verdict]}`}
            >
              {index + 1 >= steps.length ? "Finish Round 🎉" : "Continue →"}{" "}
              <span className="ml-1 hidden rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold sm:inline">
                Enter ↵
              </span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
