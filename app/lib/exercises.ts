import { parseJyutping } from "./tone";
import type { MiniDialogue, ProgressState, Tone, VocabWord } from "./types";
import { dialoguesForLevel, pickDistractors, wordsForLevel } from "./vocab";

export type SessionTrack = "play" | "tones" | "dictation";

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
    }
  | {
      id: string;
      kind: "pick-cantonese";
      word: VocabWord;
      options: VocabWord[];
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

/**
 * Builds a playful, scaffolded conversational round tailored for English-speaking
 * beginners (adult-prioritized with tones, cultural notes, and real dialogue).
 *
 * - Introduces up to 2 unseen phrases first so beginners never hit a cold wall.
 * - Mixes listening, meaning recall, matching pairs, phrase tile-building,
 *   a real Hong Kong mini-dialogue, Tone Detective ear training, and speaking.
 */
export function buildPlayRound(
  level: number,
  progress: ProgressState,
  track: SessionTrack = "play"
): ExerciseStep[] {
  const levelWords = wordsForLevel(level);
  if (levelWords.length === 0) return [];

  if (track === "tones") {
    const pool = shuffle(levelWords).slice(0, 6);
    const steps: ExerciseStep[] = [];
    pool.forEach((word, idx) => {
      const step = makeToneQuizStep(word, `tone-${word.id}-${idx}`);
      if (step) steps.push(step);
    });
    return steps;
  }

  if (track === "dictation") {
    const unseen = levelWords.filter((w) => !progress.words[w.id]);
    const seen = levelWords.filter((w) => Boolean(progress.words[w.id]));
    const selected = [...seen.slice(0, 4), ...unseen].slice(0, 8);
    return selected.map((word, idx) => ({
      id: `dict-${word.id}-${idx}`,
      kind: "dictation",
      word,
    }));
  }

  // Prioritize due words, then unseen words in natural order, then least-recently-seen
  const now = Date.now();
  const due = levelWords.filter((w) => {
    const p = progress.words[w.id];
    return p && new Date(p.dueAt).getTime() <= now;
  });
  const unseen = levelWords.filter((w) => !progress.words[w.id]);
  const seenNotDue = levelWords.filter((w) => {
    const p = progress.words[w.id];
    return p && new Date(p.dueAt).getTime() > now;
  });

  const focusWords = [...shuffle(due), ...unseen, ...shuffle(seenNotDue)].slice(0, 6);
  const steps: ExerciseStep[] = [];

  // 1. Teach up to 2 new phrases first so beginners actually learn before being quizzed!
  const freshToIntro = focusWords.filter((w) => !progress.words[w.id]).slice(0, 2);
  freshToIntro.forEach((word, idx) => {
    steps.push({ id: `intro-${word.id}-${idx}`, kind: "intro", word });
  });

  // 2. Listen & Pick (hear Cantonese -> pick English + emoji, 4 choices)
  const listenTarget = focusWords[0];
  steps.push({
    id: `listen-${listenTarget.id}`,
    kind: "listen-pick",
    word: listenTarget,
    options: shuffle([listenTarget, ...pickDistractors(listenTarget, 3)]),
  });

  // 3. Meaning -> Cantonese (English prompt -> pick Cantonese card, 4 choices)
  const pickTarget = focusWords[1] ?? focusWords[0];
  steps.push({
    id: `pick-canto-${pickTarget.id}`,
    kind: "pick-cantonese",
    word: pickTarget,
    options: shuffle([pickTarget, ...pickDistractors(pickTarget, 3)]),
  });

  // 4. Match Pairs (tactile 4-pair board — pre-shuffled so first frame never flickers)
  const matchWords = focusWords.slice(0, Math.min(4, focusWords.length));
  if (matchWords.length >= 3) {
    steps.push({
      id: `match-L${level}`,
      kind: "match-pairs",
      words: matchWords,
      leftOrder: shuffle(matchWords),
      rightOrder: shuffle(matchWords),
    });
  }

  // 5. Phrase Tile Builder (assemble a real multi-chunk conversational phrase!)
  const chunkable =
    focusWords.find((w) => w.chunks && w.chunks.length >= 2) ??
    levelWords.find((w) => w.chunks && w.chunks.length >= 2);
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

  // 6. Real-Life Mini-Dialogue!
  const sceneDialogues = dialoguesForLevel(level);
  if (sceneDialogues.length > 0) {
    const dlg = sceneDialogues[Math.floor(Math.random() * sceneDialogues.length)];
    steps.push({
      id: `dlg-${dlg.id}`,
      kind: "dialogue-reply",
      dialogue: dlg,
    });
  }

  // 7. Tone Detective ear-training check
  const toneTarget = focusWords[2] ?? focusWords[0];
  const toneStep = makeToneQuizStep(toneTarget, `tone-${toneTarget.id}`);
  if (toneStep) steps.push(toneStep);

  // 8. Final playful "Say It Out Loud!" pronunciation card (skippable cleanly if no mic)
  const speakTarget = focusWords[3] ?? focusWords[0];
  steps.push({
    id: `speak-${speakTarget.id}`,
    kind: "speak",
    word: speakTarget,
  });

  return steps;
}
