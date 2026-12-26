import { parseJyutping, TONE_INFO } from "./tone";
import type { MistakeRecord, PhraseChunk, ProgressState, Tone, VocabWord } from "./types";
import { WORDS } from "./vocab";

export interface DiagnosticFeedback {
  headline: string;
  reason: string;
  coachingTip: string;
  /** Optional phrase the learner confused with the target (for A/B audio contrast). */
  confusedWord?: VocabWord;
  /** Optional tone contrast (guessed vs actual, for A/B tone audio contrast). */
  toneContrast?: {
    guessed: Tone;
    actual: Tone;
    syllableText: string;
  };
  /** Structured mistake record ready to persist in progress state. */
  record: Omit<MistakeRecord, "timestamp">;
}

/** Detect the most helpful English-speaker Jyutping sound tip for a given phrase. */
export function pronunciationCoachTip(word: VocabWord): string | null {
  const jp = word.jyutping.toLowerCase();
  if (/\bj[a-z]/.test(jp)) {
    return 'Sound cue: Jyutping "j" sounds like English "y" (e.g., jam2 ≈ "yum", jat1 ≈ "yut").';
  }
  if (/\bc[a-z]/.test(jp)) {
    return 'Sound cue: Jyutping "c" sounds like "ts" in "cats" (never like "k" or "ch").';
  }
  if (/\bz[a-z]/.test(jp)) {
    return 'Sound cue: Jyutping "z" sounds like "dz" in "beds" (crisp, no buzzing).';
  }
  if (/\bng[a-z0-9]/.test(jp)) {
    return 'Sound cue: "ng" at the start is the same sound as the end of "sing".';
  }
  if (/eo|oe/.test(jp)) {
    return 'Sound cue: "eo/oe" is a rounded vowel—like the "u" in "fur" with rounded lips.';
  }
  if (/\bm4\b/.test(jp)) {
    return 'Sound cue: "m4" is a low humming "mm" sound—the everyday Cantonese word for "not".';
  }
  return null;
}

/** Diagnose a wrong choice in Listen & Pick or Pick Cantonese with targeted contrast. */
export function diagnoseChoiceMistake(
  target: VocabWord,
  picked: VocabWord,
  kind: "listen-pick" | "pick-cantonese"
): DiagnosticFeedback {
  const targetSyls = parseJyutping(target.jyutping);
  const pickedSyls = parseJyutping(picked.jyutping);
  const sharedBase = targetSyls.some((ts) => pickedSyls.some((ps) => ps.base === ts.base));

  // Special high-value Hong Kong contrasts
  const pair = new Set([target.traditional, picked.traditional]);
  let coachingTip = target.tip ?? pronunciationCoachTip(target) ?? "";

  if (pair.has("唔該") && pair.has("多謝")) {
    coachingTip =
      'Classic Hong Kong distinction: use "m4 goi1" (唔該) for favours/service and "do1 ze6" (多謝) for gifts or compliments.';
  } else if (pair.has("呢度") && pair.has("嗰度")) {
    coachingTip =
      'Contrast: "ni1 dou6" (呢度) is right here near you; "go2 dou6" (嗰度) points further away over there.';
  } else if (pair.has("好熱呀") && pair.has("好凍呀")) {
    coachingTip =
      'Contrast: "jit6" (熱 = hot) vs "dung3" (凍 = cold/iced, same as 凍檸茶 iced lemon tea).';
  } else if (pair.has("一個") && pair.has("兩個")) {
    coachingTip =
      'Counting cue: "jat1 go3" (一個) is one; "loeng5 go3" (兩個) is two (always 兩, never 二, before a counter).';
  } else if (sharedBase) {
    coachingTip =
      `Both phrases share a similar syllable sound—tap both audio buttons below back-to-back to hear how "${target.jyutping}" differs from "${picked.jyutping}".`;
  } else if (!coachingTip) {
    coachingTip = target.literal
      ? `Memory hook: "${target.jyutping}" literally means "${target.literal}".`
      : `Listen to both clips side by side to lock "${target.jyutping}" = "${target.english}".`;
  }

  const reason =
    kind === "listen-pick"
      ? `You picked "${picked.english}" (${picked.jyutping}), but the audio was "${target.english}" (${target.jyutping}).`
      : `You chose ${picked.jyutping} ("${picked.english}") instead of ${target.jyutping} ("${target.english}").`;

  return {
    headline: sharedBase ? "Tricky sound-alike! Compare them:" : "Mix-up spotted — let's compare:",
    reason,
    coachingTip,
    confusedWord: picked,
    record: {
      wordId: target.id,
      level: target.level,
      kind,
      reason: `Confused with "${picked.english}" (${picked.jyutping})`,
      tip: coachingTip,
      confusedWithId: picked.id,
    },
  };
}

/** Diagnose wrong word/chunk order in Build the Phrase. */
export function diagnoseTileOrderMistake(
  target: VocabWord,
  builtChunks: PhraseChunk[],
  expectedChunks: PhraseChunk[]
): DiagnosticFeedback {
  const builtStr = builtChunks.map((c) => c.jyutping).join(" ");
  const expectedStr = expectedChunks.map((c) => c.jyutping).join(" ");

  const lastExpected = expectedChunks[expectedChunks.length - 1];
  const lastBuilt = builtChunks[builtChunks.length - 1];

  let coachingTip = target.tip ?? "";
  if (
    lastExpected &&
    ["呀", "啦", "喎", "㗎", "咋"].includes(lastExpected.traditional) &&
    lastBuilt?.traditional !== lastExpected.traditional
  ) {
    coachingTip = `Word-order rule: sentence-final particles like "${lastExpected.jyutping}" (${lastExpected.traditional}) always come at the very end to set the tone.`;
  } else if (
    expectedChunks[0]?.traditional === "唔好" &&
    builtChunks[0]?.traditional !== "唔好"
  ) {
    coachingTip =
      'Word-order rule: "m4 hou2" (唔好 = don\'t) goes right in front of the action verb.';
  } else if (
    expectedChunks[0]?.traditional === "我要" ||
    expectedChunks[0]?.traditional === "唔該"
  ) {
    coachingTip = `Word-order rule: lead politely with "${expectedChunks[0].jyutping}" (${expectedChunks[0].traditional}), then the quantity and item.`;
  } else if (!coachingTip) {
    coachingTip = `Chunk order: ${expectedChunks
      .map((c) => `${c.jyutping} (${c.english})`)
      .join(" → ")}.`;
  }

  return {
    headline: "Almost — watch the Cantonese word order:",
    reason: `You built "${builtStr}", while natural Cantonese orders it as "${expectedStr}".`,
    coachingTip,
    record: {
      wordId: target.id,
      level: target.level,
      kind: "tile-build",
      reason: `Word order slip ("${builtStr}")`,
      tip: coachingTip,
    },
  };
}

/** Diagnose a Tone Detective slip with pitch-contour contrast. */
export function diagnoseToneMistake(
  target: VocabWord,
  syllableIndex: number,
  guessedTone: Tone,
  actualTone: Tone
): DiagnosticFeedback {
  const syls = parseJyutping(target.jyutping);
  const syl = syls[syllableIndex];
  const guessedInfo = TONE_INFO[guessedTone];
  const actualInfo = TONE_INFO[actualTone];

  const coachingTip = `You heard Tone ${guessedTone} (${guessedInfo.contour} ${guessedInfo.arrow}), but "${syl?.text ?? ""}" is Tone ${actualTone} (${actualInfo.contour} ${actualInfo.arrow}, like ${actualInfo.example.jyutping} ${actualInfo.example.traditional}). Tap both tones below to hear the jump!`;

  return {
    headline: `Tone slip: Tone ${guessedTone} vs Tone ${actualTone}`,
    reason: `"${syl?.text ?? target.jyutping}" uses Tone ${actualTone} (${actualInfo.contour}), not Tone ${guessedTone} (${guessedInfo.contour}).`,
    coachingTip,
    toneContrast: {
      guessed: guessedTone,
      actual: actualTone,
      syllableText: syl?.text ?? target.jyutping,
    },
    record: {
      wordId: target.id,
      level: target.level,
      kind: "tone-quiz",
      reason: `Mixed up Tone ${guessedTone} (${guessedInfo.contour}) and Tone ${actualTone} (${actualInfo.contour})`,
      tip: coachingTip,
      wrongTone: guessedTone,
      expectedTone: actualTone,
    },
  };
}

/** Diagnose a Dictation or Spoken pronunciation error with actionable Jyutping/tone coaching. */
export function diagnoseProductionMistake(
  target: VocabWord,
  kind: "dictation" | "speak",
  detail: string,
  toneErrors: number[]
): DiagnosticFeedback {
  const syls = parseJyutping(target.jyutping);
  let coachingTip = "";

  if (toneErrors.length > 0) {
    const firstIdx = toneErrors[0];
    const syl = syls[firstIdx];
    const info = syl?.tone ? TONE_INFO[syl.tone] : null;
    if (syl && info) {
      coachingTip = `Focus on "${syl.text}": it's Tone ${syl.tone} (${info.contour} ${info.arrow}, like ${info.example.jyutping}). Try humming the pitch at 50% speed!`;
    }
  }
  if (!coachingTip) {
    coachingTip =
      pronunciationCoachTip(target) ??
      target.tip ??
      `Try listening at 75% or 50% speed to separate each syllable: ${target.jyutping}.`;
  }

  return {
    headline:
      toneErrors.length > 0
        ? "Right sounds — tune the pitch!"
        : kind === "speak"
          ? "Good try — listen & mimic the melody!"
          : "Not quite — break it down syllable by syllable:",
    reason: detail,
    coachingTip,
    record: {
      wordId: target.id,
      level: target.level,
      kind,
      reason: toneErrors.length > 0 ? `Tone slipped on ${target.jyutping}` : detail,
      tip: coachingTip,
      expectedTone:
        toneErrors.length > 0 && syls[toneErrors[0]]?.tone
          ? syls[toneErrors[0]].tone ?? undefined
          : undefined,
    },
  };
}

export interface FocusCoachingItem {
  word: VocabWord;
  missCount: number;
  latestReason: string;
  tip: string;
}

export interface FocusCoachingSummary {
  items: FocusCoachingItem[];
  patternHeadline: string;
  recommendedTrack: "repeat" | "tones";
  primaryLevel: number;
}

/**
 * Synthesizes personalized coaching insights from the learner's mistake history and
 * Leitner miss counts — optionally filtered to a single scene level.
 */
export function getFocusCoaching(
  progress: ProgressState,
  levelFilter?: number
): FocusCoachingSummary | null {
  const mistakes = (progress.mistakes ?? []).filter((m) =>
    levelFilter ? m.level === levelFilter : true
  );

  // Also include words with incorrectCount > 0 still below Box 3 (e.g. synced from another device)
  const wordById = new Map(WORDS.map((w) => [w.id, w]));
  const itemsMap = new Map<string, FocusCoachingItem>();

  for (const m of mistakes) {
    const word = wordById.get(m.wordId);
    if (!word) continue;
    const wp = progress.words[word.id];
    // Skip if already comfortably mastered (Box 4+)
    if (wp && wp.box >= 4) continue;
    const existing = itemsMap.get(word.id);
    if (existing) {
      existing.missCount += 1;
    } else {
      itemsMap.set(word.id, {
        word,
        missCount: Math.max(1, wp?.incorrectCount ?? 1),
        latestReason: m.reason,
        tip: m.tip,
      });
    }
  }

  for (const [wordId, wp] of Object.entries(progress.words)) {
    if (wp.incorrectCount <= 0 || wp.box >= 3) continue;
    const word = wordById.get(wordId);
    if (!word) continue;
    if (levelFilter && word.level !== levelFilter) continue;
    if (!itemsMap.has(wordId)) {
      itemsMap.set(wordId, {
        word,
        missCount: wp.incorrectCount,
        latestReason: `Missed ${wp.incorrectCount} time${wp.incorrectCount === 1 ? "" : "s"} — needs extra reps`,
        tip:
          pronunciationCoachTip(word) ??
          word.tip ??
          `Listen at 75% or 50% speed and repeat "${word.jyutping}" out loud.`,
      });
    }
  }

  const items = Array.from(itemsMap.values())
    .sort((a, b) => b.missCount - a.missCount)
    .slice(0, 4);

  if (items.length === 0) return null;

  // Detect dominant mistake pattern for tailored coaching advice
  const toneMistakes = mistakes.filter(
    (m) => m.kind === "tone-quiz" || m.expectedTone !== undefined
  ).length;
  const orderMistakes = mistakes.filter((m) => m.kind === "tile-build").length;

  let patternHeadline = `You have ${items.length} tricky phrase${items.length === 1 ? "" : "s"} ready for targeted review.`;
  let recommendedTrack: "repeat" | "tones" = "repeat";

  if (toneMistakes >= 2 && toneMistakes >= orderMistakes) {
    patternHeadline =
      "Most recent slips were Cantonese tone contours — try a quick Tone Detective round at 75% or 50% speed!";
    recommendedTrack = "tones";
  } else if (orderMistakes >= 2) {
    patternHeadline =
      "Watch Cantonese word order (especially final particles like 呀/啦 at the end) — repeat these phrases to lock the rhythm in!";
  }

  return {
    items,
    patternHeadline,
    recommendedTrack,
    primaryLevel: levelFilter ?? items[0].word.level,
  };
}
