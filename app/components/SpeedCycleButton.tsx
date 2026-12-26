"use client";

import { useEffect, useState } from "react";
import {
  loadSpeed,
  nextSpeed,
  saveSpeed,
  SPEED_EVENT,
  speedLabel,
  type PlaybackSpeed,
} from "../lib/display";

export function usePlaybackSpeed(): [PlaybackSpeed, () => PlaybackSpeed] {
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);

  useEffect(() => {
    const refresh = () => setSpeed(loadSpeed());
    refresh();
    window.addEventListener(SPEED_EVENT, refresh);
    return () => window.removeEventListener(SPEED_EVENT, refresh);
  }, []);

  function cycle(): PlaybackSpeed {
    const updated = nextSpeed(speed);
    saveSpeed(updated);
    setSpeed(updated);
    return updated;
  }

  return [speed, cycle];
}

export function SpeedCycleButton({
  speed,
  onCycle,
  className = "",
}: {
  speed: PlaybackSpeed;
  onCycle: (next: PlaybackSpeed) => void;
  className?: string;
}) {
  const isSlow = speed !== 1;
  const label = speedLabel(speed);

  return (
    <button
      type="button"
      data-testid="slow-speed-btn"
      data-speed={String(speed)}
      onClick={() => {
        const updated = nextSpeed(speed);
        saveSpeed(updated);
        onCycle(updated);
      }}
      aria-label={`Speech speed ${label}. Tap to cycle between 100%, 75%, and 50%.`}
      className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3.5 text-xs font-bold transition active:scale-95 ${
        isSlow
          ? "border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900"
          : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800 dark:text-stone-200"
      } ${className}`}
    >
      <span aria-hidden="true">{speed === 0.5 ? "🐌" : "🐢"}</span>
      <span>{speed === 1 ? "Speed: 100%" : `Slow · ${label}`}</span>
    </button>
  );
}
