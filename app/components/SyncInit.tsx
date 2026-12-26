"use client";

import { useEffect } from "react";
import { setCachedUser } from "../lib/auth";
import { createClient } from "../lib/supabase/client";
import { pullProgress } from "../lib/sync";

export const PROGRESS_EVENT = "jyut-dictation:progress-updated";

/**
 * Keeps the browser aligned with the signed-in Supabase Auth user:
 * pulls and merges cloud progress on initial load and whenever auth state changes.
 */
export function SyncInit() {
  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    async function syncForSignedInUser() {
      const result = await pullProgress();
      if (!cancelled && result.ok) {
        window.dispatchEvent(new Event(PROGRESS_EVENT));
      }
    }

    void syncForSignedInUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setCachedUser(null);
        window.dispatchEvent(new Event(PROGRESS_EVENT));
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        void syncForSignedInUser();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  return null;
}
