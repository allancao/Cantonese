"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Footer() {
  const pathname = usePathname();
  // Hide footer during active learning sessions & placement evaluation to keep the viewport scroll-free.
  if (pathname?.includes("/session") || pathname?.startsWith("/placement")) return null;

  return (
    <footer className="mt-10 border-t border-stone-200/80 pt-5 text-xs leading-relaxed text-stone-500 dark:border-slate-800 dark:text-stone-400">
      <p>
        Built for English-speaking kids &amp; adults learning real Hong Kong Cantonese.
        Dictionary &amp; reading reference grounded in{" "}
        <a
          className="underline hover:text-stone-700 dark:hover:text-stone-200"
          href="https://cantonese.org"
          target="_blank"
          rel="noreferrer"
        >
          CC-Canto and CC-CEDICT
        </a>{" "}
        (Pleco Software Inc., CC BY-SA 3.0).
      </p>
      <nav className="mt-2 flex gap-4 font-medium">
        <Link className="inline-flex min-h-[44px] items-center underline hover:text-stone-700 dark:hover:text-stone-200" href="/">
          Scenes
        </Link>
        <Link className="inline-flex min-h-[44px] items-center underline hover:text-stone-700 dark:hover:text-stone-200" href="/about">
          How it works
        </Link>
        <Link className="inline-flex min-h-[44px] items-center underline hover:text-stone-700 dark:hover:text-stone-200" href="/sync">
          Sync
        </Link>
      </nav>
    </footer>
  );
}
