"use client";

import { useEffect, useState } from "react";
import { FeedbackCoachCard } from "./components/FeedbackCoachCard";
import { LevelCard } from "./components/LevelCard";
import { PassportBar } from "./components/PassportBar";
import { ProfileBar } from "./components/ProfileBar";
import { SoundGuide } from "./components/SoundGuide";
import { PROGRESS_EVENT } from "./components/SyncInit";
import { ToneLegend } from "./components/ToneLegend";
import { AUTH_EVENT } from "./lib/auth";
import {
  activeStageNumber,
  getSceneGateStatus,
  getSceneStandard,
  STANDARD_TIERS,
} from "./lib/progression";
import { emptyProgress, loadProgress, reviewDueCount } from "./lib/srs";
import type { ProgressState } from "./lib/types";
import { LEVELS, levelMeta, wordsForLevel } from "./lib/vocab";

const EMPTY: ProgressState = emptyProgress();

export default function HomePage() {
  const [progress, setProgress] = useState<ProgressState>(EMPTY);

  useEffect(() => {
    const refresh = () => setProgress(loadProgress());
    refresh();
    window.addEventListener(PROGRESS_EVENT, refresh);
    window.addEventListener(AUTH_EVENT, refresh);
    return () => {
      window.removeEventListener(PROGRESS_EVENT, refresh);
      window.removeEventListener(AUTH_EVENT, refresh);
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
          Learn real conversational Hong Kong Cantonese step by step—mapped to CEFR &amp; ACTFL
          proficiency levels with gated stages, extra repetition drills, and pitch-true slow audio.
        </p>
      </header>

      <PassportBar levels={LEVELS} progress={progress} />

      <FeedbackCoachCard progress={progress} />

      <div className="mb-5">
        <SoundGuide />
      </div>

      <div className="space-y-7">
        {STANDARD_TIERS.map((tier) => {
          const tierScenes = tier.levels
            .map((lvl) => levelMeta(lvl))
            .filter((m): m is NonNullable<typeof m> => Boolean(m));
          const tierAccomplished = tierScenes.every(
            (m) => getSceneGateStatus(m.level, progress).accomplished
          );

          return (
            <section key={tier.id} aria-label={tier.name}>
              <div className="mb-3 rounded-2xl border border-stone-200/80 bg-white/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-stone-900 dark:text-stone-100">
                    {tier.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
                      {tier.cefrRange}
                    </span>
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-bold text-stone-600 dark:bg-slate-800 dark:text-stone-300">
                      {tier.actflRange}
                    </span>
                    {tierAccomplished ? (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        ✓ Tier Accomplished
                      </span>
                    ) : null}
                  </div>
                </div>
                <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
                  {tier.hkBenchmark} · {tier.summary}
                </p>
              </div>

              <div className="space-y-3.5">
                {tierScenes.map((meta) => {
                  const words = wordsForLevel(meta.level);
                  const gate = getSceneGateStatus(meta.level, progress);
                  const standard = getSceneStandard(meta.level);
                  return (
                    <LevelCard
                      key={meta.level}
                      meta={meta}
                      standard={standard}
                      gate={gate}
                      activeStage={activeStageNumber(meta.level, progress)}
                      reviewDue={reviewDueCount(words, progress)}
                      stars={progress.stats.sceneStars[meta.level] ?? 0}
                    />
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-7">
        <ToneLegend />
      </div>
    </main>
  );
}
