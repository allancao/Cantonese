import { getCurrentUserId } from "./auth";
import type {
  LifetimeStats,
  MistakeRecord,
  ProgressState,
  Verdict,
  VocabWord,
  WordProgress,
} from "./types";

const STORAGE_PREFIX = "jyutplay:progress:v3:";

/** Days until a word in each Leitner box comes back. Box 5 counts as mastered. */
export const BOX_INTERVALS: Record<number, number> = { 1: 0, 2: 1, 3: 3, 4: 7, 5: 16 };
export const MASTERED_BOX = 5;
export const DEFAULT_SESSION_SIZE = 8;

export const XP_PER_CORRECT = 10;
export const XP_PER_PARTIAL = 5;
export const XP_ROUND_BONUS = 20;
export const XP_CERT_BONUS = 50;
export const CERT_PASS_THRESHOLD = 0.8;

const EMPTY_STATS: LifetimeStats = {
  sessions: 0,
  reviewed: 0,
  correct: 0,
  partial: 0,
  incorrect: 0,
  xp: 0,
  dailyXp: 0,
  dailyGoal: 60,
  lastActiveDate: null,
  streakDays: 0,
  bestStreak: 0,
  stamps: [],
  sceneStars: {},
};

export function emptyProgress(): ProgressState {
  return { words: {}, stats: { ...EMPTY_STATS, stamps: [], sceneStars: {} }, mistakes: [] };
}

export function localDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function yesterdayDateKey(now = new Date()): string {
  const prev = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return localDateKey(prev);
}

function storageKey(userId?: string): string {
  const id = userId ?? getCurrentUserId();
  return `${STORAGE_PREFIX}${id}`;
}

export function loadProgress(userId?: string): ProgressState {
  if (typeof window === "undefined") return emptyProgress();
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as Partial<ProgressState>;
    const mergedStats: LifetimeStats = {
      ...EMPTY_STATS,
      ...(parsed.stats ?? {}),
      stamps: Array.isArray(parsed.stats?.stamps) ? parsed.stats.stamps : [],
      sceneStars: parsed.stats?.sceneStars ?? {},
    };
    // Reset dailyXp display if it's a new day
    const today = localDateKey();
    if (mergedStats.lastActiveDate && mergedStats.lastActiveDate !== today) {
      mergedStats.dailyXp = 0;
      if (mergedStats.lastActiveDate !== yesterdayDateKey()) {
        mergedStats.streakDays = 0;
      }
    }
    return {
      words: parsed.words ?? {},
      stats: mergedStats,
      mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
    };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(state: ProgressState, userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(state));
  } catch {
    // Non-persisting session; the in-memory state still drives the UI.
  }
}

function addDays(from: Date, days: number): string {
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function newProgress(now = new Date()): WordProgress {
  return {
    box: 1,
    dueAt: now.toISOString(),
    correctCount: 0,
    incorrectCount: 0,
    lastSeenAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

export function applyVerdict(
  current: WordProgress | undefined,
  verdict: Verdict,
  now = new Date()
): WordProgress {
  const base = current ?? newProgress(now);
  let box = base.box;
  if (verdict === "correct") box = Math.min(MASTERED_BOX, base.box + 1);
  else if (verdict === "incorrect") box = 1;

  return {
    box,
    dueAt: addDays(now, BOX_INTERVALS[box] ?? 0),
    correctCount: base.correctCount + (verdict === "correct" ? 1 : 0),
    incorrectCount: base.incorrectCount + (verdict === "incorrect" ? 1 : 0),
    lastSeenAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

function bumpStreakAndXp(stats: LifetimeStats, xpDelta: number, now = new Date()): LifetimeStats {
  const today = localDateKey(now);
  const yesterday = yesterdayDateKey(now);
  const isSameDay = stats.lastActiveDate === today;
  let streakDays = stats.streakDays;
  if (!isSameDay) {
    streakDays = stats.lastActiveDate === yesterday ? stats.streakDays + 1 : 1;
  }
  const bestStreak = Math.max(stats.bestStreak, streakDays);
  const dailyXp = (isSameDay ? stats.dailyXp : 0) + xpDelta;
  return {
    ...stats,
    xp: stats.xp + xpDelta,
    dailyXp,
    lastActiveDate: today,
    streakDays,
    bestStreak,
  };
}

export function recordVerdict(
  state: ProgressState,
  wordId: string,
  verdict: Verdict,
  now = new Date()
): ProgressState {
  const xpDelta =
    verdict === "correct" ? XP_PER_CORRECT : verdict === "partial" ? XP_PER_PARTIAL : 0;
  const stats = bumpStreakAndXp(
    {
      ...state.stats,
      reviewed: state.stats.reviewed + 1,
      correct: state.stats.correct + (verdict === "correct" ? 1 : 0),
      partial: state.stats.partial + (verdict === "partial" ? 1 : 0),
      incorrect: state.stats.incorrect + (verdict === "incorrect" ? 1 : 0),
    },
    xpDelta,
    now
  );
  const existingMistakes = state.mistakes ?? [];
  // When a learner gets a previously missed phrase completely right, resolve its coaching card!
  const mistakes =
    verdict === "correct"
      ? existingMistakes.filter((m) => m.wordId !== wordId)
      : existingMistakes;

  return {
    words: { ...state.words, [wordId]: applyVerdict(state.words[wordId], verdict, now) },
    stats,
    mistakes,
  };
}

/** Log a structured diagnostic mistake so the Focus Coach can personalize follow-up feedback. */
export function recordMistake(
  state: ProgressState,
  mistake: Omit<MistakeRecord, "timestamp">,
  now = new Date()
): ProgressState {
  const entry: MistakeRecord = { ...mistake, timestamp: now.toISOString() };
  const prior = (state.mistakes ?? []).filter(
    (m) => !(m.wordId === entry.wordId && m.kind === entry.kind)
  );
  return {
    ...state,
    mistakes: [entry, ...prior].slice(0, 25),
  };
}

/** Record an XP-only exercise (like a mini-dialogue or match round) that doesn't map 1:1 to one word. */
export function recordActivityXp(
  state: ProgressState,
  verdict: Verdict,
  now = new Date()
): ProgressState {
  const xpDelta =
    verdict === "correct" ? XP_PER_CORRECT : verdict === "partial" ? XP_PER_PARTIAL : 0;
  const stats = bumpStreakAndXp(
    {
      ...state.stats,
      reviewed: state.stats.reviewed + 1,
      correct: state.stats.correct + (verdict === "correct" ? 1 : 0),
      partial: state.stats.partial + (verdict === "partial" ? 1 : 0),
      incorrect: state.stats.incorrect + (verdict === "incorrect" ? 1 : 0),
    },
    xpDelta,
    now
  );
  return { ...state, stats };
}

export function awardRoundCompletion(
  state: ProgressState,
  level: number,
  correctCount: number,
  totalCount: number,
  now = new Date()
): { state: ProgressState; stars: number; newlyStamped: boolean; bonusXp: number } {
  const ratio = totalCount > 0 ? correctCount / totalCount : 1;
  const stars = ratio >= 0.85 ? 3 : ratio >= 0.55 ? 2 : 1;
  const newlyStamped = !state.stats.stamps.includes(level);
  const stamps = newlyStamped ? [...state.stats.stamps, level].sort((a, b) => a - b) : state.stats.stamps;
  const prevStars = state.stats.sceneStars[level] ?? 0;
  const sceneStars = { ...state.stats.sceneStars, [level]: Math.max(prevStars, stars) };
  const bonusXp = XP_ROUND_BONUS + stars * 5;
  const stats = bumpStreakAndXp(
    {
      ...state.stats,
      sessions: state.stats.sessions + 1,
      stamps,
      sceneStars,
    },
    bonusXp,
    now
  );
  return { state: { ...state, stats }, stars, newlyStamped, bonusXp };
}

/**
 * Certifies a level (and any prerequisite levels 1..level) at 100% mastery (Box 5/5)
 * after the learner passes the Certification Test, allowing them to skip ahead cleanly.
 */
export function certifyLevel(
  state: ProgressState,
  level: number,
  getLevelWords: (lvl: number) => VocabWord[],
  now = new Date()
): { state: ProgressState; certifiedWordIds: string[]; bonusXp: number } {
  const words = { ...state.words };
  const certifiedWordIds: string[] = [];
  const stampsSet = new Set(state.stats.stamps);
  const sceneStars = { ...state.stats.sceneStars };
  const certifiedIdSet = new Set<string>();

  for (let lvl = 1; lvl <= level; lvl += 1) {
    stampsSet.add(lvl);
    sceneStars[lvl] = Math.max(sceneStars[lvl] ?? 0, 3);
    for (const word of getLevelWords(lvl)) {
      certifiedIdSet.add(word.id);
      const existing = words[word.id];
      if (!existing || existing.box < MASTERED_BOX) {
        words[word.id] = {
          box: MASTERED_BOX,
          dueAt: addDays(now, BOX_INTERVALS[MASTERED_BOX]),
          correctCount: Math.max(existing?.correctCount ?? 0, MASTERED_BOX),
          incorrectCount: existing?.incorrectCount ?? 0,
          lastSeenAt: now.toISOString(),
          updatedAt: now.toISOString(),
        };
        certifiedWordIds.push(word.id);
      }
    }
  }

  const bonusXp = XP_CERT_BONUS;
  const stats = bumpStreakAndXp(
    {
      ...state.stats,
      sessions: state.stats.sessions + 1,
      stamps: Array.from(stampsSet).sort((a, b) => a - b),
      sceneStars,
    },
    bonusXp,
    now
  );

  const mistakes = (state.mistakes ?? []).filter((m) => !certifiedIdSet.has(m.wordId));

  return {
    state: { words, stats, mistakes },
    certifiedWordIds,
    bonusXp,
  };
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildSessionQueue(
  words: VocabWord[],
  state: ProgressState,
  size = DEFAULT_SESSION_SIZE,
  now = new Date()
): VocabWord[] {
  const due: VocabWord[] = [];
  const fresh: VocabWord[] = [];
  const rest: VocabWord[] = [];

  for (const word of words) {
    const progress = state.words[word.id];
    if (!progress) fresh.push(word);
    else if (new Date(progress.dueAt).getTime() <= now.getTime()) due.push(word);
    else rest.push(word);
  }

  rest.sort(
    (a, b) =>
      new Date(state.words[a.id].lastSeenAt).getTime() -
      new Date(state.words[b.id].lastSeenAt).getTime()
  );

  // Fresh words keep curriculum order (gentle progression) before shuffling extras
  return [...shuffle(due), ...fresh, ...rest].slice(0, size);
}

export function masteryForLevel(words: VocabWord[], state: ProgressState): number {
  if (words.length === 0) return 0;
  // Smooth beginner progress: each Leitner box step contributes 20% towards mastery
  const totalPoints = words.reduce((sum, word) => {
    const box = state.words[word.id]?.box ?? 0;
    return sum + Math.min(MASTERED_BOX, box);
  }, 0);
  return Math.round((totalPoints / (words.length * MASTERED_BOX)) * 100);
}

/** Words already learned that are due for spaced-repetition review. */
export function reviewDueCount(words: VocabWord[], state: ProgressState, now = new Date()): number {
  return words.filter((word) => {
    const progress = state.words[word.id];
    return Boolean(progress) && new Date(progress!.dueAt).getTime() <= now.getTime();
  }).length;
}

/** Never-seen words remaining in this scene. */
export function newWordsCount(words: VocabWord[], state: ProgressState): number {
  return words.filter((word) => !state.words[word.id]).length;
}

export function dueCount(words: VocabWord[], state: ProgressState, now = new Date()): number {
  return reviewDueCount(words, state, now);
}

const RANKS = [
  { minXp: 0, level: 1, title: "Tea Sipper", emoji: "🫖" },
  { minXp: 80, level: 2, title: "Dim Sum Fan", emoji: "🥟" },
  { minXp: 200, level: 3, title: "Tram Rider", emoji: "🚋" },
  { minXp: 380, level: 4, title: "Market Regular", emoji: "🛍️" },
  { minXp: 600, level: 5, title: "Street Chatter", emoji: "💬" },
  { minXp: 900, level: 6, title: "Hong Kong Local", emoji: "🌟" },
] as const;

export function rankForXp(xp: number): {
  level: number;
  title: string;
  emoji: string;
  nextXp: number | null;
} {
  let current: (typeof RANKS)[number] = RANKS[0];
  let nextXp: number | null = RANKS[1].minXp;
  for (let i = 0; i < RANKS.length; i += 1) {
    if (xp >= RANKS[i].minXp) {
      current = RANKS[i];
      nextXp = RANKS[i + 1]?.minXp ?? null;
    }
  }
  return { level: current.level, title: current.title, emoji: current.emoji, nextXp };
}
