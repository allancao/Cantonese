import assert from "node:assert/strict";
import test from "node:test";
import {
  diagnoseChoiceMistake,
  diagnoseProductionMistake,
  diagnoseTileOrderMistake,
  diagnoseToneMistake,
  getFocusCoaching,
} from "../app/lib/feedback";
import { emptyProgress, recordMistake, recordVerdict } from "../app/lib/srs";
import { WORDS } from "../app/lib/vocab";

function wordByTraditional(trad: string) {
  const found = WORDS.find((w) => w.traditional === trad);
  assert.ok(found, `missing word ${trad}`);
  return found;
}

test("diagnoseChoiceMistake explains high-value Hong Kong contrasts and attaches confusedWord", () => {
  const mGoi = wordByTraditional("唔該");
  const doZe = wordByTraditional("多謝");

  const diag = diagnoseChoiceMistake(mGoi, doZe, "listen-pick");
  assert.equal(diag.confusedWord?.id, doZe.id);
  assert.match(diag.coachingTip, /favours\/service/i);
  assert.match(diag.coachingTip, /gifts/i);
  assert.equal(diag.record.confusedWithId, doZe.id);
});

test("diagnoseTileOrderMistake flags misplaced sentence-final particles", () => {
  const phrase = wordByTraditional("幾好呀");
  assert.ok(phrase.chunks && phrase.chunks.length === 2);
  const reversed = [phrase.chunks[1], phrase.chunks[0]];

  const diag = diagnoseTileOrderMistake(phrase, reversed, phrase.chunks);
  assert.match(diag.coachingTip, /sentence-final particles/i);
  assert.equal(diag.record.kind, "tile-build");
});

test("diagnoseToneMistake builds A/B tone contrast for pitch ear-training", () => {
  const dad = wordByTraditional("爸爸"); // baa4 baa1
  const diag = diagnoseToneMistake(dad, 0, 1, 4);

  assert.deepEqual(diag.toneContrast, {
    guessed: 1,
    actual: 4,
    syllableText: "baa4",
  });
  assert.match(diag.coachingTip, /high level/i);
  assert.match(diag.coachingTip, /low falling/i);
});

test("diagnoseProductionMistake surfaces Jyutping English-speaker sound cues", () => {
  const dimSum = wordByTraditional("飲茶"); // jam2 caa4
  const diag = diagnoseProductionMistake(dimSum, "dictation", "Not quite", []);
  assert.match(diag.coachingTip, /"j" sounds like English "y"/i);
});

test("Focus Coach detects tone patterns and automatically clears resolved mistakes", () => {
  let progress = emptyProgress();
  const w1 = wordByTraditional("爸爸");
  const w2 = wordByTraditional("媽媽");

  const d1 = diagnoseToneMistake(w1, 0, 1, 4);
  const d2 = diagnoseToneMistake(w2, 0, 1, 4);

  progress = recordVerdict(progress, w1.id, "partial");
  progress = recordMistake(progress, d1.record);
  progress = recordVerdict(progress, w2.id, "partial");
  progress = recordMistake(progress, d2.record);

  const coaching = getFocusCoaching(progress, 1);
  assert.ok(coaching);
  assert.equal(coaching.recommendedTrack, "tones");
  assert.equal(coaching.items.length, 2);

  // Answering w1 completely right clears its mistake record
  progress = recordVerdict(progress, w1.id, "correct");
  const updated = getFocusCoaching(progress, 1);
  assert.ok(updated);
  assert.equal(updated.items.some((i) => i.word.id === w1.id), false);
});
