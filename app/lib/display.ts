/**
 * Playback speed preference: cycles 100% -> 75% -> 50% -> 100%.
 *
 * Pre-rendered clips are already slightly below conversational pace, and playback
 * preserves pitch so tones remain clear at 75% and 50% slow speeds.
 */
export const SPEEDS = [1, 0.75, 0.5] as const;
export type PlaybackSpeed = (typeof SPEEDS)[number];

const SPEED_KEY = "jyut-dictation:speed";
export const SPEED_EVENT = "jyut-dictation:speed-changed";

export function loadSpeed(): PlaybackSpeed {
  if (typeof window === "undefined") return 1;
  try {
    const raw = window.localStorage.getItem(SPEED_KEY);
    if (raw === "0.75") return 0.75;
    if (raw === "0.5") return 0.5;
    return 1;
  } catch {
    return 1;
  }
}

export function saveSpeed(speed: PlaybackSpeed): void {
  try {
    window.localStorage.setItem(SPEED_KEY, String(speed));
  } catch {
    // Preference only; playback still works at the default speed.
  }
  window.dispatchEvent(new Event(SPEED_EVENT));
}

export function nextSpeed(current: PlaybackSpeed): PlaybackSpeed {
  const idx = SPEEDS.indexOf(current);
  return SPEEDS[(idx + 1) % SPEEDS.length];
}

export function speedLabel(speed: PlaybackSpeed): string {
  if (speed === 0.5) return "50%";
  if (speed === 0.75) return "75%";
  return "100%";
}

/**
 * Repetition intensity preference for learners wanting extra practice loops
 * to build mastery and clear chronological level gates.
 */
export const REPETITION_LEVELS = [1, 2, 3] as const;
export type RepetitionLevel = (typeof REPETITION_LEVELS)[number];

const REP_KEY = "jyutplay:repetition-level";
export const REP_EVENT = "jyutplay:repetition-changed";

export function loadRepetitionLevel(): RepetitionLevel {
  if (typeof window === "undefined") return 1;
  try {
    const raw = window.localStorage.getItem(REP_KEY);
    if (raw === "2") return 2;
    if (raw === "3") return 3;
    return 1;
  } catch {
    return 1;
  }
}

export function saveRepetitionLevel(level: RepetitionLevel): void {
  try {
    window.localStorage.setItem(REP_KEY, String(level));
  } catch {
    // Preference only
  }
  window.dispatchEvent(new Event(REP_EVENT));
}
