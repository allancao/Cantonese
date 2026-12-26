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

export function pickDistractors(target: VocabWord, count = 3): VocabWord[] {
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

  const chosen: VocabWord[] = [];
  const seenEnglish = new Set<string>([target.english]);

  for (const candidate of [...shuffle(sameLevel), ...shuffle(otherLevels)]) {
    if (chosen.length >= count) break;
    if (seenEnglish.has(candidate.english)) continue;
    seenEnglish.add(candidate.english);
    chosen.push(candidate);
  }
  return chosen;
}
