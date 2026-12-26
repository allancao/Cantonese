/**
 * Playback speed preference.
 *
 * The clips are already rendered slightly below conversational pace, so 0.75x lands
 * near two-thirds of native speed — slow enough to separate the syllables of a
 * phrase while preserving pitch contours.
 */
export const SPEEDS = [1, 0.75] as const;
export type PlaybackSpeed = (typeof SPEEDS)[number];

const SPEED_KEY = "jyut-dictation:speed";
export const SPEED_EVENT = "jyut-dictation:speed-changed";

export function loadSpeed(): PlaybackSpeed {
  if (typeof window === "undefined") return 1;
  try {
    return window.localStorage.getItem(SPEED_KEY) === "0.75" ? 0.75 : 1;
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
