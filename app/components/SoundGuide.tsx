"use client";

import { useState } from "react";
import { playAudioById } from "../lib/audio";
import { playPopSfx } from "../lib/sfx";

const CHEAT_ITEMS = [
  {
    letters: "j",
    soundsLike: 'like "y" in yes',
    example: "jam2 caa4 (飲茶)",
    clipId: "S2-001",
    fallback: "飲茶",
    meaning: "go for dim sum",
  },
  {
    letters: "c",
    soundsLike: 'like "ts" in cats',
    example: "coi3 (菜)",
    clipId: "S4-011",
    fallback: "菜",
    meaning: "vegetables",
  },
  {
    letters: "z",
    soundsLike: 'like "dz" in beds',
    example: "zou2 san4 (早晨)",
    clipId: "S1-002",
    fallback: "早晨",
    meaning: "good morning",
  },
  {
    letters: "ng",
    soundsLike: 'like "ng" in sing',
    example: "ngaan5 fan3 (眼瞓)",
    clipId: "S5-003",
    fallback: "眼瞓",
    meaning: "sleepy",
  },
  {
    letters: "eo / oe",
    soundsLike: 'like "u" in fur (rounded)',
    example: "seoi2 (水)",
    clipId: "S2-007",
    fallback: "水",
    meaning: "water",
  },
  {
    letters: "1–6",
    soundsLike: "the pitch melody",
    example: "baa4 baa1 (爸爸)",
    clipId: "S1-011",
    fallback: "爸爸",
    meaning: "Dad (low → high!)",
  },
];

export function SoundGuide() {
  const [open, setOpen] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);

  async function hear(clipId: string, fallback: string) {
    setPlayingId(clipId);
    await playAudioById(clipId, fallback);
    setPlayingId(null);
  }

  return (
    <section
      aria-label="English speaker's Jyutping sound guide"
      className="rounded-2xl border-2 border-sky-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <button
        type="button"
        onClick={() => {
          playPopSfx();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        data-testid="sound-guide-toggle"
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <div className="flex items-center gap-2.5">
          <span className="text-xl" aria-hidden="true">
            🔤
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
              New to Cantonese spelling?
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              6 quick sound tricks for English speakers (tap to hear!)
            </p>
          </div>
        </div>
        <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
          {open ? "Hide" : "Open"}
        </span>
      </button>

      {open ? (
        <ul className="animate-pop mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {CHEAT_ITEMS.map((item) => (
            <li key={item.letters}>
              <button
                type="button"
                onClick={() => void hear(item.clipId, item.fallback)}
                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition hover:border-sky-400 active:scale-[0.98] dark:hover:border-sky-500 ${
                  playingId === item.clipId
                    ? "border-sky-500 bg-sky-50 dark:bg-sky-950/50"
                    : "border-stone-200 bg-stone-50/70 dark:border-slate-800 dark:bg-slate-950/60"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-md bg-sky-600 px-1.5 py-0.5 font-mono text-xs font-bold text-white">
                      {item.letters}
                    </span>
                    <span className="text-xs font-semibold text-stone-700 dark:text-stone-200">
                      {item.soundsLike}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-stone-500 dark:text-stone-400">
                    {item.example} · {item.meaning}
                  </p>
                </div>
                <span className="shrink-0 text-base" aria-hidden="true">
                  {playingId === item.clipId ? "🔊" : "▶️"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
