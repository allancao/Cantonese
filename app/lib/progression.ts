import { MASTERED_BOX, masteryForLevel } from "./srs";
import type { ProgressState, VocabWord } from "./types";
import { wordsForLevel } from "./vocab";

/**
 * Recognized international proficiency standards mapped onto JyutPlay's
 * 6 chronological Cantonese conversational scenes:
 * - CEFR (Common European Framework of Reference for Languages: Pre-A1 -> B1)
 * - ACTFL Proficiency Guidelines (Novice Low -> Novice High / Intermediate Low)
 * - CUHK / HKU Spoken Cantonese Benchmarks (Foundation -> Lower-Intermediate)
 */
export interface SceneStandard {
  level: number;
  tierId: "foundation" | "elementary" | "conversational";
  cefr: string;
  actfl: string;
  hkBenchmark: string;
  canDo: string;
  stageTitles: [string, string, string, string];
}

export interface StandardTier {
  id: "foundation" | "elementary" | "conversational";
  name: string;
  cefrRange: string;
  actflRange: string;
  hkBenchmark: string;
  summary: string;
  levels: number[];
}

export const STANDARD_TIERS: StandardTier[] = [
  {
    id: "foundation",
    name: "Tier 1 · Survival Foundations",
    cefrRange: "CEFR Pre-A1 – A1",
    actflRange: "ACTFL Novice Low",
    hkBenchmark: "CUHK Foundation I",
    summary: "Greet people naturally, introduce family, order dim sum & drinks, and distinguish all 6 tones.",
    levels: [1, 2],
  },
  {
    id: "elementary",
    name: "Tier 2 · Everyday Independence",
    cefrRange: "CEFR A1+ – A2",
    actflRange: "ACTFL Novice Mid",
    hkBenchmark: "CUHK Elementary",
    summary: "Navigate Hong Kong transit, ask directions, handle wet market prices, classifiers, and shopping.",
    levels: [3, 4],
  },
  {
    id: "conversational",
    name: "Tier 3 · Natural Conversation",
    cefrRange: "CEFR A2+ – B1",
    actflRange: "ACTFL Novice High",
    hkBenchmark: "CUHK Lower-Intermediate",
    summary: "Share feelings, navigate daily routines, and use sentence-final particles & local expressions fluently.",
    levels: [5, 6],
  },
];

export const SCENE_STANDARDS: Record<number, SceneStandard> = {
  1: {
    level: 1,
    tierId: "foundation",
    cefr: "CEFR Pre-A1",
    actfl: "Novice Low",
    hkBenchmark: "Foundation 1A",
    canDo: "Greet locals & family, choose 唔該 vs 多謝, and introduce yourself.",
    stageTitles: [
      "Stage 1 · First Greetings",
      "Stage 2 · Catching Up",
      "Stage 3 · Names & Parents",
      "Stage 4 · Brothers & Sisters",
    ],
  },
  2: {
    level: 2,
    tierId: "foundation",
    cefr: "CEFR A1",
    actfl: "Novice Low",
    hkBenchmark: "Foundation 1B",
    canDo: "Order dim sum & drinks with classifiers, react to food, and ask for the bill.",
    stageTitles: [
      "Stage 1 · Dim Sum Classics",
      "Stage 2 · Café Drinks & Hunger",
      "Stage 3 · Ordering at the Table",
      "Stage 4 · Food Greetings & Bill",
    ],
  },
  3: {
    level: 3,
    tierId: "elementary",
    cefr: "CEFR A1+",
    actfl: "Novice Mid",
    hkBenchmark: "Elementary 2A",
    canDo: "Squeeze past politely, ask where places are, ride the MTR/bus, and talk weather.",
    stageTitles: [
      "Stage 1 · Street Survival",
      "Stage 2 · Everyday Places",
      "Stage 3 · Transit & Directions",
      "Stage 4 · Directions & Weather",
    ],
  },
  4: {
    level: 4,
    tierId: "elementary",
    cefr: "CEFR A2",
    actfl: "Novice Mid",
    hkBenchmark: "Elementary 2B",
    canDo: "Ask prices, bargain politely, count with 個, and navigate market checkouts.",
    stageTitles: [
      "Stage 1 · Market & Prices",
      "Stage 2 · Bargaining & Fruit",
      "Stage 3 · Fresh Food & Counting",
      "Stage 4 · Counting & Checkout",
    ],
  },
  5: {
    level: 5,
    tierId: "conversational",
    cefr: "CEFR A2+",
    actfl: "Novice High",
    hkBenchmark: "Intermediate 3A",
    canDo: "Express feelings, apologize warmly, talk through daily routines, and cheer friends on.",
    stageTitles: [
      "Stage 1 · Sharing Feelings",
      "Stage 2 · Kindness & Apologies",
      "Stage 3 · Morning to Night",
      "Stage 4 · School, Work & Play",
    ],
  },
  6: {
    level: 6,
    tierId: "conversational",
    cefr: "CEFR B1",
    actfl: "Novice High+",
    hkBenchmark: "Intermediate 3B",
    canDo: "React with natural sentence-final particles (呀, 啦, 喎, 㗎, 咋) and Hong Kong idioms.",
    stageTitles: [
      "Stage 1 · Natural Reactions",
      "Stage 2 · Easygoing Chat",
      "Stage 3 · Warm Goodbyes & Why",
      "Stage 4 · Playful HK Expressions",
    ],
  },
};

/** Each scene is broken chronologically into 4 stages of 4 phrases. */
export const STAGE_SIZE = 4;

/** Minimum Leitner box to count a phrase as "learned" for chronological stage gates. */
export const STAGE_PASS_BOX = 2;

/** Minimum learned phrases in Scene N (out of 16) + Scene Stamp required to unlock Scene N+1. */
export const SCENE_GATE_MIN_LEARNED = 12;

/** Mastery % across a scene to mark a certification level as fully accomplished (100% = all phrases at 5/5). */
export const LEVEL_ACCOMPLISHED_MASTERY = 100;

export interface PhraseStageStatus {
  stageNumber: number; // 1..4
  title: string;
  words: VocabWord[];
  learnedCount: number; // phrases with box >= STAGE_PASS_BOX
  unlocked: boolean;
  completed: boolean;
}

export interface SceneGateStatus {
  level: number;
  unlocked: boolean;
  stampEarned: boolean;
  learnedCount: number;
  totalWords: number;
  mastery: number;
  gatePassed: boolean; // whether this scene has unlocked the next scene
  accomplished: boolean; // CEFR/ACTFL benchmark fully accomplished (100% mastery + stamp)
  blockedReason?: string;
  prevLevel?: number;
  prevLearnedCount?: number;
  prevStampEarned?: boolean;
}

export function getSceneStandard(level: number): SceneStandard {
  return SCENE_STANDARDS[level] ?? SCENE_STANDARDS[1];
}

export function getSceneStages(level: number, progress: ProgressState): PhraseStageStatus[] {
  const words = wordsForLevel(level);
  const standard = getSceneStandard(level);
  const sceneUnlocked = getSceneGateStatus(level, progress).unlocked;

  const stages: PhraseStageStatus[] = [];
  for (let i = 0; i < 4; i += 1) {
    const slice = words.slice(i * STAGE_SIZE, (i + 1) * STAGE_SIZE);
    if (slice.length === 0) continue;
    const learnedCount = slice.filter((w) => (progress.words[w.id]?.box ?? 0) >= STAGE_PASS_BOX).length;
    const completed = learnedCount >= slice.length;
    const prevCompleted = i === 0 ? true : stages[i - 1].completed;
    stages.push({
      stageNumber: i + 1,
      title: standard.stageTitles[i] ?? `Stage ${i + 1}`,
      words: slice,
      learnedCount,
      unlocked: sceneUnlocked && (i === 0 || prevCompleted),
      completed,
    });
  }
  return stages;
}

export function getSceneGateStatus(level: number, progress: ProgressState): SceneGateStatus {
  const words = wordsForLevel(level);
  const totalWords = words.length;
  const learnedCount = words.filter((w) => (progress.words[w.id]?.box ?? 0) >= STAGE_PASS_BOX).length;
  const stampEarned = progress.stats.stamps.includes(level);
  const mastery = masteryForLevel(words, progress);
  const gatePassed = stampEarned && learnedCount >= Math.min(SCENE_GATE_MIN_LEARNED, totalWords);
  const accomplished = stampEarned && mastery >= LEVEL_ACCOMPLISHED_MASTERY;

  if (level <= 1) {
    return {
      level,
      unlocked: true,
      stampEarned,
      learnedCount,
      totalWords,
      mastery,
      gatePassed,
      accomplished,
    };
  }

  const prev = getSceneGateStatus(level - 1, progress);
  if (prev.gatePassed) {
    return {
      level,
      unlocked: true,
      stampEarned,
      learnedCount,
      totalWords,
      mastery,
      gatePassed,
      accomplished,
    };
  }

  const needPhrases = Math.max(0, Math.min(SCENE_GATE_MIN_LEARNED, prev.totalWords) - prev.learnedCount);
  const parts: string[] = [];
  if (!prev.stampEarned) parts.push(`complete a round in Scene ${level - 1}`);
  if (needPhrases > 0) {
    parts.push(`learn ${needPhrases} more phrase${needPhrases === 1 ? "" : "s"} in Scene ${level - 1}`);
  }

  return {
    level,
    unlocked: false,
    stampEarned,
    learnedCount,
    totalWords,
    mastery,
    gatePassed: false,
    accomplished: false,
    prevLevel: level - 1,
    prevLearnedCount: prev.learnedCount,
    prevStampEarned: prev.stampEarned,
    blockedReason: `To unlock: ${parts.join(" and ")}.`,
  };
}

/** Returns the first unlocked-but-incomplete stage (1..4), or 4 if all stages are complete. */
export function activeStageNumber(level: number, progress: ProgressState): number {
  const stages = getSceneStages(level, progress);
  const next = stages.find((s) => s.unlocked && !s.completed);
  return next ? next.stageNumber : stages[stages.length - 1]?.stageNumber ?? 1;
}

/** Counts phrases below Level 5/5 (or due/missed) in unlocked stages so mastery rounds reach 100%. */
export function weakWordsForScene(level: number, progress: ProgressState): VocabWord[] {
  const stages = getSceneStages(level, progress);
  const unlockedWords = stages.filter((s) => s.unlocked).flatMap((s) => s.words);
  const now = Date.now();
  return unlockedWords
    .filter((w) => {
      const p = progress.words[w.id];
      if (!p) return true;
      return p.box < MASTERED_BOX || p.incorrectCount > 0 || new Date(p.dueAt).getTime() <= now;
    })
    .sort((a, b) => {
      const pa = progress.words[a.id];
      const pb = progress.words[b.id];
      const boxDiff = (pa?.box ?? 0) - (pb?.box ?? 0);
      if (boxDiff !== 0) return boxDiff;
      return (pb?.incorrectCount ?? 0) - (pa?.incorrectCount ?? 0);
    });
}

export interface NextProgressiveAction {
  kind: "stage" | "mastery" | "next-scene" | "review";
  level: number;
  stageNumber?: number;
  href: string;
  label: string;
  sublabel: string;
}

/**
 * Computes the single natural next progressive action for a given scene:
 * 1. Work through Stages 1 -> 4 chronologically.
 * 2. Once all 4 stages are learned, run targeted Mastery Review rounds until 100% (CEFR certified).
 * 3. Once certified, move directly to the next chronological scene.
 */
export function getSceneNextAction(
  level: number,
  progress: ProgressState,
  reps = 1
): NextProgressiveAction {
  const stages = getSceneStages(level, progress);
  const gate = getSceneGateStatus(level, progress);
  const standard = getSceneStandard(level);
  const incompleteStage = stages.find((s) => s.unlocked && !s.completed);
  const repQuery = reps > 1 ? `&reps=${reps}` : "";

  if (incompleteStage) {
    return {
      kind: "stage",
      level,
      stageNumber: incompleteStage.stageNumber,
      href: `/levels/${level}/session?stage=${incompleteStage.stageNumber}${repQuery}`,
      label: `Play Stage ${incompleteStage.stageNumber}`,
      sublabel: `${incompleteStage.title} · ${incompleteStage.learnedCount}/${incompleteStage.words.length} phrases learned`,
    };
  }

  if (!gate.accomplished) {
    return {
      kind: "mastery",
      level,
      href: `/levels/${level}/session?track=repeat${repQuery}`,
      label: `Practice for ${standard.cefr} Mastery`,
      sublabel: `${gate.mastery}% → ${LEVEL_ACCOMPLISHED_MASTERY}% · Reviews your lowest-level phrases`,
    };
  }

  if (level < 6) {
    const nextStd = getSceneStandard(level + 1);
    return {
      kind: "next-scene",
      level: level + 1,
      href: `/levels/${level + 1}`,
      label: `Continue to Scene ${level + 1} (${nextStd.cefr})`,
      sublabel: `${standard.cefr} certified! Ready for the next level.`,
    };
  }

  return {
    kind: "review",
    level,
    href: `/levels/${level}/session?track=repeat${repQuery}`,
    label: "Keep Skills Sharp",
    sublabel: "All 6 certification levels accomplished!",
  };
}

/** Computes the single natural next action across the whole curriculum for the Home hero. */
export function getGlobalNextAction(progress: ProgressState): NextProgressiveAction {
  for (let lvl = 1; lvl <= 6; lvl += 1) {
    const gate = getSceneGateStatus(lvl, progress);
    if (gate.unlocked && !gate.accomplished) {
      return getSceneNextAction(lvl, progress);
    }
  }
  return getSceneNextAction(6, progress);
}

/** Current international standard level badge based on accomplished/unlocked scenes. */
export function currentProficiencyStanding(progress: ProgressState): {
  cefr: string;
  actfl: string;
  hkBenchmark: string;
  tierName: string;
  accomplishedCount: number;
} {
  let highestUnlocked = 1;
  let accomplishedCount = 0;
  for (let lvl = 1; lvl <= 6; lvl += 1) {
    const status = getSceneGateStatus(lvl, progress);
    if (status.unlocked) highestUnlocked = lvl;
    if (status.accomplished) accomplishedCount += 1;
  }
  const std = getSceneStandard(highestUnlocked);
  const tier = STANDARD_TIERS.find((t) => t.id === std.tierId) ?? STANDARD_TIERS[0];
  return {
    cefr: std.cefr,
    actfl: std.actfl,
    hkBenchmark: std.hkBenchmark,
    tierName: tier.name,
    accomplishedCount,
  };
}
