/**
 * Speech recognition for answering out loud.
 *
 * Handles cross-browser quirks cleanly:
 * - Tries Google's `yue-Hant-HK` then Apple's `zh-HK`, isolating each attempt so a
 *   delayed `onend` from the first attempt can never cancel the retry.
 * - Auto-finalizes after 1.5s of silence once speech is detected so sessions never
 *   hang waiting for `isFinal` on Safari/Chrome.
 * - Calling `stop()` grades whatever interim speech was heard instead of discarding it.
 * - Returns all `maxAlternatives` transcripts so Cantonese homophones grade accurately.
 */

export type RecognitionError =
  | "unsupported"
  | "not-allowed"
  | "service-blocked"
  | "no-speech"
  | "audio-capture"
  | "network"
  | "language"
  | "unknown";

export interface RecognitionHandle {
  /** Finalize and grade any speech heard so far. */
  stop(): void;
  /** Cancel silently without grading (unmount / navigation). */
  abort(): void;
}

export interface ListenCallbacks {
  onInterim?(transcript: string): void;
  onResult(transcript: string, alternatives?: string[]): void;
  /** `raw` is the browser's own error string, surfaced for diagnosis. */
  onError(error: RecognitionError, raw?: string): void;
  onEnd?(): void;
}

interface AlternativeLike {
  transcript: string;
}
interface ResultLike {
  length?: number;
  [index: number]: AlternativeLike | undefined;
  isFinal: boolean;
}
interface ResultEventLike {
  results: { length: number; [index: number]: ResultLike };
}
interface ErrorEventLike {
  error: string;
}
export interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: ResultEventLike) => void) | null;
  onerror: ((event: ErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}
type RecognitionConstructor = new () => RecognitionLike;

function getRecognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

export function isRecognitionSupported(): boolean {
  return getRecognitionConstructor() !== null;
}

const LANGUAGES = ["yue-Hant-HK", "zh-HK"];

let liveRecognition: RecognitionLike | null = null;

/** Maximum wait before timing out when no speech arrives. */
export const NO_RESPONSE_MS = 8_000;
/** Once speech is heard, finalize automatically after this much silence. */
export const SILENCE_FINALIZE_MS = 1_500;
/** Safety timeout after user taps stop() so the UI can never hang. */
const STOP_GRACE_MS = 1_200;

function mapError(code: string): RecognitionError {
  switch (code) {
    case "not-allowed":
      return "not-allowed";
    case "service-not-allowed":
      return "service-blocked";
    case "no-speech":
      return "no-speech";
    case "audio-capture":
      return "audio-capture";
    case "network":
      return "network";
    case "language-not-supported":
      return "language";
    default:
      return "unknown";
  }
}

function extractAlternatives(event: ResultEventLike): {
  isFinal: boolean;
  primary: string;
  alternatives: string[];
} {
  let isFinal = false;
  let primary = "";
  const altSet = new Set<string>();

  const results = event?.results;
  if (!results || typeof results.length !== "number") {
    return { isFinal: false, primary: "", alternatives: [] };
  }

  for (let i = 0; i < results.length; i += 1) {
    const result = results[i];
    if (!result) continue;
    if (result.isFinal) isFinal = true;
    const first = result[0]?.transcript ?? "";
    primary += first;

    const altCount = typeof result.length === "number" ? result.length : 1;
    for (let j = 0; j < altCount; j += 1) {
      const text = result[j]?.transcript?.trim();
      if (text) altSet.add(text);
    }
  }

  const trimmedPrimary = primary.trim();
  if (trimmedPrimary) altSet.add(trimmedPrimary);

  return {
    isFinal,
    primary: trimmedPrimary,
    alternatives: Array.from(altSet),
  };
}

export function startListening(
  callbacks: ListenCallbacks,
  options?: { silenceMs?: number; timeoutMs?: number; retryDelayMs?: number }
): RecognitionHandle | null {
  const Recognition = getRecognitionConstructor();
  if (!Recognition) {
    callbacks.onError("unsupported", "no-constructor");
    return null;
  }

  try {
    liveRecognition?.abort();
  } catch {
    // Ignore InvalidStateError from a stale Safari/WebKit recognition handle
  }
  liveRecognition = null;

  const silenceMs = options?.silenceMs ?? SILENCE_FINALIZE_MS;
  const timeoutMs = options?.timeoutMs ?? NO_RESPONSE_MS;
  const retryDelayMs = options?.retryDelayMs ?? 120;

  let active: RecognitionLike | null = null;
  let languageIndex = 0;
  let settled = false;
  let cancelled = false;
  let started = false;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let stopTimer: ReturnType<typeof setTimeout> | undefined;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  let lastInterim = "";
  let lastAlternatives: string[] = [];

  function clearTimers() {
    if (watchdog !== undefined) clearTimeout(watchdog);
    if (silenceTimer !== undefined) clearTimeout(silenceTimer);
    if (stopTimer !== undefined) clearTimeout(stopTimer);
    if (retryTimer !== undefined) clearTimeout(retryTimer);
    watchdog = undefined;
    silenceTimer = undefined;
    stopTimer = undefined;
    retryTimer = undefined;
  }

  function teardown() {
    clearTimers();
    const toClose = active;
    active = null;
    if (liveRecognition === toClose) liveRecognition = null;
    try {
      toClose?.abort();
    } catch {
      // Ignore teardown errors
    }
  }

  function settleResult(text: string, alternatives: string[]) {
    if (settled || cancelled) return;
    settled = true;
    teardown();
    const cleaned = text.trim();
    if (cleaned) {
      callbacks.onResult(cleaned, alternatives.length > 0 ? alternatives : [cleaned]);
    } else {
      callbacks.onError("no-speech", "empty-result");
    }
    callbacks.onEnd?.();
  }

  function settleError(error: RecognitionError, raw: string) {
    if (settled || cancelled) return;
    settled = true;
    teardown();
    callbacks.onError(error, raw);
    callbacks.onEnd?.();
  }

  function run() {
    if (settled || cancelled) return;

    let recognition: RecognitionLike;
    try {
      recognition = new Recognition!();
    } catch (error) {
      settleError("unknown", `ctor-threw: ${(error as Error).name}`);
      return;
    }

    active = recognition;
    liveRecognition = recognition;
    started = false;

    clearTimers();
    watchdog = setTimeout(() => {
      if (active !== recognition || settled || cancelled) return;
      if (lastInterim) {
        settleResult(lastInterim, lastAlternatives);
      } else {
        settleError(
          started ? "no-speech" : "unknown",
          started ? "no-result-before-timeout" : "never-started"
        );
      }
    }, timeoutMs);

    recognition.onstart = () => {
      if (active !== recognition) return;
      started = true;
    };

    try {
      recognition.lang = LANGUAGES[languageIndex];
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;
    } catch {
      // Some mobile browsers ignore or disallow setting optional recognition fields
    }

    recognition.onresult = (event) => {
      if (active !== recognition || settled || cancelled) return;
      try {
        const { isFinal, primary, alternatives } = extractAlternatives(event);

        if (primary) {
          lastInterim = primary;
          lastAlternatives = alternatives;
          callbacks.onInterim?.(lastInterim);
        }

        if (isFinal) {
          settleResult(
            primary || lastInterim,
            alternatives.length > 0 ? alternatives : lastAlternatives
          );
          return;
        }

        // Reset silence auto-finalize timer whenever new speech arrives
        if (lastInterim) {
          if (silenceTimer !== undefined) clearTimeout(silenceTimer);
          silenceTimer = setTimeout(() => {
            if (active !== recognition || settled || cancelled) return;
            settleResult(lastInterim, lastAlternatives);
          }, silenceMs);
        }
      } catch (error) {
        settleError("unknown", `onresult-threw: ${(error as Error).name}`);
      }
    };

    recognition.onerror = (event) => {
      if (active !== recognition || settled || cancelled) return;
      const code = event?.error ?? "unknown";

      const retryable =
        code === "language-not-supported" || code === "service-not-allowed";
      if (retryable && languageIndex + 1 < LANGUAGES.length) {
        languageIndex += 1;
        // Detach this attempt BEFORE aborting so its delayed onend is ignored!
        active = null;
        if (liveRecognition === recognition) liveRecognition = null;
        try {
          recognition.abort();
        } catch {
          // Ignore abort errors
        }
        // Brief pause lets iOS Safari release AVAudioSession before starting zh-HK
        if (retryDelayMs <= 0) {
          run();
        } else {
          retryTimer = setTimeout(() => {
            if (!settled && !cancelled) run();
          }, retryDelayMs);
        }
        return;
      }

      if (code === "aborted") return;
      if (lastInterim) {
        settleResult(lastInterim, lastAlternatives);
        return;
      }
      settleError(mapError(code), code);
    };

    recognition.onend = () => {
      // Ignore onend from superseded/aborted attempts!
      if (active !== recognition) return;
      if (!settled && !cancelled) {
        if (lastInterim) {
          settleResult(lastInterim, lastAlternatives);
        } else {
          settleError("no-speech", "ended-without-result");
        }
      }
    };

    try {
      recognition.start();
    } catch (error) {
      if (active !== recognition) return;
      settleError("unknown", `start-threw: ${(error as Error).name}`);
    }
  }

  run();

  return {
    stop: () => {
      if (settled || cancelled) return;
      // If we already captured speech, grade it immediately without waiting!
      if (lastInterim) {
        settleResult(lastInterim, lastAlternatives);
        return;
      }
      try {
        active?.stop();
      } catch {
        // Ignore stop errors
      }
      // Guarantee stop() never hangs if browser doesn't emit onend
      stopTimer = setTimeout(() => {
        if (!settled && !cancelled) {
          if (lastInterim) settleResult(lastInterim, lastAlternatives);
          else settleError("no-speech", "stopped-without-speech");
        }
      }, STOP_GRACE_MS);
    },
    abort: () => {
      cancelled = true;
      teardown();
    },
  };
}

const BASE_MESSAGE: Record<RecognitionError, string> = {
  unsupported: "This browser can't listen — try Safari or Chrome, or continue below.",
  "not-allowed": "Microphone access was blocked. Allow mic permission in your browser settings.",
  "service-blocked": "This browser blocked speech recognition.",
  "no-speech": "Didn't catch any Cantonese speech — tap the mic and speak clearly.",
  "audio-capture": "No microphone found on this device.",
  network: "Speech recognition couldn't reach the cloud service (some desktop browsers block it). Try Safari/Chrome or continue below.",
  language: "This browser has no Cantonese recogniser — try Safari or Chrome.",
  unknown: "Couldn't start listening — tap the mic to try again or continue below.",
};

function isNonSafariIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const agent = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(agent) && /CriOS|FxiOS|EdgiOS|OPiOS/.test(agent);
}

export function recognitionMessage(error: RecognitionError): string {
  const base = BASE_MESSAGE[error];
  const blocked =
    error === "service-blocked" || error === "not-allowed" || error === "unsupported";
  if (blocked && isNonSafariIos()) {
    return `${base} On iOS, only Safari supports speech recognition — open this page in Safari.`;
  }
  return base;
}
