"use client";

import Link from "next/link";
import { useState } from "react";
import { JyutpingSyllable } from "./JyutpingSyllable";
import { usePlaybackSpeed } from "./SpeedCycleButton";
import { playWord } from "../lib/audio";
import { getFocusCoaching } from "../lib/feedback";
import { parseJyutping } from "../lib/tone";
import type { ProgressState } from "../lib/types";

export function FeedbackCoachCard({
  progress,
  level,
}: {
  progress: ProgressState;
  level?: number;
}) {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [speed] = usePlaybackSpeed();
  const coaching = getFocusCoaching(progress, level);

  if (!coaching) return null;

  const drillHref =
    coaching.recommendedTrack === "tones"
      ? `/levels/${coaching.primaryLevel}/session?track=tones&reps=2`
      : `/levels/${coaching.primaryLevel}/session?track=repeat&reps=2`;

  return (
    <section
      aria-label="Personal Coaching Focus"
      data-testid="focus-coach-card"
      className="mb-5 rounded-2xl border-2 border-rose-200/90 bg-gradient-to-br from-rose-50/80 via-white to-amber-50/60 p-4 shadow-sm dark:border-rose-900/60 dark:from-slate-900 dark:via-slate-900 dark:to-rose-950/20"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="inline-block rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-700 dark:bg-rose-950 dark:text-rose-300">
            🎯 Coaching Feedback
          </span>
          <h2 className="mt-1 text-base font-black text-stone-900 dark:text-stone-100">
            Phrases to Sharpen
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
            {coaching.patternHeadline}
          </p>
        </div>

        <Link
          href={drillHref}
          data-testid="focus-coach-drill-btn"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border-b-4 border-rose-700 bg-rose-600 px-3.5 text-xs font-extrabold text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
        >
          {coaching.recommendedTrack === "tones"
            ? "🎵 Drill Tones ▶"
            : "🔁 Drill Tricky Phrases ▶"}
        </Link>
      </div>

      <ul className="mt-3 space-y-2">
        {coaching.items.map((item) => {
          const isPlaying = playingId === item.word.id;
          return (
            <li
              key={item.word.id}
              data-testid={`coach-item-${item.word.id}`}
              className="rounded-xl border border-rose-200/70 bg-white/90 p-3 dark:border-slate-800 dark:bg-slate-950/70"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-base" aria-hidden="true">
                      {item.word.emoji}
                    </span>
                    <span className="flex flex-wrap gap-1 text-xs">
                      {parseJyutping(item.word.jyutping).map((syl, idx) => (
                        <JyutpingSyllable
                          key={`${item.word.id}-c-${idx}`}
                          syllable={syl}
                          showGlyph={false}
                        />
                      ))}
                    </span>
                    <span className="font-han text-sm text-stone-400 dark:text-stone-500">
                      {item.word.traditional}
                    </span>
                    <span className="text-xs font-bold text-stone-800 dark:text-stone-200">
                      — {item.word.english}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                    {item.latestReason}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-stone-600 dark:text-stone-400">
                    💡 {item.tip}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    setPlayingId(item.word.id);
                    await playWord(item.word, { rate: speed });
                    setPlayingId(null);
                  }}
                  aria-label={`Hear ${item.word.english}`}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-sm text-amber-900 transition hover:bg-amber-100 active:scale-95 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                >
                  {isPlaying ? "🔊" : "▶"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
