import type { DifficultyLevel } from "./display";
import { getSceneStandard } from "./progression";
import { parseJyutping } from "./tone";
import type { MiniDialogue, Tone, VocabWord } from "./types";
import { dialoguesForLevel, pickDistractors, wordsForLevel } from "./vocab";

export const PLACEMENT_MAX_QUESTIONS = 8;
export const PLACEMENT_MIN_QUESTIONS = 6;

export type PlacementStep =
  | {
      id: string;
      probeLevel: number;
      kind: "listen-pick";
      word: VocabWord;
      options: VocabWord[];
    }
  | {
      id: string;
      probeLevel: number;
      kind: "pick-cantonese";
      word: VocabWord;
      options: VocabWord[];
    }
  | {
      id: string;
      probeLevel: number;
      kind: "dialogue-reply";
      dialogue: MiniDialogue;
    }
  | {
      id: string;
      probeLevel: number;
      kind: "tone-quiz";
      word: VocabWord;
      syllableIndex: number;
      correctTone: Tone;
      toneChoices: Tone[];
    };

export interface PlacementAnswerRecord {
  probeLevel: number;
  kind: PlacementStep["kind"];
  correct: boolean;
  wordId?: string;
}

export interface PlacementState {
  lowBound: number; // 1..6
  highBound: number; // 1..6
  currentProbeLevel: number; // 1..6
  history: PlacementAnswerRecord[];
  usedWordIds: string[];
  usedDialogueIds: string[];
  done: boolean;
}

export interface PlacementResult {
  /** Scene the learner should start at (1..6). Levels 1..(placedLevel-1) will be certified. */
  placedLevel: number;
  /** Highest level fully certified by passing its questions (0 if true beginner starting at Scene 1). */
  certifyUpToLevel: number;
  recommendedDifficulty: DifficultyLevel;
  correctCount: number;
  totalCount: number;
  cefrLabel: string;
  actflLabel: string;
  summary: string;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Starts adaptive placement right in the middle (Scene 3 · CEFR A1+) for fast binary triangulation. */
export function createPlacementState(): PlacementState {
  return {
    lowBound: 1,
    highBound: 6,
    currentProbeLevel: 3,
    history: [],
    usedWordIds: [],
    usedDialogueIds: [],
    done: false,
  };
}

/**
 * Generates the next dynamic question calibrated to `state.currentProbeLevel`.
 * Never repeats a previously asked word or dialogue during the evaluation.
 */
export function buildNextPlacementStep(state: PlacementState): PlacementStep {
  const level = Math.max(1, Math.min(6, state.currentProbeLevel));
  const stepIndex = state.history.length;
  const usedWords = new Set(state.usedWordIds);
  const usedDialogues = new Set(state.usedDialogueIds);

  const levelWords = wordsForLevel(level);
  const unusedWords = levelWords.filter((w) => !usedWords.has(w.id));
  const candidateWords = unusedWords.length > 0 ? unusedWords : levelWords;
  const word = shuffle(candidateWords)[0];

  // Rotate skills dynamically: Listen -> Pick -> Dialogue -> Tone -> Listen -> Dialogue -> Pick -> Tone
  const pattern: PlacementStep["kind"][] = [
    "listen-pick",
    "pick-cantonese",
    "dialogue-reply",
    "tone-quiz",
    "listen-pick",
    "dialogue-reply",
    "pick-cantonese",
    "tone-quiz",
  ];
  const preferredKind = pattern[stepIndex % pattern.length];

  if (preferredKind === "dialogue-reply") {
    const levelDialogues = dialoguesForLevel(level).filter((d) => !usedDialogues.has(d.id));
    if (levelDialogues.length > 0) {
      const dlg = shuffle(levelDialogues)[0];
      return {
        id: `place-${stepIndex}-dlg-${dlg.id}`,
        probeLevel: level,
        kind: "dialogue-reply",
        dialogue: dlg,
      };
    }
  }

  if (preferredKind === "tone-quiz") {
    const syllables = parseJyutping(word.jyutping);
    const toned = syllables
      .map((s, idx) => ({ s, idx }))
      .filter((item): item is { s: typeof item.s & { tone: Tone }; idx: number } => item.s.tone !== null);
    if (toned.length > 0) {
      const pick = toned[Math.floor(Math.random() * toned.length)];
      const allTones: Tone[] = [1, 2, 3, 4, 5, 6];
      const toneChoices =
        level >= 4
          ? allTones
          : shuffle([
              pick.s.tone,
              ...shuffle(allTones.filter((t) => t !== pick.s.tone)).slice(0, 3),
            ]);
      return {
        id: `place-${stepIndex}-tone-${word.id}`,
        probeLevel: level,
        kind: "tone-quiz",
        word,
        syllableIndex: pick.idx,
        correctTone: pick.s.tone,
        toneChoices,
      };
    }
  }

  const hard = level >= 3;
  const options = shuffle([word, ...pickDistractors(word, 3, hard)]);

  if (preferredKind === "pick-cantonese") {
    return {
      id: `place-${stepIndex}-pick-${word.id}`,
      probeLevel: level,
      kind: "pick-cantonese",
      word,
      options,
    };
  }

  return {
    id: `place-${stepIndex}-listen-${word.id}`,
    probeLevel: level,
    kind: "listen-pick",
    word,
    options,
  };
}

/**
 * Updates the adaptive triangulation bounds and picks the next probe level
 * based on whether the learner answered the current probe correctly.
 */
export function recordPlacementAnswer(
  state: PlacementState,
  step: PlacementStep,
  correct: boolean
): PlacementState {
  const history: PlacementAnswerRecord[] = [
    ...state.history,
    {
      probeLevel: step.probeLevel,
      kind: step.kind,
      correct,
      wordId: "word" in step ? step.word.id : undefined,
    },
  ];
  const usedWordIds =
    "word" in step ? [...state.usedWordIds, step.word.id] : state.usedWordIds;
  const usedDialogueIds =
    step.kind === "dialogue-reply"
      ? [...state.usedDialogueIds, step.dialogue.id]
      : state.usedDialogueIds;

  let lowBound = state.lowBound;
  let highBound = state.highBound;
  let nextProbe = state.currentProbeLevel;

  if (correct) {
    // Passed at this level -> lift lower bound and probe higher!
    lowBound = Math.max(lowBound, step.probeLevel);
    if (step.probeLevel >= 6) {
      nextProbe = 6;
    } else if (highBound > step.probeLevel) {
      nextProbe = Math.min(6, Math.ceil((step.probeLevel + highBound) / 2));
    } else {
      nextProbe = Math.min(6, step.probeLevel + 1);
    }
  } else {
    // Missed at this level -> tighten upper bound and step down to triangulate!
    highBound = Math.min(highBound, step.probeLevel);
    if (step.probeLevel <= 1) {
      nextProbe = 1;
    } else if (lowBound < step.probeLevel) {
      nextProbe = Math.max(1, Math.floor((lowBound + step.probeLevel) / 2));
    } else {
      nextProbe = Math.max(1, step.probeLevel - 1);
    }
  }

  // Ensure bounds stay sane even if a learner slips once then recovers
  if (lowBound > highBound) {
    if (correct) highBound = Math.min(6, lowBound + 1);
    else lowBound = Math.max(1, highBound - 1);
  }

  // Early-exit checks after minimum questions for unambiguous true beginners or fluent speakers
  let done = history.length >= PLACEMENT_MAX_QUESTIONS;
  if (!done && history.length >= PLACEMENT_MIN_QUESTIONS) {
    const recent3 = history.slice(-3);
    const stuckAtFloor = recent3.every((r) => !r.correct && r.probeLevel <= 2);
    const acedCeiling =
      history.every((r) => r.correct) &&
      history.filter((r) => r.probeLevel === 6).length >= 2;
    if (stuckAtFloor || acedCeiling) {
      done = true;
    }
  }

  return {
    lowBound,
    highBound,
    currentProbeLevel: nextProbe,
    history,
    usedWordIds,
    usedDialogueIds,
    done,
  };
}

/**
 * Computes the final triangulated CEFR placement & recommended difficulty
 * from the learner's dynamic answer history.
 */
export function computePlacementResult(state: PlacementState): PlacementResult {
  const totalCount = state.history.length;
  const correctCount = state.history.filter((h) => h.correct).length;

  // Monotonic IRT-style evidence scoring for each level 1..6:
  // Passing a question at or above `lvl` is positive evidence for `lvl`;
  // missing a question at or below `lvl` is negative evidence against `lvl`
  // (missing harder questions strictly above `lvl` does NOT penalize `lvl`!).
  let highestVerified = 0;
  for (let lvl = 1; lvl <= 6; lvl += 1) {
    const positive = state.history.filter((h) => h.probeLevel >= lvl && h.correct).length;
    const negative = state.history.filter((h) => h.probeLevel <= lvl && !h.correct).length;
    const evidence = positive + negative;
    if (evidence === 0 || positive === 0) continue;
    const ratio = positive / evidence;
    if (ratio >= 0.7) {
      highestVerified = lvl;
    }
  }

  // If the learner passed level 6 reliably, certify through level 5 (or 6 if 100% on level 6)
  const level6Qs = state.history.filter((h) => h.probeLevel === 6);
  const acedLevel6 =
    level6Qs.length >= 2 && level6Qs.every((h) => h.correct) && correctCount / Math.max(1, totalCount) >= 0.85;

  const certifyUpToLevel = acedLevel6 ? 6 : Math.min(5, highestVerified);
  const placedLevel = acedLevel6 ? 6 : Math.min(6, certifyUpToLevel + 1);

  const recommendedDifficulty: DifficultyLevel =
    placedLevel >= 5 ? "advanced" : placedLevel >= 3 ? "intermediate" : "beginner";

  const std = getSceneStandard(placedLevel);

  let summary: string;
  if (acedLevel6) {
    summary =
      "Impressive! You handled B1 conversational Cantonese and tones with ease. All 6 scenes are unlocked and certified—try Advanced mode to stay sharp!";
  } else if (certifyUpToLevel === 0) {
    summary =
      "Perfect place to start! We'll begin at Scene 1 (CEFR Pre-A1) in Beginner mode with full English translations and guided tone visuals.";
  } else {
    summary = `Great job! You demonstrated solid command through Scene ${certifyUpToLevel} (${getSceneStandard(certifyUpToLevel).cefr}). We'll certify Scene${certifyUpToLevel > 1 ? "s 1–" + certifyUpToLevel : " 1"} at 100% and start you right at Scene ${placedLevel} (${std.cefr}).`;
  }

  return {
    placedLevel,
    certifyUpToLevel,
    recommendedDifficulty,
    correctCount,
    totalCount,
    cefrLabel: std.cefr,
    actflLabel: std.actfl,
    summary,
  };
}
