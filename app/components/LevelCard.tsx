import Link from "next/link";
import type { SceneGateStatus, SceneStandard } from "../lib/progression";
import type { LevelMeta, SceneAccent } from "../lib/types";

const ACCENT_STYLES: Record<
  SceneAccent,
  { border: string; badge: string; bar: string; pill: string }
> = {
  rose: {
    border: "hover:border-rose-400 dark:hover:border-rose-500",
    badge: "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300",
    bar: "bg-rose-500",
    pill: "bg-rose-600 text-white",
  },
  amber: {
    border: "hover:border-amber-400 dark:hover:border-amber-500",
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
    bar: "bg-amber-500",
    pill: "bg-amber-500 text-white",
  },
  teal: {
    border: "hover:border-teal-400 dark:hover:border-teal-500",
    badge: "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300",
    bar: "bg-teal-500",
    pill: "bg-teal-600 text-white",
  },
  emerald: {
    border: "hover:border-emerald-400 dark:hover:border-emerald-500",
    badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
    bar: "bg-emerald-500",
    pill: "bg-emerald-600 text-white",
  },
  sky: {
    border: "hover:border-sky-400 dark:hover:border-sky-500",
    badge: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
    bar: "bg-sky-500",
    pill: "bg-sky-600 text-white",
  },
  violet: {
    border: "hover:border-violet-400 dark:hover:border-violet-500",
    badge: "bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-300",
    bar: "bg-violet-500",
    pill: "bg-violet-600 text-white",
  },
};

export function LevelCard({
  meta,
  standard,
  gate,
  activeStage,
  reviewDue,
  stars,
}: {
  meta: LevelMeta;
  standard: SceneStandard;
  gate: SceneGateStatus;
  activeStage: number;
  reviewDue: number;
  stars: number;
}) {
  const accent = ACCENT_STYLES[meta.accent] ?? ACCENT_STYLES.rose;

  return (
    <div
      data-testid={`scene-card-${meta.level}`}
      data-locked={gate.unlocked ? "false" : "true"}
      className={`rounded-2xl border-2 border-b-4 p-4 shadow-sm transition ${
        gate.unlocked
          ? `border-stone-200/90 bg-white ${accent.border} dark:border-slate-800 dark:bg-slate-900`
          : "border-dashed border-stone-200 bg-stone-50/80 dark:border-slate-800 dark:bg-slate-900/50"
      }`}
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl p-2.5 text-3xl ${
            gate.unlocked
              ? accent.badge
              : "bg-stone-200/70 grayscale dark:bg-slate-800"
          }`}
          aria-hidden="true"
        >
          {gate.unlocked ? meta.emoji : "🔒"}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                Scene {meta.level}
              </span>
              <span className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-extrabold text-stone-700 dark:bg-slate-800 dark:text-stone-300">
                {standard.cefr} · {standard.actfl}
              </span>
              {gate.accomplished ? (
                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  ✓ Accomplished
                </span>
              ) : null}
            </div>

            {gate.unlocked ? (
              <div className="flex items-center gap-1 text-xs">
                {[1, 2, 3].map((n) => (
                  <span
                    key={n}
                    aria-hidden="true"
                    className={
                      n <= stars ? "text-amber-400" : "text-stone-200 dark:text-slate-700"
                    }
                  >
                    ★
                  </span>
                ))}
              </div>
            ) : (
              <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-bold text-stone-600 dark:bg-slate-800 dark:text-stone-400">
                Locked
              </span>
            )}
          </div>

          <h3 className="mt-0.5 text-base font-extrabold text-stone-900 dark:text-stone-100">
            {meta.name}
          </h3>

          <p className="mt-0.5 text-xs font-medium text-stone-500 dark:text-stone-400">
            <span className="font-semibold text-stone-700 dark:text-stone-200">
              {meta.cantoneseJyutping}
            </span>{" "}
            · <span className="font-han text-stone-400 dark:text-stone-500">{meta.cantoneseTitle}</span>
          </p>

          <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
            <span className="font-bold text-stone-700 dark:text-stone-200">Can-do:</span>{" "}
            {standard.canDo}
          </p>
        </div>
      </div>

      {gate.unlocked ? (
        <div className="mt-3.5 flex flex-wrap items-center gap-3">
          <div className="min-w-[160px] flex-1">
            <div className="h-2 overflow-hidden rounded-full bg-stone-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-[width] duration-500 ${accent.bar}`}
                style={{ width: `${gate.mastery}%` }}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] font-semibold text-stone-500 dark:text-stone-400">
              <span>
                {gate.learnedCount}/{gate.totalWords} learned · {gate.mastery}%
              </span>
              <span>
                {reviewDue > 0 ? `${reviewDue} due` : `Stage ${activeStage}/4`}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={`/levels/${meta.level}`}
              data-testid={`browse-scene-${meta.level}`}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-stone-200 px-3.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50 active:scale-95 dark:border-slate-700 dark:text-stone-200 dark:hover:bg-slate-800"
            >
              Stages &amp; Reps
            </Link>
            <Link
              href={`/levels/${meta.level}/session?stage=${activeStage}`}
              data-testid={`play-scene-${meta.level}`}
              className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-xs font-extrabold shadow-sm transition hover:brightness-105 active:scale-95 ${accent.pill}`}
            >
              Play ▶
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-white/80 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          <p className="text-xs font-medium text-stone-600 dark:text-stone-400">
            🔒 {gate.blockedReason}
          </p>
          {gate.prevLevel ? (
            <Link
              href={`/levels/${gate.prevLevel}`}
              className="inline-flex min-h-[38px] shrink-0 items-center rounded-lg bg-stone-900 px-3 text-xs font-bold text-white transition hover:bg-stone-700 dark:bg-stone-100 dark:text-stone-900"
            >
              Go to Scene {gate.prevLevel} →
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}
