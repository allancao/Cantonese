import dialoguesData from "../data/dialogues.json";
import data from "../data/vocab.json";
import type { LevelMeta, MiniDialogue, VocabWord } from "./types";

const vocab = data as { levels: LevelMeta[]; words: VocabWord[] };
const dialoguePayload = dialoguesData as { dialogues: MiniDialogue[] };

export const LEVELS: LevelMeta[] = vocab.levels;
export const WORDS: VocabWord[] = vocab.words;
export const DIALOGUES: MiniDialogue[] = dialoguePayload.dialogues;

export function wordsForLevel(level: number): VocabWord[] {
  return WORDS.filter((word) => word.level === level);
}

export function dialoguesForLevel(level: number): MiniDialogue[] {
  return DIALOGUES.filter((item) => item.level === level);
}

export function levelMeta(level: number): LevelMeta | undefined {
  return LEVELS.find((meta) => meta.level === level);
}

export function categoriesForLevel(level: number): { name: string; words: VocabWord[] }[] {
  const groups: { name: string; words: VocabWord[] }[] = [];
  for (const word of wordsForLevel(level)) {
    const existing = groups.find((group) => group.name === word.category);
    if (existing) {
      existing.words.push(word);
    } else {
      groups.push({ name: word.category, words: [word] });
    }
  }
  return groups;
}

function phoneticSimilarityScore(target: VocabWord, candidate: VocabWord): number {
  let score = 0;
  if (candidate.category === target.category) score += 3;
  const targetSyls = target.jyutping.toLowerCase().split(/\s+/).filter(Boolean);
  const candSyls = candidate.jyutping.toLowerCase().split(/\s+/).filter(Boolean);
  if (targetSyls.length === candSyls.length) score += 2;
  const targetBases = new Set(targetSyls.map((s) => s.replace(/[1-6]$/, "")));
  for (const s of candSyls) {
    if (targetBases.has(s.replace(/[1-6]$/, ""))) score += 3;
  }
  return score;
}

export function pickDistractors(target: VocabWord, count = 3, hard = false): VocabWord[] {
  const sameLevel = WORDS.filter(
    (w) => w.level === target.level && w.id !== target.id && w.english !== target.english
  );
  const otherLevels = WORDS.filter(
    (w) => w.level !== target.level && w.id !== target.id && w.english !== target.english
  );

  const shuffle = <T,>(items: T[]): T[] => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const orderedSame = hard
    ? shuffle(sameLevel).sort(
        (a, b) => phoneticSimilarityScore(target, b) - phoneticSimilarityScore(target, a)
      )
    : shuffle(sameLevel);

  const orderedOther = hard
    ? shuffle(otherLevels).sort(
        (a, b) => phoneticSimilarityScore(target, b) - phoneticSimilarityScore(target, a)
      )
    : shuffle(otherLevels);

  const chosen: VocabWord[] = [];
  const seenEnglish = new Set<string>([target.english]);

  for (const candidate of [...orderedSame, ...orderedOther]) {
    if (chosen.length >= count) break;
    if (seenEnglish.has(candidate.english)) continue;
    seenEnglish.add(candidate.english);
    chosen.push(candidate);
  }
  return chosen;
}
