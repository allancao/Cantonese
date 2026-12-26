import Link from "next/link";
import {
  currentProficiencyStanding,
  getGlobalNextAction,
  getSceneGateStatus,
  getSceneStandard,
} from "../lib/progression";
import type { LevelMeta, ProgressState } from "../lib/types";

export function PassportBar({
  levels,
  progress,
}: {
  levels: LevelMeta[];
  progress: ProgressState;
}) {
  const { dailyXp, dailyGoal } = progress.stats;
  const standing = currentProficiencyStanding(progress);
  const nextAction = getGlobalNextAction(progress);
  const goalPct = Math.min(100, Math.round((dailyXp / Math.max(1, dailyGoal)) * 100));
  const isFirstTimeLearner =
    progress.stats.sessions === 0 && Object.keys(progress.words).length === 0;

  return (
    <section
      aria-label="Certification Path and Next Step"
      data-testid="passport-bar"
      className="mb-6 rounded-2xl border-2 border-amber-200/80 bg-gradient-to-br from-amber-50 via-white to-rose-50/70 p-4 shadow-sm dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="current-standard-badge"
            className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-white"
          >
            {standing.cefr} · {standing.actfl}
          </span>
          <span className="text-xs font-bold text-stone-600 dark:text-stone-300">
            {standing.accomplishedCount} / {levels.length} certified
          </span>
        </div>

        <span className="text-xs font-bold text-stone-500 dark:text-stone-400">
          Today: <span className="text-rose-600 dark:text-rose-400">{dailyXp}/{dailyGoal} XP</span>{" "}
          {goalPct >= 100 ? "🎉" : ""}
        </span>
      </div>

      {/* 6-Level Certification Milestone Strip */}
      <div className="mt-3 grid grid-cols-6 gap-1.5" aria-label="Certification levels">
        {levels.map((scene) => {
          const gate = getSceneGateStatus(scene.level, progress);
          const std = getSceneStandard(scene.level);
          const shortCefr = std.cefr.replace("CEFR ", "");
          return (
            <div
              key={scene.level}
              title={
                gate.accomplished
                  ? `${std.cefr} Certified (${gate.mastery}%)`
                  : gate.unlocked
                    ? `${std.cefr}: ${gate.mastery}% mastery`
                    : `${std.cefr}: Locked`
              }
              data-testid={`stamp-${scene.level}`}
              data-earned={gate.accomplished ? "true" : "false"}
              className={`flex flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-center transition ${
                gate.accomplished
                  ? "border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : gate.unlocked
                    ? "border-amber-300 bg-white text-stone-800 shadow-sm dark:border-amber-700 dark:bg-slate-800 dark:text-stone-100"
                    : "border-dashed border-stone-200 bg-white/50 text-stone-400 opacity-60 dark:border-slate-700 dark:bg-slate-950/40"
              }`}
            >
              <span className="text-sm leading-none" aria-hidden="true">
                {gate.accomplished ? "🏆" : gate.unlocked ? scene.emoji : "🔒"}
              </span>
              <span className="mt-1 text-[10px] font-extrabold leading-none">{shortCefr}</span>
            </div>
          );
        })}
      </div>

      {/* Single Progressive Next-Step CTA */}
      <Link
        href={nextAction.href}
        data-testid="home-continue-btn"
        className="mt-4 flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl border-b-4 border-rose-700 bg-rose-600 px-4 py-2.5 text-left text-white transition hover:bg-rose-500 active:translate-y-0.5 active:border-b-0"
      >
        <div className="min-w-0">
          <span className="block text-sm font-extrabold leading-tight">
            ▶ {nextAction.label}
          </span>
          <span className="mt-0.5 block truncate text-[11px] font-medium text-rose-100">
            Scene {nextAction.level} · {nextAction.sublabel}
          </span>
        </div>
        <span className="shrink-0 text-sm font-black" aria-hidden="true">
          →
        </span>
      </Link>

      {isFirstTimeLearner ? (
        <Link
          href="/placement"
          data-testid="first-time-placement-link"
          className="mt-2.5 flex min-h-[42px] w-full items-center justify-between rounded-xl border border-amber-300/90 bg-white/85 px-3.5 py-2 text-xs font-bold text-stone-700 transition hover:border-rose-300 hover:bg-rose-50/40 dark:border-slate-700 dark:bg-slate-800/80 dark:text-stone-200"
        >
          <span>🧭 Already know some Cantonese? Take a 2-min Placement Evaluation</span>
          <span className="shrink-0 font-extrabold text-rose-600 dark:text-rose-400">Start →</span>
        </Link>
      ) : null}
    </section>
  );
}
