"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { JyutpingSyllable } from "../../components/JyutpingSyllable";
import { ProfileBar } from "../../components/ProfileBar";
import { ScriptToggle, useScriptPreference } from "../../components/ScriptToggle";
import { PROGRESS_EVENT } from "../../components/SyncInit";
import { playAudioById, playWord } from "../../lib/audio";
import { PROFILE_EVENT } from "../../lib/profiles";
import {
  emptyProgress,
  loadProgress,
  MASTERED_BOX,
  masteryForLevel,
  newWordsCount,
  reviewDueCount,
} from "../../lib/srs";
import { parseJyutping } from "../../lib/tone";
import type { ProgressState } from "../../lib/types";
import {
  categoriesForLevel,
  dialoguesForLevel,
  levelMeta,
  wordsForLevel,
} from "../../lib/vocab";

const EMPTY: ProgressState = emptyProgress();

export function LevelBrowser({ level }: { level: number }) {
  const [progress, setProgress] = useState<ProgressState>(EMPTY);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const script = useScriptPreference();

  useEffect(() => {
    const refresh = () => setProgress(loadProgress());
    refresh();
    window.addEventListener(PROGRESS_EVENT, refresh);
    window.addEventListener(PROFILE_EVENT, refresh);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, refresh);
      window.removeEventListener(PROFILE_EVENT, refresh);
    };
  }, []);

  const meta = levelMeta(level);
  if (!meta) return null;

  const words = wordsForLevel(level);
  const categories = categoriesForLevel(level);
  const dialogues = dialoguesForLevel(level);
  const mastery = masteryForLevel(words, progress);
  const reviewDue = reviewDueCount(words, progress);
  const fresh = newWordsCount(words, progress);
  const stars = progress.stats.sceneStars[level] ?? 0;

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
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                Scene {meta.level}
              </span>
              <span className="text-sm">
                {[1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={n <= stars ? "text-amber-400" : "text-stone-200 dark:text-slate-700"}
                  >
                    ★
                  </span>
                ))}
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-stone-900 dark:text-stone-100">
              {meta.name}
            </h1>
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
              <span className="font-han text-sm text-stone-700 dark:text-stone-300">
                {meta.cantoneseTitle}
              </span>{" "}
              · {meta.cantoneseJyutping}
            </p>
            <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">{meta.description}</p>
          </div>
        </div>

        <div className="mt-4 h-2 overflow-hidden rounded-full bg-stone-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500 transition-[width]"
            style={{ width: `${mastery}%` }}
          />
        </div>
        <p className="mt-1.5 text-xs font-semibold text-stone-500 dark:text-stone-400">
          {meta.count} everyday phrases · {mastery}% learned ·{" "}
          {reviewDue > 0 ? `${reviewDue} due for review` : `${fresh} new to explore`}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Link
            href={`/levels/${level}/session`}
            data-testid="start-play-mix"
            className="flex min-h-[48px] items-center justify-center rounded-xl border-b-4 border-rose-700 bg-rose-600 px-4 py-2.5 text-center text-sm font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0 sm:col-span-2"
          >
            ▶ Start Conversational Round
          </Link>
          <Link
            href={`/levels/${level}/session?track=tones`}
            data-testid="start-tone-lab"
            className="flex min-h-[44px] items-center justify-center rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
          >
            🎵 Tone Detective
          </Link>
          <Link
            href={`/levels/${level}/session?track=dictation`}
            data-testid="start-dictation-drill"
            className="flex min-h-[44px] items-center justify-center rounded-xl border-2 border-stone-200 bg-stone-50 px-3 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800 dark:text-stone-200"
          >
            ⌨️ Dictation &amp; Speak Drill
          </Link>
        </div>
      </header>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-stone-500 dark:text-stone-400">
          Tap any phrase below to hear native Hong Kong audio!
        </p>
        <ScriptToggle className="w-full sm:w-64" />
      </div>

      <div className="space-y-5">
        {categories.map((category) => (
          <section key={category.name}>
            <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              {category.name}
            </h2>
            <ul className="space-y-2">
              {category.words.map((word) => {
                const box = progress.words[word.id]?.box ?? 0;
                const mastered = box >= MASTERED_BOX;
                const isPlaying = playingId === word.id;
                return (
                  <li key={word.id}>
                    <button
                      type="button"
                      data-testid={`phrase-btn-${word.id}`}
                      onClick={async () => {
                        setPlayingId(word.id);
                        await playWord(word);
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
                            <span className="flex items-center gap-1.5 text-xs text-stone-400">
                              <span
                                title={mastered ? "Mastered" : `Progress: ${box}/${MASTERED_BOX}`}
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
                            {script === "characters" ? (
                              <span className="font-han text-xl font-medium text-stone-900 dark:text-stone-100">
                                {word.traditional}
                              </span>
                            ) : null}
                            <span className="flex flex-wrap items-center gap-1 text-xs">
                              {parseJyutping(word.jyutping).map((syllable, index) => (
                                <JyutpingSyllable
                                  key={`${word.id}-${index}`}
                                  syllable={syllable}
                                  showGlyph={false}
                                />
                              ))}
                            </span>
                            {script === "jyutping" ? (
                              <span className="font-han text-base text-stone-500 dark:text-stone-400">
                                {word.traditional}
                              </span>
                            ) : null}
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
                          await playAudioById(dlg.id, dlg.promptTraditional);
                          setPlayingId(null);
                        }}
                        className="inline-flex min-h-[44px] shrink-0 items-center rounded-full bg-amber-100 px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-200"
                      >
                        {isPlaying ? "🔊 Playing" : "▶ Hear"}
                      </button>
                    </div>
                    <p className="mt-2 font-han text-base font-medium text-stone-900 dark:text-stone-100">
                      &ldquo;{dlg.promptTraditional}&rdquo;
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {dlg.promptJyutping} — {dlg.promptEnglish}
                    </p>
                    {bestReply ? (
                      <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                        <span className="font-bold">Natural reply:</span>{" "}
                        <span className="font-han">{bestReply.traditional}</span> ({bestReply.jyutping}) —{" "}
                        {bestReply.english}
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
