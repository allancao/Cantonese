"use client";

import { useEffect, useState } from "react";
import { LevelCard } from "./components/LevelCard";
import { PassportBar } from "./components/PassportBar";
import { ProfileBar } from "./components/ProfileBar";
import { ScriptToggle } from "./components/ScriptToggle";
import { SoundGuide } from "./components/SoundGuide";
import { PROGRESS_EVENT } from "./components/SyncInit";
import { ToneLegend } from "./components/ToneLegend";
import { PROFILE_EVENT } from "./lib/profiles";
import {
  emptyProgress,
  loadProgress,
  masteryForLevel,
  newWordsCount,
  reviewDueCount,
} from "./lib/srs";
import type { ProgressState } from "./lib/types";
import { LEVELS, wordsForLevel } from "./lib/vocab";

const EMPTY: ProgressState = emptyProgress();

export default function HomePage() {
  const [progress, setProgress] = useState<ProgressState>(EMPTY);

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

  return (
    <main>
      <ProfileBar progress={progress} />

      <header className="mb-5">
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-black tracking-tight text-stone-900 dark:text-stone-100">
            JyutPlay
          </h1>
          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-extrabold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
            粵語
          </span>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-stone-600 dark:text-stone-300">
          Learn real conversational Hong Kong Cantonese from English—playful exercises,
          colour-coded tones, everyday mini-dialogues, and voice practice.
        </p>
      </header>

      <PassportBar levels={LEVELS} progress={progress} />

      <div className="mb-5">
        <SoundGuide />
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
          Conversational Scenes
        </h2>
        <ScriptToggle className="w-full sm:w-64" />
      </div>

      <div className="space-y-3.5">
        {LEVELS.map((meta) => {
          const words = wordsForLevel(meta.level);
          return (
            <LevelCard
              key={meta.level}
              meta={meta}
              mastery={masteryForLevel(words, progress)}
              reviewDue={reviewDueCount(words, progress)}
              freshCount={newWordsCount(words, progress)}
              stars={progress.stats.sceneStars[meta.level] ?? 0}
              stamped={progress.stats.stamps.includes(meta.level)}
            />
          );
        })}
      </div>

      <div className="mt-7">
        <ToneLegend />
      </div>
    </main>
  );
}
