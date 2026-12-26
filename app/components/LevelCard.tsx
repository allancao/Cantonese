"use client";

import Link from "next/link";
import { useScriptPreference } from "./ScriptToggle";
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
  mastery,
  reviewDue,
  freshCount,
  stars,
  stamped,
}: {
  meta: LevelMeta;
  mastery: number;
  reviewDue: number;
  freshCount: number;
  stars: number;
  stamped: boolean;
}) {
  const accent = ACCENT_STYLES[meta.accent] ?? ACCENT_STYLES.rose;
  const script = useScriptPreference();

  return (
    <div
      data-testid={`scene-card-${meta.level}`}
      className={`rounded-2xl border-2 border-b-4 border-stone-200/90 bg-white p-4 shadow-sm transition ${accent.border} dark:border-slate-800 dark:bg-slate-900`}
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl p-2.5 text-3xl ${accent.badge}`}
          aria-hidden="true"
        >
          {meta.emoji}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                Scene {meta.level}
              </span>
              <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                {meta.name}
              </h2>
            </div>

            <div className="flex items-center gap-1 text-xs">
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  aria-hidden="true"
                  className={n <= stars ? "text-amber-400" : "text-stone-200 dark:text-slate-700"}
                >
                  ★
                </span>
              ))}
              {stamped ? (
                <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                  Stamped
                </span>
              ) : null}
            </div>
          </div>

          <p className="mt-0.5 text-xs font-medium text-stone-500 dark:text-stone-400">
            {script === "jyutping" ? (
              <>
                <span className="font-semibold text-stone-700 dark:text-stone-200">
                  {meta.cantoneseJyutping}
                </span>{" "}
                · <span className="font-han">{meta.cantoneseTitle}</span>
              </>
            ) : (
              <>
                <span className="font-han text-sm text-stone-700 dark:text-stone-300">
                  {meta.cantoneseTitle}
                </span>{" "}
                · {meta.cantoneseJyutping}
              </>
            )}
          </p>

          <p className="mt-1.5 text-sm leading-snug text-stone-600 dark:text-stone-300">
            {meta.description}
          </p>
        </div>
      </div>

      <div className="mt-3.5 flex items-center gap-3">
        <div className="flex-1">
          <div className="h-2 overflow-hidden rounded-full bg-stone-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${accent.bar}`}
              style={{ width: `${mastery}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] font-semibold text-stone-500 dark:text-stone-400">
            <span>{mastery}% learned</span>
            <span>
              {reviewDue > 0
                ? `${reviewDue} to review`
                : freshCount > 0
                  ? `${freshCount} new phrases`
                  : `${meta.count} phrases`}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href={`/levels/${meta.level}`}
            data-testid={`browse-scene-${meta.level}`}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border-2 border-stone-200 px-3.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50 active:scale-95 dark:border-slate-700 dark:text-stone-200 dark:hover:bg-slate-800"
          >
            Explore
          </Link>
          <Link
            href={`/levels/${meta.level}/session`}
            data-testid={`play-scene-${meta.level}`}
            className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 text-xs font-extrabold shadow-sm transition hover:brightness-105 active:scale-95 ${accent.pill}`}
          >
            Play ▶
          </Link>
        </div>
      </div>
    </div>
  );
}
