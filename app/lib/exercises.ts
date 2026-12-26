import type { RepetitionLevel } from "./display";
import { activeStageNumber, getSceneStages, weakWordsForScene } from "./progression";
import { parseJyutping } from "./tone";
import type { MiniDialogue, ProgressState, Tone, VocabWord } from "./types";
import { dialoguesForLevel, pickDistractors, wordsForLevel } from "./vocab";

export type SessionTrack = "play" | "repeat" | "tones" | "dictation";

export type ExerciseStep =
  | {
      id: string;
      kind: "intro";
      word: VocabWord;
    }
  | {
      id: string;
      kind: "listen-pick";
      word: VocabWord;
      options: VocabWord[];
      isRetry?: boolean;
    }
  | {
      id: string;
      kind: "pick-cantonese";
      word: VocabWord;
      options: VocabWord[];
      isRetry?: boolean;
    }
  | {
      id: string;
      kind: "match-pairs";
      words: VocabWord[];
      leftOrder: VocabWord[];
      rightOrder: VocabWord[];
    }
  | {
      id: string;
      kind: "tile-build";
      word: VocabWord;
      tiles: { id: string; traditional: string; jyutping: string; english: string }[];
    }
  | {
      id: string;
      kind: "dialogue-reply";
      dialogue: MiniDialogue;
    }
  | {
      id: string;
      kind: "tone-quiz";
      word: VocabWord;
      syllableIndex: number;
      correctTone: Tone;
      toneChoices: Tone[];
    }
  | {
      id: string;
      kind: "speak";
      word: VocabWord;
    }
  | {
      id: string;
      kind: "dictation";
      word: VocabWord;
    };

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeToneQuizStep(word: VocabWord, stepId: string): ExerciseStep | null {
  const syllables = parseJyutping(word.jyutping);
  const toned = syllables
    .map((s, idx) => ({ s, idx }))
    .filter((item): item is { s: typeof item.s & { tone: Tone }; idx: number } => item.s.tone !== null);
  if (toned.length === 0) return null;
  const pick = toned[Math.floor(Math.random() * toned.length)];
  const correctTone = pick.s.tone;
  const others = shuffle(([1, 2, 3, 4, 5, 6] as Tone[]).filter((t) => t !== correctTone)).slice(0, 3);
  return {
    id: stepId,
    kind: "tone-quiz",
    word,
    syllableIndex: pick.idx,
    correctTone,
    toneChoices: shuffle([correctTone, ...others]),
  };
}

/** Build an adaptive second-chance reinforcement step for a phrase missed earlier in the round. */
export function buildRetryStep(word: VocabWord, preferKind: "listen-pick" | "pick-cantonese" = "listen-pick"): ExerciseStep {
  return {
    id: `retry-${word.id}-${Date.now()}`,
    kind: preferKind,
    word,
    options: shuffle([word, ...pickDistractors(word, 3)]),
    isRetry: true,
  };
}

export interface RoundBuildOptions {
  track?: SessionTrack;
  stageNumber?: number | null;
  reps?: RepetitionLevel;
  /** Optional explicit word IDs (e.g. "Repeat Missed Phrases" from Round Complete). */
  focusWordIds?: string[];
}

/**
 * Builds a chronologically gated conversational round with configurable repetition intensity:
 * - Respects chronological phrase stages (Stages 1..4 of 4 phrases each).
 * - `reps = 1` (Standard), `2` (Extra Reps), `3` (Deep Drill) adds spaced in-round repetitions.
 * - `track = "repeat"` drills weak/due/missed phrases across unlocked stages.
 */
export function buildPlayRound(
  level: number,
  progress: ProgressState,
  options: RoundBuildOptions = {}
): ExerciseStep[] {
  const track = options.track ?? "play";
  const reps = options.reps ?? 1;
  const levelWords = wordsForLevel(level);
  if (levelWords.length === 0) return [];

  const stages = getSceneStages(level, progress);
  const unlockedStages = stages.filter((s) => s.unlocked);
  const unlockedWords =
    unlockedStages.length > 0 ? unlockedStages.flatMap((s) => s.words) : levelWords.slice(0, 4);

  // Resolve target chronological stage (explicit unlocked stage or next active stage)
  const targetStageNum =
    options.stageNumber && unlockedStages.some((s) => s.stageNumber === options.stageNumber)
      ? options.stageNumber
      : activeStageNumber(level, progress);
  const targetStage =
    unlockedStages.find((s) => s.stageNumber === targetStageNum) ?? unlockedStages[0];
  const stageWords = targetStage ? targetStage.words : unlockedWords.slice(0, 4);

  // Explicit missed-words repetition round
  if (options.focusWordIds && options.focusWordIds.length > 0) {
    const targeted = options.focusWordIds
      .map((id) => levelWords.find((w) => w.id === id))
      .filter((w): w is VocabWord => Boolean(w));
    if (targeted.length > 0) {
      const steps: ExerciseStep[] = [];
      targeted.forEach((word, idx) => {
        steps.push({
          id: `rep-listen-${word.id}-${idx}`,
          kind: "listen-pick",
          word,
          options: shuffle([word, ...pickDistractors(word, 3)]),
        });
        steps.push({
          id: `rep-pick-${word.id}-${idx}`,
          kind: "pick-cantonese",
          word,
          options: shuffle([word, ...pickDistractors(word, 3)]),
        });
      });
      const firstTone = makeToneQuizStep(targeted[0], `rep-tone-${targeted[0].id}`);
      if (firstTone) steps.push(firstTone);
      return steps;
    }
  }

  // Dedicated Tone Detective track (scoped to unlocked chronological phrases)
  if (track === "tones") {
    const count = reps === 3 ? 10 : reps === 2 ? 8 : 6;
    const pool = [...shuffle(unlockedWords), ...shuffle(unlockedWords)].slice(0, count);
    const steps: ExerciseStep[] = [];
    pool.forEach((word, idx) => {
      const step = makeToneQuizStep(word, `tone-${word.id}-${idx}`);
      if (step) steps.push(step);
    });
    return steps;
  }

  // Dedicated Dictation track (scoped to unlocked chronological phrases)
  if (track === "dictation") {
    const count = reps === 3 ? 10 : reps === 2 ? 8 : 6;
    const pool = [...unlockedWords, ...shuffle(unlockedWords)].slice(0, count);
    return pool.map((word, idx) => ({
      id: `dict-${word.id}-${idx}`,
      kind: "dictation",
      word,
    }));
  }

  // Dedicated Mastery / Weak-Phrase Repetition track: targets lowest-level phrases across unlocked stages
  if (track === "repeat") {
    const weak = weakWordsForScene(level, progress);
    const pool = (weak.length >= 3 ? weak : unlockedWords).slice(0, 4);
    const steps: ExerciseStep[] = [];
    pool.forEach((word, idx) => {
      steps.push({
        id: `repeat-listen-${word.id}-${idx}`,
        kind: "listen-pick",
        word,
        options: shuffle([word, ...pickDistractors(word, 3)]),
      });
    });
    if (pool.length >= 3) {
      steps.push({
        id: `repeat-match-L${level}`,
        kind: "match-pairs",
        words: pool,
        leftOrder: shuffle(pool),
        rightOrder: shuffle(pool),
      });
    }
    pool.slice(0, reps >= 2 ? pool.length : 2).forEach((word, idx) => {
      steps.push({
        id: `repeat-pick-${word.id}-${idx}`,
        kind: "pick-cantonese",
        word,
        options: shuffle([word, ...pickDistractors(word, 3)]),
      });
    });
    const chunkable = pool.find((w) => w.chunks && w.chunks.length >= 2);
    if (chunkable && chunkable.chunks) {
      steps.push({
        id: `repeat-tiles-${chunkable.id}`,
        kind: "tile-build",
        word: chunkable,
        tiles: shuffle(
          chunkable.chunks.map((c, idx) => ({
            id: `${chunkable.id}-rc${idx}`,
            ...c,
          }))
        ),
      });
    }
    const toneStep = makeToneQuizStep(pool[0], `repeat-tone-${pool[0].id}`);
    if (toneStep) steps.push(toneStep);
    if (reps >= 2) {
      const toneStep2 = makeToneQuizStep(pool[1] ?? pool[0], `repeat-tone2-${pool[1]?.id ?? pool[0].id}`);
      if (toneStep2) steps.push(toneStep2);
    }
    steps.push({ id: `repeat-speak-${pool[0].id}`, kind: "speak", word: pool[0] });
    return steps;
  }

  // Standard Conversational Round anchored on the active chronological 4-phrase Stage
  const steps: ExerciseStep[] = [];

  // 1. Teach up to 2 unseen phrases in this chronological stage first
  const unseenInStage = stageWords.filter((w) => !progress.words[w.id]).slice(0, 2);
  unseenInStage.forEach((word, idx) => {
    steps.push({ id: `intro-${word.id}-${idx}`, kind: "intro", word });
  });

  // 2. Listen & Pick on phrase #1 of the stage
  const listenWord = stageWords[0];
  steps.push({
    id: `listen-${listenWord.id}`,
    kind: "listen-pick",
    word: listenWord,
    options: shuffle([listenWord, ...pickDistractors(listenWord, 3)]),
  });

  // 3. Meaning -> Cantonese on phrase #2 of the stage
  const pickWord = stageWords[1] ?? stageWords[0];
  steps.push({
    id: `pick-canto-${pickWord.id}`,
    kind: "pick-cantonese",
    word: pickWord,
    options: shuffle([pickWord, ...pickDistractors(pickWord, 3)]),
  });

  // 4. Match Pairs covering ALL 4 phrases of this chronological stage (promotes all 4 when cleared!)
  if (stageWords.length >= 3) {
    steps.push({
      id: `match-L${level}-S${targetStageNum}`,
      kind: "match-pairs",
      words: stageWords,
      leftOrder: shuffle(stageWords),
      rightOrder: shuffle(stageWords),
    });
  }

  // Extra Repetition Pass (2x and 3x): reinforce phrases #3 and #4 right after matching!
  if (reps >= 2) {
    const w3 = stageWords[2] ?? stageWords[0];
    const w4 = stageWords[3] ?? stageWords[1] ?? stageWords[0];
    steps.push({
      id: `rep2-listen-${w3.id}`,
      kind: "listen-pick",
      word: w3,
      options: shuffle([w3, ...pickDistractors(w3, 3)]),
    });
    steps.push({
      id: `rep2-pick-${w4.id}`,
      kind: "pick-cantonese",
      word: w4,
      options: shuffle([w4, ...pickDistractors(w4, 3)]),
    });
  }

  // 5. Phrase Tile Builder (from stage or already-unlocked phrases in this scene)
  const chunkable =
    stageWords.find((w) => w.chunks && w.chunks.length >= 2) ??
    unlockedWords.find((w) => w.chunks && w.chunks.length >= 2);
  if (chunkable && chunkable.chunks) {
    steps.push({
      id: `tiles-${chunkable.id}`,
      kind: "tile-build",
      word: chunkable,
      tiles: shuffle(
        chunkable.chunks.map((c, idx) => ({
          id: `${chunkable.id}-c${idx}`,
          ...c,
        }))
      ),
    });
  }

  // 6. Real-Life Mini-Dialogue for this scene (chronologically matched to stage!)
  const sceneDialogues = dialoguesForLevel(level);
  if (sceneDialogues.length > 0) {
    const dlgIdx = Math.min(sceneDialogues.length - 1, Math.max(0, targetStageNum - 1));
    const dlg = sceneDialogues[dlgIdx];
    steps.push({
      id: `dlg-${dlg.id}`,
      kind: "dialogue-reply",
      dialogue: dlg,
    });
  }

  // 7. Tone Detective ear-training check
  const toneTarget = stageWords[2] ?? stageWords[0];
  const toneStep = makeToneQuizStep(toneTarget, `tone-${toneTarget.id}`);
  if (toneStep) steps.push(toneStep);

  // Deep Drill Pass (3x): extra Tone Detective + Jyutping recall dictation check
  if (reps >= 3) {
    const extraTone = makeToneQuizStep(stageWords[0], `rep3-tone-${stageWords[0].id}`);
    if (extraTone) steps.push(extraTone);
    steps.push({
      id: `rep3-dict-${stageWords[1]?.id ?? stageWords[0].id}`,
      kind: "dictation",
      word: stageWords[1] ?? stageWords[0],
    });
  }

  // 8. Final Say It Out Loud pronunciation check
  const speakTarget = stageWords[3] ?? stageWords[0];
  steps.push({
    id: `speak-${speakTarget.id}`,
    kind: "speak",
    word: speakTarget,
  });

  return steps;
}
