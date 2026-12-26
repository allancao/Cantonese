"use client";

import { useState } from "react";
import { ToneContourGlyph } from "./ToneContourGlyph";
import { playToneExample } from "../lib/audio";
import { ALL_TONES, TONE_INFO } from "../lib/tone";
import type { Tone } from "../lib/types";

/**
 * Interactive 6-tone reference: tap any tone tile to hear its pitch contour!
 */
export function ToneLegend({ compact = false }: { compact?: boolean }) {
  const [playingTone, setPlayingTone] = useState<Tone | null>(null);

  async function hearTone(tone: Tone) {
    setPlayingTone(tone);
    await playToneExample(tone);
    setPlayingTone(null);
  }

  return (
    <section
      aria-label="Cantonese tone reference"
      className="rounded-2xl border-2 border-stone-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold text-stone-800 dark:text-stone-200">
          🎵 6 Cantonese Tones
        </h2>
        <span className="shrink-0 text-[11px] font-semibold text-stone-500 dark:text-stone-400">
          Tap any to hear
        </span>
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ALL_TONES.map((tone) => {
          const info = TONE_INFO[tone];
          const isPlaying = playingTone === tone;
          return (
            <li key={tone}>
              <button
                type="button"
                data-testid={`tone-tile-${tone}`}
                onClick={() => void hearTone(tone)}
                className={`flex w-full items-center gap-2 rounded-xl border-2 px-2.5 py-2 text-left transition active:scale-[0.97] ${info.bg} ${info.border} ${
                  isPlaying ? "ring-2 ring-stone-900/20 dark:ring-white/30" : ""
                }`}
              >
                <ToneContourGlyph tone={tone} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className={`text-sm font-bold ${info.text}`}>
                    {info.example.jyutping}{" "}
                    <span className="font-han font-normal text-stone-700 dark:text-stone-300">
                      {info.example.traditional}
                    </span>
                  </div>
                  <div className="truncate text-[11px] text-stone-600 dark:text-stone-400">
                    {info.contour}
                    {compact ? null : ` · ${info.example.english}`}
                  </div>
                </div>
                <span className="text-xs opacity-70" aria-hidden="true">
                  {isPlaying ? "🔊" : "▶"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
