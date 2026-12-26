"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { JyutpingSyllable } from "../components/JyutpingSyllable";
import { SpeedCycleButton, usePlaybackSpeed } from "../components/SpeedCycleButton";
import { PROGRESS_EVENT } from "../components/SyncInit";
import { ToneContourGlyph } from "../components/ToneContourGlyph";
import { playAudioById } from "../lib/audio";
import {
  DIFFICULTY_INFO,
  saveDifficulty,
  type PlaybackSpeed,
} from "../lib/display";
import {
  buildNextPlacementStep,
  computePlacementResult,
  createPlacementState,
  PLACEMENT_MAX_QUESTIONS,
  recordPlacementAnswer,
  type PlacementResult,
  type PlacementState,
  type PlacementStep,
} from "../lib/placement";
import { getSceneStandard } from "../lib/progression";
import { playCorrectSfx, playFanfareSfx, playMissSfx, playPopSfx } from "../lib/sfx";
import { certifyLevel, loadProgress, saveProgress } from "../lib/srs";
import { pushProgress, pushStats } from "../lib/sync";
import { parseJyutping, TONE_INFO } from "../lib/tone";
import type { Tone } from "../lib/types";
import { levelMeta, wordsForLevel } from "../lib/vocab";

interface StepBanner {
  correct: boolean;
  headline: string;
  detail: string;
  audioId?: string;
  audioFallback?: string;
}

export function PlacementSession() {
  const router = useRouter();
  const [started, setStarted] = useState(false);
  const [state, setState] = useState<PlacementState>(() => createPlacementState());
  const [step, setStep] = useState<PlacementStep | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [banner, setBanner] = useState<StepBanner | null>(null);
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [applying, setApplying] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed] = usePlaybackSpeed();
  const speedRef = useRef<PlaybackSpeed>(1);
  const lastAutoplayedIdRef = useRef<string | null>(null);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  const playClip = useCallback(
    async (clipId: string, fallbackText: string, overrideRate?: PlaybackSpeed) => {
      setPlaying(true);
      try {
        await playAudioById(clipId, fallbackText, {
          rate: overrideRate ?? speedRef.current,
        });
      } catch {
        // Degrade silently without locking playback state
      } finally {
        setPlaying(false);
      }
    },
    []
  );

  function startEvaluation() {
    playPopSfx();
    const fresh = createPlacementState();
    const firstStep = buildNextPlacementStep(fresh);
    setState(fresh);
    setStep(firstStep);
    setSelectedId(null);
    setBanner(null);
    setResult(null);
    lastAutoplayedIdRef.current = null;
    setStarted(true);
  }

  // Autoplay when transitioning to a new audio step
  useEffect(() => {
    if (!started || !step || lastAutoplayedIdRef.current === step.id) return;
    lastAutoplayedIdRef.current = step.id;
    if (step.kind === "listen-pick" || step.kind === "tone-quiz") {
      void playClip(step.word.id, step.word.traditional);
    } else if (step.kind === "dialogue-reply") {
      void playClip(step.dialogue.id, step.dialogue.promptTraditional);
    }
  }, [playClip, started, step]);

  const handleAnswer = useCallback(
    (choiceId: string, correct: boolean, detail: string) => {
      if (!step || banner) return;
      setSelectedId(choiceId);
      if (correct) playCorrectSfx();
      else playMissSfx();

      const nextState = recordPlacementAnswer(state, step, correct);
      setState(nextState);

      const nextStd = getSceneStandard(nextState.currentProbeLevel);
      const directionNote = nextState.done
        ? "Triangulation complete!"
        : nextState.currentProbeLevel > step.probeLevel
          ? `Stepping up → ${nextStd.cefr}`
          : nextState.currentProbeLevel < step.probeLevel
            ? `Adjusting → ${nextStd.cefr}`
            : `Confirming ${nextStd.cefr}`;

      setBanner({
        correct,
        headline: correct ? `Correct! · ${directionNote}` : `Not quite · ${directionNote}`,
        detail,
        audioId: "word" in step ? step.word.id : step.dialogue.id,
        audioFallback: "word" in step ? step.word.traditional : step.dialogue.promptTraditional,
      });
    },
    [banner, state, step]
  );

  const handleContinue = useCallback(() => {
    if (!banner) return;
    setBanner(null);
    setSelectedId(null);

    if (state.done) {
      playFanfareSfx();
      setResult(computePlacementResult(state));
      setStep(null);
    } else {
      setStep(buildNextPlacementStep(state));
    }
    if (typeof window !== "undefined") {
      try {
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch {
        window.scrollTo(0, 0);
      }
    }
  }, [banner, state]);

  // Keyboard shortcuts: Enter/Space to continue, 1-6 to pick, R to replay
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!started || result) return;
      if (banner) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleContinue();
        }
        return;
      }
      if (!step) return;
      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        if ("word" in step) void playClip(step.word.id, step.word.traditional);
        else void playClip(step.dialogue.id, step.dialogue.promptTraditional);
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= 6) {
        const idx = num - 1;
        if (step.kind === "listen-pick" || step.kind === "pick-cantonese") {
          const opt = step.options[idx];
          if (opt) {
            e.preventDefault();
            document.querySelector<HTMLButtonElement>(`[data-testid="place-opt-${opt.id}"]`)?.click();
          }
        } else if (step.kind === "dialogue-reply") {
          const opt = step.dialogue.options[idx];
          if (opt) {
            e.preventDefault();
            document.querySelector<HTMLButtonElement>(`[data-testid="place-dlg-${opt.id}"]`)?.click();
          }
        } else if (step.kind === "tone-quiz") {
          const toneChoice = step.toneChoices[idx];
          if (toneChoice) {
            e.preventDefault();
            document
              .querySelector<HTMLButtonElement>(`[data-testid="place-tone-${toneChoice}"]`)
              ?.click();
          }
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [banner, handleContinue, playClip, result, started, step]);

  function applyPlacement() {
    if (!result || applying) return;
    setApplying(true);
    saveDifficulty(result.recommendedDifficulty);

    if (result.certifyUpToLevel > 0) {
      const current = loadProgress();
      const { state: next, certifiedWordIds } = certifyLevel(
        current,
        result.certifyUpToLevel,
        wordsForLevel
      );
      saveProgress(next);
      for (const wordId of certifiedWordIds) {
        if (next.words[wordId]) pushProgress(wordId, next.words[wordId]);
      }
      pushStats(next.stats);
      window.dispatchEvent(new Event(PROGRESS_EVENT));
    }

    router.push(`/levels/${result.placedLevel}`);
  }

  // 1. Intro Screen
  if (!started) {
    return (
      <main data-testid="placement-intro">
        <Link
          href="/"
          className="inline-flex min-h-[40px] items-center text-sm font-semibold text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
        >
          ← Back to scenes
        </Link>

        <section className="mt-3 rounded-3xl border-2 border-amber-200/90 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-100 text-3xl dark:bg-amber-950/60">
            🧭
          </div>
          <span className="mt-3 inline-block rounded-full bg-rose-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
            Adaptive Placement Evaluation
          </span>
          <h1 className="mt-2 text-2xl font-black text-stone-900 dark:text-stone-100">
            Find Your Starting Level
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
            Take a quick <strong>6–8 question adaptive check</strong>. Questions dynamically step up
            or down across <strong>CEFR Pre-A1 to B1</strong> to pinpoint your exact level—so you
            can skip basics you already know.
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-2xl bg-stone-50 p-2.5 dark:bg-slate-800/80">
              <span className="block text-base">🎯</span>
              <span className="mt-0.5 block font-bold text-stone-800 dark:text-stone-100">
                Dynamic
              </span>
              <span className="text-[11px] text-stone-500 dark:text-stone-400">Adapts each Q</span>
            </div>
            <div className="rounded-2xl bg-stone-50 p-2.5 dark:bg-slate-800/80">
              <span className="block text-base">⏱️</span>
              <span className="mt-0.5 block font-bold text-stone-800 dark:text-stone-100">
                ~2 mins
              </span>
              <span className="text-[11px] text-stone-500 dark:text-stone-400">6–8 questions</span>
            </div>
            <div className="rounded-2xl bg-stone-50 p-2.5 dark:bg-slate-800/80">
              <span className="block text-base">🚀</span>
              <span className="mt-0.5 block font-bold text-stone-800 dark:text-stone-100">
                Skip Ahead
              </span>
              <span className="text-[11px] text-stone-500 dark:text-stone-400">Certifies basics</span>
            </div>
          </div>

          <button
            type="button"
            data-testid="placement-start-btn"
            onClick={startEvaluation}
            className="mt-5 min-h-[50px] w-full rounded-2xl border-b-4 border-rose-700 bg-rose-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
          >
            Start Placement Evaluation ▶
          </button>

          <Link
            href="/levels/1"
            className="mt-2.5 inline-flex min-h-[42px] items-center justify-center text-xs font-bold text-stone-500 hover:text-stone-800 dark:text-stone-400"
          >
            I&apos;m brand new — start at Scene 1 instead
          </Link>
        </section>
      </main>
    );
  }

  // 2. Final Placement Result Screen
  if (result) {
    const placedMeta = levelMeta(result.placedLevel);
    const diffInfo = DIFFICULTY_INFO[result.recommendedDifficulty];

    return (
      <main data-testid="placement-result">
        <section className="animate-pop rounded-3xl border-2 border-amber-300 bg-gradient-to-b from-amber-50 via-white to-rose-50/50 p-6 text-center shadow-md dark:border-slate-700 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900">
          <div className="text-4xl" aria-hidden="true">
            {placedMeta?.emoji ?? "🎯"}
          </div>
          <span className="mt-2 inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
            Placement Complete · {result.correctCount}/{result.totalCount} Correct
          </span>
          <h1 className="mt-2 text-2xl font-black text-stone-900 dark:text-stone-100">
            Start at Scene {result.placedLevel}: {placedMeta?.name}
          </h1>
          <p className="mt-1 text-xs font-extrabold text-rose-600 dark:text-rose-400">
            {result.cefrLabel} · {result.actflLabel} · Recommended: {diffInfo.badge}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
            {result.summary}
          </p>

          {/* Triangulation Trail */}
          <div className="mt-4 rounded-2xl border border-stone-200 bg-white/90 p-3 text-left dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              How We Triangulated Your Level
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {state.history.map((item, idx) => (
                <span
                  key={idx}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                    item.correct
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                  }`}
                >
                  Q{idx + 1}: L{item.probeLevel} {item.correct ? "✓" : "✕"}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              disabled={applying}
              data-testid="apply-placement-btn"
              onClick={applyPlacement}
              className="min-h-[50px] w-full rounded-2xl border-b-4 border-rose-700 bg-rose-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0 disabled:opacity-60"
            >
              {result.certifyUpToLevel > 0
                ? `Certify Scene${result.certifyUpToLevel > 1 ? `s 1–${result.certifyUpToLevel}` : " 1"} & Start Scene ${result.placedLevel} →`
                : `Start Scene ${result.placedLevel} (${result.cefrLabel}) →`}
            </button>

            <Link
              href="/"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border-2 border-stone-200 bg-white px-4 py-2 text-xs font-bold text-stone-600 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800 dark:text-stone-300"
            >
              Back to Home without applying
            </Link>
          </div>
        </section>
      </main>
    );
  }

  if (!step) return null;

  const probeStd = getSceneStandard(step.probeLevel);
  const questionNum = state.history.length + (banner ? 0 : 1);
  const progressPct = Math.round((state.history.length / PLACEMENT_MAX_QUESTIONS) * 100);

  return (
    <main
      data-testid="placement-session"
      data-probe-level={step.probeLevel}
      data-step-kind={step.kind}
      className={banner ? "pb-40" : "pb-6"}
    >
      {/* Slim Adaptive Header */}
      <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold">
        <Link
          href="/"
          className="inline-flex min-h-[40px] items-center rounded-lg px-1 text-stone-500 hover:text-stone-900 dark:text-stone-400"
        >
          ✕ Exit
        </Link>
        <div className="flex items-center gap-2">
          <span
            data-testid="placement-probe-badge"
            className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200"
          >
            🧭 Probing L{step.probeLevel} · {probeStd.cefr}
          </span>
          <span className="text-stone-400">
            {Math.min(questionNum, PLACEMENT_MAX_QUESTIONS)}/{PLACEMENT_MAX_QUESTIONS}
          </span>
        </div>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-stone-200/80 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-[width] duration-300"
          style={{ width: `${Math.max(10, progressPct)}%` }}
        />
      </div>

      <div className="animate-pop mt-3 rounded-3xl border-2 border-stone-200/90 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        {/* 1. LISTEN & PICK */}
        {step.kind === "listen-pick" ? (
          <div>
            <p className="text-center text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
              👂 Listen &amp; Pick the Meaning
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void playClip(step.word.id, step.word.traditional)}
                disabled={playing}
                aria-label="Play Cantonese phrase"
                className="flex h-16 w-16 items-center justify-center rounded-full border-b-4 border-rose-700 bg-rose-600 text-2xl text-white shadow-md transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0 disabled:opacity-60"
              >
                {playing ? "🔊" : "▶"}
              </button>
              <SpeedCycleButton speed={speed} onCycle={() => undefined} />
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-2">
              {step.options.map((opt, optIdx) => {
                const isSelected = selectedId === opt.id;
                const isRight = opt.id === step.word.id;
                let style =
                  "border-stone-200 bg-stone-50/70 hover:border-amber-400 hover:bg-amber-50/50 dark:border-slate-700 dark:bg-slate-800/70";
                if (banner) {
                  if (isRight) style = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50";
                  else if (isSelected)
                    style = "animate-shake border-rose-400 bg-rose-50 dark:bg-rose-950/50";
                  else style = "border-stone-200 opacity-50 dark:border-slate-800";
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={banner !== null}
                    data-testid={`place-opt-${opt.id}`}
                    data-correct={isRight ? "true" : "false"}
                    onClick={() =>
                      handleAnswer(
                        opt.id,
                        isRight,
                        `${step.word.jyutping} (${step.word.traditional}) — "${step.word.english}"`
                      )
                    }
                    className={`flex min-h-[48px] w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left transition active:scale-[0.99] ${style}`}
                  >
                    <span className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-md border border-stone-300 bg-white text-[11px] font-bold text-stone-400 sm:inline-flex dark:border-slate-600 dark:bg-slate-900">
                      {optIdx + 1}
                    </span>
                    <span className="text-xl" aria-hidden="true">
                      {opt.emoji}
                    </span>
                    <span className="text-sm font-bold">{opt.english}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* 2. PICK CANTONESE */}
        {step.kind === "pick-cantonese" ? (
          <div>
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
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-2">
              {step.options.map((opt, optIdx) => {
                const isSelected = selectedId === opt.id;
                const isRight = opt.id === step.word.id;
                let style =
                  "border-stone-200 bg-stone-50/70 hover:border-teal-400 hover:bg-teal-50/40 dark:border-slate-700 dark:bg-slate-800/70";
                if (banner) {
                  if (isRight) style = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50";
                  else if (isSelected)
                    style = "animate-shake border-rose-400 bg-rose-50 dark:bg-rose-950/50";
                  else style = "border-stone-200 opacity-50 dark:border-slate-800";
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={banner !== null}
                    data-testid={`place-opt-${opt.id}`}
                    data-correct={isRight ? "true" : "false"}
                    onClick={() => {
                      void playClip(step.word.id, step.word.traditional);
                      handleAnswer(
                        opt.id,
                        isRight,
                        `"${step.word.english}" is ${step.word.jyutping} (${step.word.traditional}).`
                      );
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
                      {banner ? (
                        <span className="mt-0.5 block text-xs font-semibold text-stone-600 dark:text-stone-300">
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

        {/* 3. DIALOGUE REPLY */}
        {step.kind === "dialogue-reply" ? (
          <div>
            <p className="text-center text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              💬 Real Hong Kong Chat
            </p>
            <p className="mt-1 text-center text-xs text-stone-500 dark:text-stone-400">
              {step.dialogue.situation}
            </p>

            <div className="mt-3 flex items-start gap-2.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-2xl dark:bg-emerald-950/70">
                {step.dialogue.speakerEmoji}
              </div>
              <div className="flex-1 rounded-2xl rounded-tl-sm border-2 border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                    {step.dialogue.speakerName}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void playClip(step.dialogue.id, step.dialogue.promptTraditional)
                      }
                      className="min-h-[34px] rounded-full bg-white px-2.5 py-1 text-xs font-bold text-emerald-700 shadow-sm dark:bg-slate-800 dark:text-emerald-300"
                    >
                      {playing ? "🔊 Playing…" : "🔊 Hear"}
                    </button>
                    <SpeedCycleButton
                      speed={speed}
                      onCycle={() => undefined}
                      className="!min-h-[34px] !px-2 !text-[11px]"
                    />
                  </div>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1 text-base">
                  {parseJyutping(step.dialogue.promptJyutping).map((syl, pos) => (
                    <JyutpingSyllable key={`pd-${pos}`} syllable={syl} showGlyph={false} />
                  ))}
                </div>
                <p className="mt-0.5 font-han text-sm text-stone-500 dark:text-stone-400">
                  {step.dialogue.promptTraditional}
                </p>
                {banner ? (
                  <p className="mt-1.5 border-t border-emerald-200/80 pt-1 text-xs font-semibold text-stone-700 dark:border-emerald-900 dark:text-stone-300">
                    &ldquo;{step.dialogue.promptEnglish}&rdquo;
                  </p>
                ) : null}
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {step.dialogue.options.map((opt, optIdx) => {
                const isSelected = selectedId === opt.id;
                const isRight = opt.id === step.dialogue.correctOptionId;
                let style =
                  "border-stone-200 bg-white hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800";
                if (banner) {
                  if (isRight) style = "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50";
                  else if (isSelected)
                    style = "animate-shake border-rose-400 bg-rose-50 dark:bg-rose-950/50";
                  else style = "border-stone-200 opacity-50 dark:border-slate-800";
                }
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={banner !== null}
                    data-testid={`place-dlg-${opt.id}`}
                    data-correct={isRight ? "true" : "false"}
                    onClick={() => handleAnswer(opt.id, isRight, opt.explanation)}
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
                        {step.probeLevel <= 3 || banner ? ` · ${opt.english}` : ""}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* 4. TONE DETECTIVE */}
        {step.kind === "tone-quiz" ? (
          <div className="text-center">
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              🎵 Tone Check ({step.toneChoices.length} Tones)
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void playClip(step.word.id, step.word.traditional)}
                disabled={playing}
                className="flex h-16 w-16 items-center justify-center rounded-full border-b-4 border-amber-600 bg-amber-400 text-2xl text-stone-900 shadow-sm transition hover:bg-amber-300 active:translate-y-0.5 active:border-b-0"
              >
                {playing ? "🔊" : "▶"}
              </button>
              <SpeedCycleButton speed={speed} onCycle={() => undefined} />
            </div>

            <p className="mt-2.5 text-sm font-bold text-stone-700 dark:text-stone-300">
              {step.word.emoji} {step.word.english} ·{" "}
              <span className="font-han text-stone-400">{step.word.traditional}</span>
            </p>

            <div className="mt-2.5 flex flex-wrap justify-center gap-2 text-lg">
              {parseJyutping(step.word.jyutping).map((syl, pos) =>
                pos === step.syllableIndex && !banner ? (
                  <span
                    key={`pm-${pos}`}
                    className="inline-flex items-center gap-1 rounded-xl border-2 border-amber-500 bg-amber-100 px-3 py-1 font-extrabold text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                  >
                    {syl.base}
                    <span className="rounded bg-amber-500 px-1.5 text-sm text-white">?</span>
                  </span>
                ) : (
                  <JyutpingSyllable key={`pt-${pos}`} syllable={syl} />
                )
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {step.toneChoices.map((toneChoice: Tone) => {
                const info = TONE_INFO[toneChoice];
                const isRight = toneChoice === step.correctTone;
                const isSelected = selectedId === String(toneChoice);
                return (
                  <button
                    key={toneChoice}
                    type="button"
                    disabled={banner !== null}
                    data-testid={`place-tone-${toneChoice}`}
                    data-correct={isRight ? "true" : "false"}
                    onClick={() =>
                      handleAnswer(
                        String(toneChoice),
                        isRight,
                        `Tone ${step.correctTone} is ${TONE_INFO[step.correctTone].contour} (${TONE_INFO[step.correctTone].example.jyutping} "${TONE_INFO[step.correctTone].example.english}").`
                      )
                    }
                    className={`flex min-h-[54px] items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left transition active:scale-[0.98] ${
                      banner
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
      </div>

      {/* Zero-Scroll Sticky Bottom Feedback Dock */}
      {banner ? (
        <div
          data-testid="placement-feedback"
          className={`animate-slide-up fixed inset-x-0 bottom-0 z-30 border-t-2 shadow-[0_-8px_28px_rgba(0,0,0,0.12)] backdrop-blur-md ${
            banner.correct
              ? "border-emerald-300 bg-emerald-50/95 dark:border-emerald-800 dark:bg-emerald-950/95"
              : "border-rose-300 bg-rose-50/95 dark:border-rose-800 dark:bg-rose-950/95"
          }`}
        >
          <div className="mx-auto w-full max-w-2xl px-4 pt-3 pb-[calc(0.85rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-stone-900 dark:text-stone-100">
                {banner.headline}
              </h3>
              {banner.audioId && banner.audioFallback ? (
                <button
                  type="button"
                  onClick={() => void playClip(banner.audioId!, banner.audioFallback!)}
                  aria-label="Replay audio"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  🔊
                </button>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-stone-700 dark:text-stone-300">{banner.detail}</p>
            <button
              type="button"
              data-testid="placement-continue-btn"
              onClick={handleContinue}
              className={`mt-2.5 min-h-[48px] w-full rounded-2xl border-b-4 px-4 py-2.5 text-sm font-extrabold text-white transition active:translate-y-0.5 active:border-b-0 ${
                banner.correct
                  ? "border-emerald-700 bg-emerald-600 hover:bg-emerald-500"
                  : "border-rose-700 bg-rose-600 hover:bg-rose-500"
              }`}
            >
              {state.done ? "See My Placement 🎯" : "Next Question →"}{" "}
              <span className="ml-1 hidden rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold sm:inline">
                Enter ↵
              </span>
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
