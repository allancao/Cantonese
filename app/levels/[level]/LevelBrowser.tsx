"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FeedbackCoachCard } from "../../components/FeedbackCoachCard";
import { JyutpingSyllable } from "../../components/JyutpingSyllable";
import { ProfileBar } from "../../components/ProfileBar";
import { SpeedCycleButton, usePlaybackSpeed } from "../../components/SpeedCycleButton";
import { PROGRESS_EVENT } from "../../components/SyncInit";
import { playAudioById, playWord } from "../../lib/audio";
import { AUTH_EVENT } from "../../lib/auth";
import {
  loadRepetitionLevel,
  REP_EVENT,
  saveRepetitionLevel,
  type RepetitionLevel,
} from "../../lib/display";
import {
  activeStageNumber,
  getSceneGateStatus,
  getSceneStages,
  getSceneStandard,
  LEVEL_ACCOMPLISHED_MASTERY,
  SCENE_GATE_MIN_LEARNED,
  STAGE_PASS_BOX,
  weakWordsForScene,
} from "../../lib/progression";
import { emptyProgress, loadProgress, MASTERED_BOX } from "../../lib/srs";
import { parseJyutping } from "../../lib/tone";
import type { ProgressState } from "../../lib/types";
import { dialoguesForLevel, levelMeta } from "../../lib/vocab";

const EMPTY: ProgressState = emptyProgress();

const REP_OPTIONS: { value: RepetitionLevel; label: string; hint: string }[] = [
  { value: 1, label: "1× Standard", hint: "Balanced mix" },
  { value: 2, label: "2× Extra Reps", hint: "2nd recall pass" },
  { value: 3, label: "3× Deep Drill", hint: "Intensive mastery" },
];

export function LevelBrowser({ level }: { level: number }) {
  const [progress, setProgress] = useState<ProgressState>(EMPTY);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [reps, setReps] = useState<RepetitionLevel>(1);
  const [speed] = usePlaybackSpeed();

  useEffect(() => {
    const refresh = () => setProgress(loadProgress());
    const refreshReps = () => setReps(loadRepetitionLevel());
    refresh();
    refreshReps();
    window.addEventListener(PROGRESS_EVENT, refresh);
    window.addEventListener(AUTH_EVENT, refresh);
    window.addEventListener(REP_EVENT, refreshReps);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, refresh);
      window.removeEventListener(AUTH_EVENT, refresh);
      window.removeEventListener(REP_EVENT, refreshReps);
    };
  }, []);

  const meta = levelMeta(level);
  if (!meta) return null;

  const standard = getSceneStandard(level);
  const gate = getSceneGateStatus(level, progress);
  const stages = getSceneStages(level, progress);
  const nextStage = activeStageNumber(level, progress);
  const dialogues = dialoguesForLevel(level);
  const weakWords = weakWordsForScene(level, progress);
  const stars = progress.stats.sceneStars[level] ?? 0;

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
          <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">
            {gate.blockedReason}
          </p>
          <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
            Scenes unlock in chronological order so each CEFR/ACTFL benchmark builds naturally on
            the phrases and tones you&apos;ve mastered.
          </p>
          {gate.prevLevel ? (
            <Link
              href={`/levels/${gate.prevLevel}`}
              className="mt-5 inline-flex min-h-[48px] items-center justify-center rounded-2xl border-b-4 border-rose-700 bg-rose-600 px-6 py-3 text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
            >
              Continue Scene {gate.prevLevel} →
            </Link>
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

      <header className="mb-5 mt-2 rounded-2xl border-2 border-amber-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-3.5">
          <span
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-3xl dark:bg-amber-950/60"
            aria-hidden="true"
          >
            {meta.emoji}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  Scene {meta.level}
                </span>
                <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-800 dark:bg-rose-950/70 dark:text-rose-200">
                  {standard.cefr} · {standard.actfl}
                </span>
                <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-600 dark:bg-slate-800 dark:text-stone-300">
                  {standard.hkBenchmark}
                </span>
              </div>
              <span className="text-sm">
                {[1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={
                      n <= stars ? "text-amber-400" : "text-stone-200 dark:text-slate-700"
                    }
                  >
                    ★
                  </span>
                ))}
              </span>
            </div>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-stone-900 dark:text-stone-100">
              {meta.name}
            </h1>
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
              <span className="font-semibold text-stone-700 dark:text-stone-200">
                {meta.cantoneseJyutping}
              </span>{" "}
              · <span className="font-han text-stone-400 dark:text-stone-500">{meta.cantoneseTitle}</span>
            </p>
            <p className="mt-2 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
              <strong className="text-stone-800 dark:text-stone-100">Can-do goal:</strong>{" "}
              {standard.canDo}
            </p>
          </div>
        </div>

        {/* Scene Gate & Mastery Progress */}
        <div className="mt-4 rounded-xl bg-amber-50/70 p-3 dark:bg-slate-950/70">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
            <span className="text-stone-700 dark:text-stone-200">
              {gate.accomplished
                ? `🏆 ${standard.cefr} Accomplished!`
                : gate.gatePassed && level < 6
                  ? `🔓 Scene ${level + 1} Unlocked! Reach ${LEVEL_ACCOMPLISHED_MASTERY}% mastery to accomplish ${standard.cefr}.`
                  : level < 6
                    ? `Gate to Scene ${level + 1}: ${gate.learnedCount}/${SCENE_GATE_MIN_LEARNED} phrases learned · ${gate.stampEarned ? "Stamp ✓" : "Complete 1 round"}`
                    : `${standard.cefr} Mastery: ${gate.mastery}% / ${LEVEL_ACCOMPLISHED_MASTERY}%`}
            </span>
            <span className="text-amber-800 dark:text-amber-300">{gate.mastery}% mastery</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200/80 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500 transition-[width]"
              style={{ width: `${gate.mastery}%` }}
            />
          </div>
        </div>

        {/* Repetition Intensity & Speed Controls */}
        <div className="mt-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-stone-600 dark:text-stone-300">
              🔁 Repetition intensity
            </span>
            <SpeedCycleButton speed={speed} onCycle={() => undefined} />
          </div>

          <div
            className="grid grid-cols-3 gap-1.5 rounded-xl bg-stone-100 p-1 dark:bg-slate-950"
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
                className={`min-h-[44px] rounded-lg px-2 py-1.5 text-center transition ${
                  reps === opt.value
                    ? "bg-white text-stone-900 shadow-sm dark:bg-slate-800 dark:text-stone-100"
                    : "text-stone-500 hover:text-stone-800 dark:text-stone-400"
                }`}
              >
                <span className="block text-xs font-extrabold">{opt.label}</span>
                <span className="block text-[10px] font-medium opacity-75">{opt.hint}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Launch Tracks */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Link
            href={`/levels/${level}/session?stage=${nextStage}&reps=${reps}`}
            data-testid="start-play-mix"
            className="flex min-h-[48px] items-center justify-center rounded-xl border-b-4 border-rose-700 bg-rose-600 px-4 py-2.5 text-center text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0 sm:col-span-3"
          >
            ▶ Play Stage {nextStage} ({reps}× Reps)
          </Link>
          <Link
            href={`/levels/${level}/session?track=repeat&reps=${Math.max(2, reps)}`}
            data-testid="start-repeat-drill"
            className="flex min-h-[44px] items-center justify-center rounded-xl border-2 border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            🔁 Extra Repetition{weakWords.length > 0 ? ` (${weakWords.length})` : ""}
          </Link>
          <Link
            href={`/levels/${level}/session?track=tones&reps=${reps}`}
            data-testid="start-tone-lab"
            className="flex min-h-[44px] items-center justify-center rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
          >
            🎵 Tone Detective
          </Link>
          <Link
            href={`/levels/${level}/session?track=dictation&reps=${reps}`}
            data-testid="start-dictation-drill"
            className="flex min-h-[44px] items-center justify-center rounded-xl border-2 border-stone-200 bg-stone-50 px-3 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800 dark:text-stone-200"
          >
            ⌨️ Dictation Drill
          </Link>
        </div>
      </header>

      <FeedbackCoachCard progress={progress} level={level} />

      <p className="mb-3 text-xs font-semibold text-stone-500 dark:text-stone-400">
        Phrases unlock in chronological stages (4 phrases per stage). Tap any unlocked phrase to
        hear native Hong Kong audio at your chosen speed!
      </p>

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
                  {stage.learnedCount}/{stage.words.length} learned
                </span>
              </div>

              {stage.unlocked ? (
                <Link
                  href={`/levels/${level}/session?stage=${stage.stageNumber}&reps=${reps}`}
                  data-testid={`practice-stage-${stage.stageNumber}`}
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  {stage.completed ? "🔁 Repeat stage" : "▶ Start stage"}
                </Link>
              ) : (
                <span className="text-[11px] font-semibold text-stone-400">
                  Finish Stage {stage.stageNumber - 1} to unlock
                </span>
              )}
            </div>

            {stage.unlocked ? (
              <ul className="space-y-2">
                {stage.words.map((word) => {
                  const box = progress.words[word.id]?.box ?? 0;
                  const mastered = box >= MASTERED_BOX;
                  const learned = box >= STAGE_PASS_BOX;
                  const needsPractice =
                    (progress.words[word.id]?.incorrectCount ?? 0) > 0 && box < 3;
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
                              <span className="flex flex-wrap items-center gap-1.5 text-sm font-extrabold text-stone-900 dark:text-stone-100">
                                {word.english}
                                {needsPractice ? (
                                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                                    Tricky
                                  </span>
                                ) : null}
                              </span>
                              <span className="flex items-center gap-1.5 text-xs text-stone-400">
                                <span
                                  title={
                                    mastered
                                      ? "Mastered (Box 5)"
                                      : learned
                                        ? `Learned (Box ${box}/${MASTERED_BOX})`
                                        : `Box ${box}/${MASTERED_BOX} — get right to reach Box 2`
                                  }
                                  className="flex gap-0.5"
                                >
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
                <p className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                  🔒 Complete all {STAGE_PASS_BOX >= 2 ? "4 phrases in Stage " : ""}
                  {stage.stageNumber - 1} to unlock these upcoming phrases:
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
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

        {dialogues.length > 0 ? (
          <section>
            <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              💬 Mini-Conversations in This Scene
            </h2>
            <div className="space-y-2.5">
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
                        className="inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-amber-100 px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-200"
                      >
                        {isPlaying ? "🔊 Playing" : "▶ Hear"}
                      </button>
                    </div>
                    <p className="mt-2 text-sm font-bold text-stone-900 dark:text-stone-100">
                      &ldquo;{dlg.promptJyutping}&rdquo;
                    </p>
                    <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                      <span className="font-han">{dlg.promptTraditional}</span> — {dlg.promptEnglish}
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
          </section>
        ) : null}
      </div>
    </main>
  );
}
