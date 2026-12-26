import { currentProficiencyStanding } from "../lib/progression";
import { rankForXp } from "../lib/srs";
import type { LevelMeta, ProgressState } from "../lib/types";

export function PassportBar({
  levels,
  progress,
}: {
  levels: LevelMeta[];
  progress: ProgressState;
}) {
  const { xp, dailyXp, dailyGoal, stamps } = progress.stats;
  const rank = rankForXp(xp);
  const standing = currentProficiencyStanding(progress);
  const goalPct = Math.min(100, Math.round((dailyXp / Math.max(1, dailyGoal)) * 100));

  return (
    <section
      aria-label="Proficiency Level, Daily Goal, and Hong Kong Passport"
      data-testid="passport-bar"
      className="mb-5 rounded-2xl border-2 border-amber-200/80 bg-gradient-to-br from-amber-50 via-white to-rose-50/70 p-4 shadow-sm dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-2xl shadow-inner dark:bg-amber-950/60"
            aria-hidden="true"
          >
            {rank.emoji}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                data-testid="current-standard-badge"
                className="rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white"
              >
                {standing.cefr} · {standing.actfl}
              </span>
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
                Rank {rank.level}
              </span>
            </div>
            <p className="mt-0.5 text-base font-extrabold text-stone-900 dark:text-stone-100">
              {rank.title}
            </p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-xs font-semibold text-stone-600 dark:text-stone-300">
            Today&apos;s goal
          </p>
          <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
            {dailyXp} / {dailyGoal} XP {goalPct >= 100 ? "🎉" : ""}
          </p>
        </div>
      </div>

      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-amber-100 dark:bg-slate-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-[width] duration-500"
          style={{ width: `${goalPct}%` }}
        />
      </div>

      <div className="mt-3.5">
        <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
          <span>Hong Kong Passport Stamps</span>
          <span>
            {stamps.length} / {levels.length}
          </span>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {levels.map((scene) => {
            const earned = stamps.includes(scene.level);
            return (
              <div
                key={scene.level}
                title={
                  earned
                    ? `Unlocked: ${scene.stampName}`
                    : `Finish ${scene.name} to unlock ${scene.stampName}`
                }
                data-testid={`stamp-${scene.level}`}
                data-earned={earned ? "true" : "false"}
                className={`flex flex-col items-center justify-center rounded-xl border-2 px-1 py-1.5 text-center transition ${
                  earned
                    ? "border-amber-400 bg-amber-50 shadow-sm dark:border-amber-500/70 dark:bg-amber-950/40"
                    : "border-dashed border-stone-200 bg-white/60 opacity-45 grayscale dark:border-slate-700 dark:bg-slate-950/50"
                }`}
              >
                <span className="text-lg leading-none" aria-hidden="true">
                  {scene.emoji}
                </span>
                <span className="mt-1 hidden truncate text-[10px] font-semibold text-stone-600 dark:text-stone-300 sm:block">
                  {scene.stampName.split(" ")[0]}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
