import { speakCantonese } from "./speech";
import { TONE_INFO } from "./tone";
import type { Tone, VocabWord } from "./types";

export type PlaybackSource = "file" | "speech";

export interface PlayOptions {
  /**
   * Called when neither the pre-rendered clip nor a device Cantonese voice is
   * available, so the UI can degrade gracefully instead of staying silent.
   */
  onUnrecoverable?: () => void;
  /** Playback rate, 1 being the clip as rendered. */
  rate?: number;
}

const AUDIO_VERSION = "3";
const EXTENSIONS = ["mp3", "wav"] as const;
let preferred: (typeof EXTENSIONS)[number] = "mp3";
let currentAudio: HTMLAudioElement | null = null;

/** Immediately stop any active playback (e.g. before opening the microphone). */
export function stopAudio(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel errors
    }
  }
}

function playUrl(url: string, rate: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    const audio = new Audio(url);
    currentAudio = audio;
    const stretchable = audio as HTMLAudioElement & { webkitPreservesPitch?: boolean };
    stretchable.preservesPitch = true;
    stretchable.webkitPreservesPitch = true;
    audio.playbackRate = rate;
    let settled = false;
    const settle = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    audio.addEventListener("error", () => settle(false), { once: true });
    audio.addEventListener("playing", () => settle(true), { once: true });
    audio.play().then(
      () => settle(true),
      () => settle(false)
    );
  });
}

export async function playAudioById(
  clipId: string,
  fallbackText: string,
  options: PlayOptions = {}
): Promise<PlaybackSource | null> {
  const rate = options.rate ?? 1;
  const order = [preferred, ...EXTENSIONS.filter((e) => e !== preferred)];
  for (const extension of order) {
    if (await playUrl(`/audio/${clipId}.${extension}?v=${AUDIO_VERSION}`, rate)) {
      preferred = extension;
      return "file";
    }
  }
  if (await speakCantonese(fallbackText, rate)) return "speech";
  options.onUnrecoverable?.();
  return null;
}

/** Pre-rendered clip, then device speech synthesis, then give up gracefully. */
export async function playWord(
  word: VocabWord,
  options: PlayOptions = {}
): Promise<PlaybackSource | null> {
  return playAudioById(word.id, word.traditional, options);
}

/** Play one of the six Cantonese tone examples (詩 史 試 時 市 事). */
export async function playToneExample(tone: Tone): Promise<PlaybackSource | null> {
  const info = TONE_INFO[tone];
  return playAudioById(`tone-${tone}`, info.example.traditional);
}
