export type Tone = 1 | 2 | 3 | 4 | 5 | 6;

export type SceneAccent = "rose" | "amber" | "teal" | "emerald" | "sky" | "violet";

export interface PhraseChunk {
  traditional: string;
  jyutping: string;
  english: string;
}

export interface VocabWord {
  id: string;
  level: number;
  levelName: string;
  category: string;
  traditional: string;
  simplified: string;
  jyutping: string;
  english: string;
  emoji: string;
  literal?: string;
  tip?: string;
  chunks?: PhraseChunk[];
}

export interface LevelMeta {
  level: number;
  name: string;
  cantoneseTitle: string;
  cantoneseJyutping: string;
  description: string;
  emoji: string;
  stampName: string;
  accent: SceneAccent;
  count: number;
}

export interface DialogueOption {
  id: string;
  traditional: string;
  jyutping: string;
  english: string;
  explanation: string;
}

export interface MiniDialogue {
  id: string;
  level: number;
  speakerName: string;
  speakerEmoji: string;
  speakerVoice: "female" | "male";
  situation: string;
  promptTraditional: string;
  promptJyutping: string;
  promptEnglish: string;
  correctOptionId: string;
  options: DialogueOption[];
}

export interface Syllable {
  /** The syllable as written, tone digit included: "hou2". */
  text: string;
  /** The syllable without its tone digit: "hou". */
  base: string;
  /** Null for anything that does not parse as a toned syllable. */
  tone: Tone | null;
}

export type Verdict = "correct" | "partial" | "incorrect";

export interface WordProgress {
  /** Leitner box, 1-5. Box 5 counts as mastered. */
  box: number;
  /** ISO timestamp of when this word is next due. */
  dueAt: string;
  correctCount: number;
  incorrectCount: number;
  lastSeenAt: string;
  updatedAt: string;
}

export interface LifetimeStats {
  sessions: number;
  reviewed: number;
  correct: number;
  partial: number;
  incorrect: number;
  xp: number;
  dailyXp: number;
  dailyGoal: number;
  lastActiveDate: string | null;
  streakDays: number;
  bestStreak: number;
  stamps: number[];
  sceneStars: Record<number, number>;
}

export interface MistakeRecord {
  wordId: string;
  level: number;
  kind: string;
  reason: string;
  tip: string;
  confusedWithId?: string;
  wrongTone?: Tone;
  expectedTone?: Tone;
  timestamp: string;
}

export interface ProgressState {
  words: Record<string, WordProgress>;
  stats: LifetimeStats;
  mistakes?: MistakeRecord[];
}
