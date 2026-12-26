"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { JyutpingSyllable } from "../../components/JyutpingSyllable";
import { ProfileBar } from "../../components/ProfileBar";
import { SpeedCycleButton, usePlaybackSpeed } from "../../components/SpeedCycleButton";
import { PROGRESS_EVENT } from "../../components/SyncInit";
import { playAudioById, playWord } from "../../lib/audio";
import { AUTH_EVENT } from "../../lib/auth";
import {
  DIFFICULTIES,
  DIFFICULTY_EVENT,
  DIFFICULTY_INFO,
  loadDifficulty,
  loadRepetitionLevel,
  REP_EVENT,
  saveDifficulty,
  saveRepetitionLevel,
  type DifficultyLevel,
  type RepetitionLevel,
} from "../../lib/display";
import {
  getSceneGateStatus,
  getSceneNextAction,
  getSceneStages,
  getSceneStandard,
  SCENE_GATE_MIN_LEARNED,
  STAGE_PASS_BOX,
  weakWordsForScene,
} from "../../lib/progression";
import { emptyProgress, loadProgress, MASTERED_BOX } from "../../lib/srs";
import { parseJyutping } from "../../lib/tone";
import type { ProgressState } from "../../lib/types";
import { dialoguesForLevel, levelMeta } from "../../lib/vocab";

const EMPTY: ProgressState = emptyProgress();

const REP_OPTIONS: { value: RepetitionLevel; label: string }[] = [
  { value: 1, label: "1× Standard" },
  { value: 2, label: "2× Extra Reps" },
  { value: 3, label: "3× Deep Drill" },
];

export function LevelBrowser({ level }: { level: number }) {
  const [progress, setProgress] = useState<ProgressState>(EMPTY);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [reps, setReps] = useState<RepetitionLevel>(1);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("beginner");
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [showDialogues, setShowDialogues] = useState(false);
  const [speed] = usePlaybackSpeed();

  useEffect(() => {
    const refresh = () => setProgress(loadProgress());
    const refreshReps = () => setReps(loadRepetitionLevel());
    const refreshDiff = () => setDifficulty(loadDifficulty());
    refresh();
    refreshReps();
    refreshDiff();
    window.addEventListener(PROGRESS_EVENT, refresh);
    window.addEventListener(AUTH_EVENT, refresh);
    window.addEventListener(REP_EVENT, refreshReps);
    window.addEventListener(DIFFICULTY_EVENT, refreshDiff);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, refresh);
      window.removeEventListener(AUTH_EVENT, refresh);
      window.removeEventListener(REP_EVENT, refreshReps);
      window.removeEventListener(DIFFICULTY_EVENT, refreshDiff);
    };
  }, []);

  const meta = levelMeta(level);
  if (!meta) return null;

  const standard = getSceneStandard(level);
  const gate = getSceneGateStatus(level, progress);
  const stages = getSceneStages(level, progress);
  const nextAction = getSceneNextAction(level, progress, reps);
  const dialogues = dialoguesForLevel(level);
  const weakWords = weakWordsForScene(level, progress);

  // Chronological Scene Gate Guard
  if (!gate.unlocked) {
    return (
      <main>
        <ProfileBar progress={progress} />
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center text-sm font-semibold text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
        >
          ← All scenes
        </Link>

        <section
          data-testid="scene-locked-gate"
          className="mt-3 rounded-3xl border-2 border-dashed border-amber-300 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-stone-100 text-3xl dark:bg-slate-800">
            🔒
          </div>
          <span className="mt-3 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            Scene {meta.level} · {standard.cefr} · {standard.actfl}
          </span>
          <h1 className="mt-2 text-2xl font-black text-stone-900 dark:text-stone-100">
            {meta.name} is Locked
          </h1>
          <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">{gate.blockedReason}</p>
          {gate.prevLevel ? (
            <div className="mt-5 flex flex-col gap-2.5">
              <Link
                href={`/levels/${gate.prevLevel}/session?track=cert&skipTo=${level}`}
                data-testid="locked-scene-cert-btn"
                className="inline-flex min-h-[50px] w-full items-center justify-center rounded-2xl border-b-4 border-rose-700 bg-rose-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
              >
                🎓 Take {getSceneStandard(gate.prevLevel).cefr} Cert Test to Skip Here →
              </Link>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Score 80%+ on the 10-question exam to certify prerequisite levels and unlock Scene{" "}
                {level} right away.
              </p>
              <Link
                href={`/levels/${gate.prevLevel}`}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border-2 border-stone-200 bg-white px-5 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800 dark:text-stone-200"
              >
                Or continue Scene {gate.prevLevel} normally →
              </Link>
            </div>
          ) : null}
        </section>
      </main>
    );
  }

  return (
    <main>
      <ProfileBar progress={progress} />

      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center text-sm font-semibold text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
      >
        ← All scenes
      </Link>

      <header className="mb-6 mt-2 rounded-2xl border-2 border-amber-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3.5">
          <span
            className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-3xl dark:bg-amber-950/60"
            aria-hidden="true"
          >
            {gate.accomplished ? "🏆" : meta.emoji}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                Scene {meta.level}
              </span>
              <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-800 dark:bg-rose-950/70 dark:text-rose-200">
                {standard.cefr} · {standard.actfl}
              </span>
              {gate.accomplished ? (
                <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                  ✓ Certified
                </span>
              ) : null}
            </div>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-stone-900 dark:text-stone-100">
              {meta.name}
            </h1>
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
              <span className="font-semibold text-stone-700 dark:text-stone-200">
                {meta.cantoneseJyutping}
              </span>{" "}
              ·{" "}
              <span className="font-han text-stone-400 dark:text-stone-500">
                {meta.cantoneseTitle}
              </span>
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
              {standard.canDo}
            </p>
          </div>
        </div>

        {/* Certification Mastery Progress + Clear How-It-Works Explanation */}
        <div className="mt-4 rounded-xl bg-amber-50/70 p-3.5 dark:bg-slate-950/70">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
            <span className="text-stone-800 dark:text-stone-100">
              {gate.accomplished
                ? `🏆 ${standard.cefr} Certified!`
                : `${standard.cefr} Certification Progress`}
            </span>
            <span className="text-amber-800 dark:text-amber-300">
              {gate.mastery}% mastery
            </span>
          </div>

          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-stone-200/90 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${
                gate.accomplished
                  ? "bg-emerald-500"
                  : "bg-gradient-to-r from-amber-400 to-rose-500"
              }`}
              style={{ width: `${gate.mastery}%` }}
            />
          </div>

          <p
            data-testid="mastery-explainer"
            className="mt-2 text-[11px] leading-relaxed text-stone-600 dark:text-stone-300"
          >
            {gate.accomplished
              ? `You reached 100% mastery and certified ${standard.cefr}.`
              : `How mastery works: Every correct answer levels up a phrase (0→5). Complete all 4 stages and keep practicing until every phrase reaches 5/5 (100%) to certify ${standard.cefr}.`}
            {!gate.gatePassed && level < 6
              ? ` Scene ${level + 1} unlocks once you learn ${SCENE_GATE_MIN_LEARNED}/${gate.totalWords} phrases (${gate.learnedCount} learned so far).`
              : ""}
          </p>
        </div>

        {/* Single Clear Progressive CTA */}
        <Link
          href={nextAction.href}
          data-testid="start-play-mix"
          className="mt-4 flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border-b-4 border-rose-700 bg-rose-600 px-4 py-3 text-left text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
        >
          <div className="min-w-0">
            <span className="block text-sm font-extrabold leading-tight">
              ▶ {nextAction.label}
              {difficulty !== "beginner" ? ` · ${DIFFICULTY_INFO[difficulty].badge}` : ""}
            </span>
            <span className="mt-0.5 block truncate text-[11px] font-medium text-rose-100">
              {nextAction.sublabel}
            </span>
          </div>
          <span className="shrink-0 text-sm font-black" aria-hidden="true">
            →
          </span>
        </Link>

        {/* Clean 1-line Cert Test Skip Option for learners who already know this level */}
        {!gate.accomplished ? (
          <Link
            href={`/levels/${level}/session?track=cert`}
            data-testid="take-cert-test-link"
            className="mt-2.5 flex min-h-[40px] w-full items-center justify-between rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2 text-xs font-bold text-stone-700 transition hover:border-amber-400 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-stone-200"
          >
            <span>🎓 Already know this level? Take {standard.cefr} Cert Test to skip ahead</span>
            <span className="shrink-0 font-extrabold text-amber-800 dark:text-amber-300">
              Test out →
            </span>
          </Link>
        ) : null}

        {/* Quiet Optional Drawer for Difficulty, Speed, Round Length & Specialty Drills */}
        <div className="mt-2.5">
          <button
            type="button"
            data-testid="more-practice-toggle"
            aria-expanded={showMoreOptions}
            onClick={() => setShowMoreOptions((v) => !v)}
            className="flex min-h-[38px] w-full items-center justify-between rounded-lg px-2 text-xs font-bold text-stone-500 transition hover:bg-stone-100/80 hover:text-stone-800 dark:text-stone-400 dark:hover:bg-slate-800 dark:hover:text-stone-200"
          >
            <span>
              More practice options ({DIFFICULTY_INFO[difficulty].label}, speed, drills)
            </span>
            <span>{showMoreOptions ? "▴" : "▾"}</span>
          </button>

          {showMoreOptions ? (
            <div
              data-testid="more-practice-drawer"
              className="animate-pop mt-2 space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <div>
                <span className="mb-1.5 block text-xs font-bold text-stone-600 dark:text-stone-300">
                  Exercise difficulty
                </span>
                <div
                  className="grid grid-cols-3 gap-1.5 rounded-lg bg-stone-200/70 p-1 dark:bg-slate-900"
                  role="group"
                  aria-label="Exercise difficulty"
                >
                  {DIFFICULTIES.map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      data-testid={`difficulty-${diff}`}
                      aria-pressed={difficulty === diff}
                      onClick={() => {
                        saveDifficulty(diff);
                        setDifficulty(diff);
                      }}
                      className={`min-h-[38px] rounded-md px-2 py-1 text-xs font-bold transition ${
                        difficulty === diff
                          ? "bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-stone-100"
                          : "text-stone-500 hover:text-stone-800 dark:text-stone-400"
                      }`}
                    >
                      {DIFFICULTY_INFO[diff].badge}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-[11px] text-stone-500 dark:text-stone-400">
                  {DIFFICULTY_INFO[difficulty].summary}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-stone-600 dark:text-stone-300">
                  Audio speed
                </span>
                <SpeedCycleButton speed={speed} onCycle={() => undefined} />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-bold text-stone-600 dark:text-stone-300">
                  Round repetition length
                </span>
                <div
                  className="grid grid-cols-3 gap-1.5 rounded-lg bg-stone-200/70 p-1 dark:bg-slate-900"
                  role="group"
                  aria-label="Repetition intensity"
                >
                  {REP_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      data-testid={`rep-level-${opt.value}`}
                      aria-pressed={reps === opt.value}
                      onClick={() => {
                        saveRepetitionLevel(opt.value);
                        setReps(opt.value);
                      }}
                      className={`min-h-[38px] rounded-md px-2 py-1 text-xs font-bold transition ${
                        reps === opt.value
                          ? "bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-stone-100"
                          : "text-stone-500 hover:text-stone-800 dark:text-stone-400"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <Link
                  href={`/levels/${level}/session?track=repeat&reps=${Math.max(2, reps)}`}
                  data-testid="start-repeat-drill"
                  className="flex min-h-[40px] items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 px-2 text-center text-[11px] font-bold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                >
                  🔁 Extra Reps{weakWords.length > 0 ? ` (${weakWords.length})` : ""}
                </Link>
                <Link
                  href={`/levels/${level}/session?track=tones&reps=${reps}`}
                  data-testid="start-tone-lab"
                  className="flex min-h-[40px] items-center justify-center rounded-lg border border-amber-300 bg-amber-50 px-2 text-center text-[11px] font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  🎵 Tones
                </Link>
                <Link
                  href={`/levels/${level}/session?track=dictation&reps=${reps}`}
                  data-testid="start-dictation-drill"
                  className="flex min-h-[40px] items-center justify-center rounded-lg border border-stone-200 bg-white px-2 text-center text-[11px] font-bold text-stone-700 hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800 dark:text-stone-200"
                >
                  ⌨️ Dictation
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </header>

      {/* Chronological Gated Phrase Stages */}
      <div className="space-y-5">
        {stages.map((stage) => (
          <section
            key={stage.stageNumber}
            data-testid={`phrase-stage-${stage.stageNumber}`}
            data-unlocked={stage.unlocked ? "true" : "false"}
            className={stage.unlocked ? "" : "opacity-75"}
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone-600 dark:text-stone-300">
                  {stage.unlocked ? (stage.completed ? "✅" : "🔓") : "🔒"} {stage.title}
                </h2>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-stone-600 dark:bg-slate-800 dark:text-stone-300">
                  {stage.learnedCount}/{stage.words.length}
                </span>
              </div>

              {stage.completed ? (
                <Link
                  href={`/levels/${level}/session?stage=${stage.stageNumber}&reps=${reps}`}
                  data-testid={`practice-stage-${stage.stageNumber}`}
                  className="text-xs font-bold text-amber-700 hover:underline dark:text-amber-400"
                >
                  Replay stage →
                </Link>
              ) : !stage.unlocked ? (
                <span className="text-[11px] font-semibold text-stone-400">
                  Finish Stage {stage.stageNumber - 1} to unlock
                </span>
              ) : null}
            </div>

            {stage.unlocked ? (
              <ul className="space-y-2">
                {stage.words.map((word) => {
                  const box = progress.words[word.id]?.box ?? 0;
                  const mastered = box >= MASTERED_BOX;
                  const learned = box >= STAGE_PASS_BOX;
                  const isPlaying = playingId === word.id;
                  return (
                    <li key={word.id}>
                      <button
                        type="button"
                        data-testid={`phrase-btn-${word.id}`}
                        onClick={async () => {
                          setPlayingId(word.id);
                          await playWord(word, { rate: speed });
                          setPlayingId(null);
                        }}
                        className={`w-full rounded-2xl border-2 p-3.5 text-left transition active:scale-[0.99] ${
                          isPlaying
                            ? "border-rose-400 bg-rose-50/70 dark:border-rose-500 dark:bg-rose-950/30"
                            : "border-stone-200/90 bg-white hover:border-amber-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-600"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span className="text-2xl leading-none" aria-hidden="true">
                            {word.emoji}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                                {word.english}
                              </span>
                              <span className="flex items-center gap-1.5 text-[11px] font-bold text-stone-400">
                                <span
                                  title={
                                    mastered
                                      ? "Level 5/5 (Mastered)"
                                      : learned
                                        ? `Level ${box}/5 — keep practicing to reach 5/5`
                                        : `Level ${box}/5 — answer correctly to level up`
                                  }
                                  className="flex items-center gap-1"
                                >
                                  <span className="flex gap-0.5">
                                    {[1, 2, 3, 4, 5].map((pip) => (
                                      <span
                                        key={pip}
                                        className={`h-1.5 w-1.5 rounded-full ${
                                          pip <= box
                                            ? "bg-emerald-500"
                                            : "bg-stone-200 dark:bg-slate-700"
                                        }`}
                                      />
                                    ))}
                                  </span>
                                  <span>{box}/5</span>
                                </span>
                                <span aria-hidden="true">{isPlaying ? "🔊" : "▶"}</span>
                              </span>
                            </div>

                            <div className="mt-1.5 flex flex-wrap items-center gap-2">
                              <span className="flex flex-wrap items-center gap-1 text-sm">
                                {parseJyutping(word.jyutping).map((syllable, index) => (
                                  <JyutpingSyllable
                                    key={`${word.id}-${index}`}
                                    syllable={syllable}
                                    showGlyph={false}
                                  />
                                ))}
                              </span>
                              <span className="font-han text-base text-stone-400 dark:text-stone-500">
                                {word.traditional}
                              </span>
                            </div>

                            {word.literal || word.tip ? (
                              <p className="mt-1.5 text-xs text-stone-500 dark:text-stone-400">
                                {word.literal ? (
                                  <span className="font-medium text-amber-700 dark:text-amber-400">
                                    Literally: &ldquo;{word.literal}&rdquo;
                                  </span>
                                ) : null}
                                {word.literal && word.tip ? " · " : ""}
                                {word.tip ? word.tip : null}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="rounded-2xl border-2 border-dashed border-stone-200 bg-stone-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
                <div className="flex flex-wrap gap-1.5">
                  {stage.words.map((w) => (
                    <span
                      key={w.id}
                      className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-stone-500 dark:bg-slate-800 dark:text-stone-400"
                    >
                      {w.emoji} {w.english}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        ))}

        {/* Optional Collapsible Mini-Conversations Preview */}
        {dialogues.length > 0 ? (
          <section className="pt-1">
            <button
              type="button"
              aria-expanded={showDialogues}
              onClick={() => setShowDialogues((v) => !v)}
              className="flex min-h-[44px] w-full items-center justify-between rounded-2xl border-2 border-stone-200/80 bg-white px-4 py-2 text-xs font-extrabold text-stone-600 transition hover:border-amber-300 dark:border-slate-800 dark:bg-slate-900 dark:text-stone-300"
            >
              <span>💬 Preview Mini-Conversations ({dialogues.length})</span>
              <span className="text-stone-400">{showDialogues ? "Hide ▴" : "Show ▾"}</span>
            </button>

            {showDialogues ? (
              <div className="mt-2.5 space-y-2.5">
                {dialogues.map((dlg) => {
                  const isPlaying = playingId === dlg.id;
                  const bestReply = dlg.options.find((o) => o.id === dlg.correctOptionId);
                  return (
                    <div
                      key={dlg.id}
                      className="rounded-2xl border-2 border-stone-200/90 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-2xl">{dlg.speakerEmoji}</span>
                          <div>
                            <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                              {dlg.speakerName}
                            </p>
                            <p className="text-xs text-stone-500 dark:text-stone-400">
                              {dlg.situation}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            setPlayingId(dlg.id);
                            await playAudioById(dlg.id, dlg.promptTraditional, { rate: speed });
                            setPlayingId(null);
                          }}
                          className="inline-flex min-h-[40px] shrink-0 items-center rounded-full bg-amber-100 px-3 text-xs font-bold text-amber-900 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-200"
                        >
                          {isPlaying ? "🔊 Playing" : "▶ Hear"}
                        </button>
                      </div>
                      <p className="mt-2 text-sm font-bold text-stone-900 dark:text-stone-100">
                        &ldquo;{dlg.promptJyutping}&rdquo;
                      </p>
                      <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                        <span className="font-han">{dlg.promptTraditional}</span> —{" "}
                        {dlg.promptEnglish}
                      </p>
                      {bestReply ? (
                        <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                          <span className="font-bold">Natural reply:</span>{" "}
                          <span className="font-semibold">{bestReply.jyutping}</span>{" "}
                          <span className="font-han text-emerald-700/80 dark:text-emerald-300/80">
                            ({bestReply.traditional})
                          </span>{" "}
                          — {bestReply.english}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </main>
  );
}
