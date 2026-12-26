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
import { emptyProgress, loadProgress } from "./lib/srs";
import type { ProgressState } from "./lib/types";
import { LEVELS, levelMeta } from "./lib/vocab";

const EMPTY: ProgressState = emptyProgress();

export default function HomePage() {
  const [progress, setProgress] = useState<ProgressState>(EMPTY);
  const [showReference, setShowReference] = useState(false);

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

      <header className="mb-4">
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-black tracking-tight text-stone-900 dark:text-stone-100">
            JyutPlay
          </h1>
          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-extrabold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
            粵語
          </span>
        </div>
        <p className="mt-1 text-sm text-stone-600 dark:text-stone-300">
          Follow the path below to progress naturally from CEFR Pre-A1 to B1 Cantonese.
        </p>
      </header>

      <PassportBar levels={LEVELS} progress={progress} />

      <FeedbackCoachCard progress={progress} />

      <div className="space-y-6">
        {STANDARD_TIERS.map((tier) => {
          const tierScenes = tier.levels
            .map((lvl) => levelMeta(lvl))
            .filter((m): m is NonNullable<typeof m> => Boolean(m));

          return (
            <section key={tier.id} aria-label={tier.name}>
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  {tier.name}
                </h2>
                <span className="text-[11px] font-bold text-stone-400 dark:text-stone-500">
                  {tier.cefrRange} · {tier.actflRange}
                </span>
              </div>

              <div className="space-y-3">
                {tierScenes.map((meta) => {
                  const gate = getSceneGateStatus(meta.level, progress);
                  const standard = getSceneStandard(meta.level);
                  return (
                    <LevelCard
                      key={meta.level}
                      meta={meta}
                      standard={standard}
                      gate={gate}
                      activeStage={activeStageNumber(meta.level, progress)}
                    />
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Collapsible Sound & Tone Reference (keeps Home uncluttered) */}
      <div className="mt-7">
        <button
          type="button"
          data-testid="home-reference-toggle"
          aria-expanded={showReference}
          onClick={() => setShowReference((v) => !v)}
          className="flex min-h-[46px] w-full items-center justify-between rounded-2xl border-2 border-stone-200/80 bg-white px-4 py-2.5 text-left text-xs font-extrabold text-stone-700 transition hover:border-amber-300 dark:border-slate-800 dark:bg-slate-900 dark:text-stone-200"
        >
          <span>🔤 Sound &amp; 6-Tone Reference</span>
          <span className="text-stone-400">{showReference ? "Hide ▴" : "Show ▾"}</span>
        </button>

        {showReference ? (
          <div className="mt-3 space-y-4">
            <SoundGuide />
            <ToneLegend />
          </div>
        ) : null}
      </div>
    </main>
  );
}
