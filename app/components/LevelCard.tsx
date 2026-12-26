import Link from "next/link";
import {
  LEVEL_ACCOMPLISHED_MASTERY,
  type SceneGateStatus,
  type SceneStandard,
} from "../lib/progression";
import type { LevelMeta, SceneAccent } from "../lib/types";

const ACCENT_STYLES: Record<
  SceneAccent,
  { border: string; badge: string; bar: string }
> = {
  rose: {
    border: "hover:border-rose-400 dark:hover:border-rose-500",
    badge: "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300",
    bar: "bg-rose-500",
  },
  amber: {
    border: "hover:border-amber-400 dark:hover:border-amber-500",
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
    bar: "bg-amber-500",
  },
  teal: {
    border: "hover:border-teal-400 dark:hover:border-teal-500",
    badge: "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300",
    bar: "bg-teal-500",
  },
  emerald: {
    border: "hover:border-emerald-400 dark:hover:border-emerald-500",
    badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
    bar: "bg-emerald-500",
  },
  sky: {
    border: "hover:border-sky-400 dark:hover:border-sky-500",
    badge: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
    bar: "bg-sky-500",
  },
  violet: {
    border: "hover:border-violet-400 dark:hover:border-violet-500",
    badge: "bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-300",
    bar: "bg-violet-500",
  },
};

export function LevelCard({
  meta,
  standard,
  gate,
  activeStage,
}: {
  meta: LevelMeta;
  standard: SceneStandard;
  gate: SceneGateStatus;
  activeStage: number;
}) {
  const accent = ACCENT_STYLES[meta.accent] ?? ACCENT_STYLES.rose;

  const content = (
    <div className="flex items-start gap-3.5">
      <div
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${
          gate.unlocked
            ? accent.badge
            : "bg-stone-200/70 grayscale dark:bg-slate-800"
        }`}
        aria-hidden="true"
      >
        {gate.accomplished ? "🏆" : gate.unlocked ? meta.emoji : "🔒"}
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
          </div>

          {gate.accomplished ? (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
              ✓ Certified
            </span>
          ) : gate.unlocked ? (
            <span className="text-xs font-bold text-stone-400 dark:text-stone-500">
              Open →
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-stone-400">Locked</span>
          )}
        </div>

        <h3 className="mt-0.5 text-base font-extrabold text-stone-900 dark:text-stone-100">
          {meta.name}
        </h3>
        <p className="text-xs text-stone-500 dark:text-stone-400">
          <span className="font-semibold text-stone-700 dark:text-stone-200">
            {meta.cantoneseJyutping}
          </span>{" "}
          · <span className="font-han text-stone-400 dark:text-stone-500">{meta.cantoneseTitle}</span>
        </p>

        {gate.unlocked ? (
          <div className="mt-3">
            <div className="relative h-2 overflow-hidden rounded-full bg-stone-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-[width] duration-500 ${
                  gate.accomplished ? "bg-emerald-500" : accent.bar
                }`}
                style={{ width: `${gate.mastery}%` }}
              />
              {/* 75% certification target tick */}
              <div
                aria-hidden="true"
                className="absolute bottom-0 top-0 w-0.5 bg-stone-400/70 dark:bg-stone-500/70"
                style={{ left: `${LEVEL_ACCOMPLISHED_MASTERY}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold text-stone-500 dark:text-stone-400">
              <span>
                {gate.accomplished
                  ? `${gate.mastery}% mastery · ${standard.cefr} complete`
                  : `${gate.mastery}% / ${LEVEL_ACCOMPLISHED_MASTERY}% to certify ${standard.cefr}`}
              </span>
              <span>
                {gate.learnedCount >= gate.totalWords
                  ? `${gate.learnedCount}/${gate.totalWords} phrases`
                  : `Stage ${activeStage}/4`}
              </span>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs font-medium text-stone-500 dark:text-stone-400">
            {gate.blockedReason}
          </p>
        )}
      </div>
    </div>
  );

  if (!gate.unlocked) {
    return (
      <div
        data-testid={`scene-card-${meta.level}`}
        data-locked="true"
        className="rounded-2xl border-2 border-dashed border-stone-200 bg-stone-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/50"
      >
        {content}
      </div>
    );
  }

  return (
    <Link
      href={`/levels/${meta.level}`}
      data-testid={`scene-card-${meta.level}`}
      data-locked="false"
      className={`block rounded-2xl border-2 border-b-4 border-stone-200/90 bg-white p-4 shadow-sm transition active:translate-y-0.5 ${accent.border} dark:border-slate-800 dark:bg-slate-900`}
    >
      {content}
    </Link>
  );
}
