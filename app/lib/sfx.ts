/**
 * Lightweight synthesized sound effects via Web Audio API.
 * No external MP3s required, instant playback, and safely silent when muted or unsupported.
 */

const SFX_KEY = "jyutplay:sfx-enabled";
export const SFX_EVENT = "jyutplay:sfx-changed";

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export function loadSfxEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SFX_KEY) !== "false";
  } catch {
    return true;
  }
}

export function saveSfxEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SFX_KEY, enabled ? "true" : "false");
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new Event(SFX_EVENT));
}

function playNotes(
  notes: { freq: number; start: number; duration: number; type?: OscillatorType; gain?: number }[]
) {
  if (!loadSfxEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  for (const note of notes) {
    try {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = note.type ?? "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      const peak = note.gain ?? 0.08;
      gainNode.gain.setValueAtTime(0.0001, now + note.start);
      gainNode.gain.exponentialRampToValueAtTime(peak, now + note.start + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }
}

export function playPopSfx(): void {
  playNotes([{ freq: 520, start: 0, duration: 0.06, type: "triangle", gain: 0.05 }]);
}

export function playCorrectSfx(): void {
  playNotes([
    { freq: 523.25, start: 0, duration: 0.12, type: "triangle", gain: 0.09 },
    { freq: 659.25, start: 0.08, duration: 0.16, type: "triangle", gain: 0.09 },
  ]);
}

export function playPartialSfx(): void {
  playNotes([
    { freq: 440, start: 0, duration: 0.12, type: "sine", gain: 0.07 },
    { freq: 493.88, start: 0.09, duration: 0.14, type: "sine", gain: 0.07 },
  ]);
}

export function playMissSfx(): void {
  playNotes([
    { freq: 310, start: 0, duration: 0.12, type: "sine", gain: 0.06 },
    { freq: 260, start: 0.1, duration: 0.16, type: "sine", gain: 0.06 },
  ]);
}

export function playFanfareSfx(): void {
  playNotes([
    { freq: 523.25, start: 0, duration: 0.12, type: "triangle", gain: 0.09 },
    { freq: 659.25, start: 0.1, duration: 0.12, type: "triangle", gain: 0.09 },
    { freq: 783.99, start: 0.2, duration: 0.14, type: "triangle", gain: 0.09 },
    { freq: 1046.5, start: 0.32, duration: 0.28, type: "triangle", gain: 0.1 },
  ]);
}
