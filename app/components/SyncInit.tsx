"use client";

import { useEffect } from "react";
import { getDeviceId } from "../lib/deviceId";
import { PROFILE_EVENT } from "../lib/profiles";
import { pullProgress } from "../lib/sync";

export const PROGRESS_EVENT = "jyut-dictation:progress-updated";

/**
 * Claims a device id on first visit and merges anything the server already holds for
 * the active learner profile. Runs silently in the background and never blocks UI.
 */
export function SyncInit() {
  useEffect(() => {
    let cancelled = false;

    const runPull = () => {
      getDeviceId();
      void pullProgress().then((result) => {
        if (!cancelled && result.ok && result.merged > 0) {
          window.dispatchEvent(new Event(PROGRESS_EVENT));
        }
      });
    };

    runPull();
    window.addEventListener(PROFILE_EVENT, runPull);
    return () => {
      cancelled = true;
      window.removeEventListener(PROFILE_EVENT, runPull);
    };
  }, []);

  return null;
}
