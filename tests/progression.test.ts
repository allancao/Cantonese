import assert from "node:assert/strict";
import test from "node:test";
import { nextSpeed, speedLabel } from "../app/lib/display";
import { buildPlayRound } from "../app/lib/exercises";
import {
  buildNextPlacementStep,
  computePlacementResult,
  createPlacementState,
  recordPlacementAnswer,
} from "../app/lib/placement";
import {
  activeStageNumber,
  currentProficiencyStanding,
  getSceneGateStatus,
  getSceneNextAction,
  getSceneStages,
  SCENE_GATE_MIN_LEARNED,
  weakWordsForScene,
} from "../app/lib/progression";
import { certifyLevel, emptyProgress, recordVerdict } from "../app/lib/srs";
import { wordsForLevel } from "../app/lib/vocab";

test("speech speed cycles cleanly 100% -> 75% -> 50% -> 100%", () => {
  assert.equal(nextSpeed(1), 0.75);
  assert.equal(nextSpeed(0.75), 0.5);
  assert.equal(nextSpeed(0.5), 1);
  assert.equal(speedLabel(1), "100%");
  assert.equal(speedLabel(0.75), "75%");
  assert.equal(speedLabel(0.5), "50%");
});

test("chronological phrase stages unlock sequentially as each 4-phrase stage reaches Box 2", () => {
  let progress = emptyProgress();
  const level1Words = wordsForLevel(1);

  let stages = getSceneStages(1, progress);
  assert.equal(stages.length, 4);
  assert.equal(stages[0].unlocked, true);
  assert.equal(stages[1].unlocked, false);
  assert.equal(activeStageNumber(1, progress), 1);

  // Promoting first 4 phrases to Box 2 unlocks Stage 2
  for (const w of level1Words.slice(0, 4)) {
    progress = recordVerdict(progress, w.id, "correct");
  }
  stages = getSceneStages(1, progress);
  assert.equal(stages[0].completed, true);
  assert.equal(stages[1].unlocked, true);
  assert.equal(stages[2].unlocked, false);
  assert.equal(activeStageNumber(1, progress), 2);
});

test("scene gates enforce chronological CEFR/ACTFL unlocking (12 phrases + stamp)", () => {
  let progress = emptyProgress();
  const level1Words = wordsForLevel(1);

  assert.equal(getSceneGateStatus(1, progress).unlocked, true);
  assert.equal(getSceneGateStatus(2, progress).unlocked, false);
  assert.equal(currentProficiencyStanding(progress).cefr, "CEFR Pre-A1");

  // 12 phrases learned, but no stamp yet -> still locked
  for (const w of level1Words.slice(0, SCENE_GATE_MIN_LEARNED)) {
    progress = recordVerdict(progress, w.id, "correct");
  }
  assert.equal(getSceneGateStatus(2, progress).unlocked, false);

  // Add Scene 1 stamp -> Scene 2 (CEFR A1) unlocks!
  progress = {
    ...progress,
    stats: { ...progress.stats, stamps: [1] },
  };
  assert.equal(getSceneGateStatus(2, progress).unlocked, true);
  assert.equal(getSceneGateStatus(3, progress).unlocked, false);
  assert.equal(currentProficiencyStanding(progress).cefr, "CEFR A1");
});

test("repetition intensity levels (1x, 2x, 3x) scale round repetitions and respect locked stages", () => {
  const progress = emptyProgress();
  const stage1Ids = new Set(wordsForLevel(1).slice(0, 4).map((w) => w.id));

  const r1 = buildPlayRound(1, progress, { stageNumber: 1, reps: 1 });
  const r2 = buildPlayRound(1, progress, { stageNumber: 1, reps: 2 });
  const r3 = buildPlayRound(1, progress, { stageNumber: 1, reps: 3 });

  assert.ok(r2.length > r1.length, `expected 2x (${r2.length}) > 1x (${r1.length})`);
  assert.ok(r3.length > r2.length, `expected 3x (${r3.length}) > 2x (${r2.length})`);

  // Ensure every single-word step in Stage 1 round stays within unlocked Stage 1 phrases
  for (const step of r1) {
    if ("word" in step) {
      assert.ok(stage1Ids.has(step.word.id), `unexpected locked word ${step.word.id} in Stage 1`);
    }
  }
});

test("getSceneNextAction guides learners naturally from stages -> mastery rounds -> next scene", () => {
  let progress = emptyProgress();
  const level1Words = wordsForLevel(1);

  // Fresh learner -> Play Stage 1
  assert.equal(getSceneNextAction(1, progress).kind, "stage");
  assert.equal(getSceneNextAction(1, progress).stageNumber, 1);

  // Finish all 16 phrases to Box 2 (40% mastery) + stamp -> automatically switches to Mastery Round!
  for (const w of level1Words) {
    progress = recordVerdict(progress, w.id, "correct");
  }
  progress = { ...progress, stats: { ...progress.stats, stamps: [1] } };
  const masteryAction = getSceneNextAction(1, progress);
  assert.equal(masteryAction.kind, "mastery");
  assert.ok(masteryAction.href.includes("track=repeat"));

  // Even at Box 3 (60%) and Box 4 (80%), weakWordsForScene still targets phrases until 100%
  for (const w of level1Words) {
    progress = recordVerdict(progress, w.id, "correct");
  }
  assert.equal(weakWordsForScene(1, progress).length, 16);
  assert.equal(getSceneNextAction(1, progress).kind, "mastery");

  for (const w of level1Words) {
    progress = recordVerdict(progress, w.id, "correct");
  }
  assert.equal(getSceneGateStatus(1, progress).accomplished, false);
  assert.equal(weakWordsForScene(1, progress).length, 16);

  // One more correct pass -> Box 5 (100% mastery) -> Certified! Next action moves to Scene 2
  for (const w of level1Words) {
    progress = recordVerdict(progress, w.id, "correct");
  }
  assert.equal(getSceneGateStatus(1, progress).mastery, 100);
  assert.equal(getSceneGateStatus(1, progress).accomplished, true);
  assert.equal(getSceneNextAction(1, progress).kind, "next-scene");
  assert.equal(getSceneNextAction(1, progress).level, 2);
});

test("difficulty levels scale scaffolding, tone choices (4 vs 6), and active dictation steps", () => {
  const progress = emptyProgress();
  const beg = buildPlayRound(1, progress, { stageNumber: 1, difficulty: "beginner" });
  const inter = buildPlayRound(1, progress, { stageNumber: 1, difficulty: "intermediate" });
  const adv = buildPlayRound(1, progress, { stageNumber: 1, difficulty: "advanced" });

  const begIntros = beg.filter((s) => s.kind === "intro").length;
  const advIntros = adv.filter((s) => s.kind === "intro").length;
  assert.ok(begIntros > 0, "beginner should include intro steps");
  assert.equal(advIntros, 0, "advanced should skip intro cards and go straight to recall");

  const interDict = inter.filter((s) => s.kind === "dictation").length;
  const advDict = adv.filter((s) => s.kind === "dictation").length;
  assert.ok(interDict >= 1, "intermediate adds dictation");
  assert.ok(advDict >= 2, "advanced adds 2 dictation steps");

  const begTone = beg.find((s) => s.kind === "tone-quiz");
  const advTone = adv.find((s) => s.kind === "tone-quiz");
  assert.equal(begTone?.kind === "tone-quiz" && begTone.toneChoices.length, 4);
  assert.equal(advTone?.kind === "tone-quiz" && advTone.toneChoices.length, 6);
});

test("certification test spans all stages and certifyLevel promotes 1..level to 100% to skip ahead", () => {
  const fresh = emptyProgress();
  const exam = buildPlayRound(2, fresh, { track: "cert" });
  assert.equal(exam.length, 10);

  // Passing Scene 2's cert test certifies Scenes 1 and 2 at 100% and immediately unlocks Scene 3!
  const { state, certifiedWordIds } = certifyLevel(fresh, 2, wordsForLevel);
  assert.equal(certifiedWordIds.length, 32);
  assert.equal(getSceneGateStatus(1, state).mastery, 100);
  assert.equal(getSceneGateStatus(2, state).mastery, 100);
  assert.equal(getSceneGateStatus(2, state).accomplished, true);
  assert.equal(getSceneGateStatus(3, state).unlocked, true);
});

test("adaptive placement evaluation dynamically triangulates beginner, mid-level, and fluent learners", () => {
  // 1. All wrong -> steps down 3 -> 2 -> 1 and places at Scene 1 (Beginner)
  let low = createPlacementState();
  assert.equal(low.currentProbeLevel, 3);
  while (!low.done) {
    const step = buildNextPlacementStep(low);
    low = recordPlacementAnswer(low, step, false);
  }
  const lowResult = computePlacementResult(low);
  assert.equal(lowResult.placedLevel, 1);
  assert.equal(lowResult.certifyUpToLevel, 0);
  assert.equal(lowResult.recommendedDifficulty, "beginner");

  // 2. All correct -> steps up 3 -> 5 -> 6 and certifies through B1 (Advanced)
  let high = createPlacementState();
  const seenLevels: number[] = [];
  while (!high.done) {
    const step = buildNextPlacementStep(high);
    seenLevels.push(step.probeLevel);
    high = recordPlacementAnswer(high, step, true);
  }
  assert.ok(seenLevels.includes(3) && seenLevels.includes(5) && seenLevels.includes(6));
  const highResult = computePlacementResult(high);
  assert.equal(highResult.placedLevel, 6);
  assert.equal(highResult.certifyUpToLevel, 6);
  assert.equal(highResult.recommendedDifficulty, "advanced");

  // 3. Mid-level speaker (nails <=3, misses >=4) -> triangulates right around Scene 4 (Intermediate)
  let mid = createPlacementState();
  while (!mid.done) {
    const step = buildNextPlacementStep(mid);
    mid = recordPlacementAnswer(mid, step, step.probeLevel <= 3);
  }
  const midResult = computePlacementResult(mid);
  assert.ok(midResult.placedLevel >= 3 && midResult.placedLevel <= 4);
  assert.equal(midResult.recommendedDifficulty, "intermediate");
});
