import Link from "next/link";
import { SoundGuide } from "../components/SoundGuide";
import { ToneLegend } from "../components/ToneLegend";

export const metadata = { title: "How it works — JyutPlay" };

export default function AboutPage() {
  return (
    <main>
      <Link
        href="/"
        className="inline-flex min-h-[36px] items-center text-sm font-semibold text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
      >
        ← All scenes
      </Link>

      <h1 className="mb-4 mt-2 text-2xl font-black tracking-tight">How JyutPlay Works</h1>

      <div className="space-y-5 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
        <section className="rounded-2xl border-2 border-stone-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-1.5 font-extrabold text-stone-900 dark:text-stone-100">
            Real conversational Cantonese, taught from English
          </h2>
          <p>
            Every scene is built around everyday Hong Kong moments—greeting family, ordering
            dim sum and milk tea, riding the MTR, shopping at the wet market, and chatting
            with friends. You learn natural spoken expressions (like{" "}
            <span className="font-han">唔該借借</span>,{" "}
            <span className="font-han">細佬</span>, and{" "}
            <span className="font-han">好犀利呀</span>), complete with spoken tones and
            friendly sentence-final particles.
          </p>
        </section>

        <section className="rounded-2xl border-2 border-stone-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-1.5 font-extrabold text-stone-900 dark:text-stone-100">
            Playful, bite-sized practice that sticks
          </h2>
          <p>
            Each round scaffolds you smoothly from listening to real usage: meet new phrases
            with cultural tips and literal translations, match pairs, assemble natural phrases
            from tiles, reply to Hong Kong locals in mini-dialogues, sharpen your ear in Tone
            Detective, and practise speaking out loud. Sharing a device? Add separate learner
            profiles in the header so everyone keeps their own XP, streaks, and Passport Stamps.
          </p>
        </section>

        <section className="rounded-2xl border-2 border-stone-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-1.5 font-extrabold text-stone-900 dark:text-stone-100">
            Why 6 colours and pitch arrows?
          </h2>
          <p>
            Cantonese is tonal: changing the pitch melody of a syllable changes its meaning.
            Every Jyutping syllable is colour-coded 1–6 and paired with a small pitch-contour
            arrow so kids and adults naturally absorb the melody as they play. When typing or
            speaking, getting the right sounds with a slipped tone earns partial credit and
            shows you exactly which syllable drifted.
          </p>
        </section>

        <section className="rounded-2xl border-2 border-stone-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-1.5 font-extrabold text-stone-900 dark:text-stone-100">
            Native-style audio &amp; speaking practice
          </h2>
          <p>
            Every phrase, dialogue, and tone example uses pre-rendered neural Hong Kong
            Cantonese voices (with a pitch-preserving 75% slower button so tones stay true
            when slowed down). Speaking exercises use your browser&apos;s Cantonese speech
            recogniser (Safari on iOS, Chrome/Edge on desktop &amp; Android) and check
            pronunciation syllable by syllable—with a guilt-free skip button whenever
            you&apos;re somewhere quiet.
          </p>
        </section>

        <section className="rounded-2xl border-2 border-stone-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-1.5 font-extrabold text-stone-900 dark:text-stone-100">
            Spaced repetition &amp; unified account sync
          </h2>
          <p>
            Behind the games, a 5-box Leitner scheduler brings phrases back right before you
            forget them (0, 1, 3, 7, and 16 days). Everything—your phrases, XP, daily streak,
            and Passport Stamps—is privately tied to your signed-in account and syncs
            automatically across desktop and iOS Safari. Check{" "}
            <Link href="/sync" className="font-semibold text-rose-600 underline dark:text-rose-400">
              Account &amp; Sync
            </Link>{" "}
            anytime.
          </p>
        </section>
      </div>

      <div className="mt-6 space-y-4">
        <SoundGuide />
        <ToneLegend />
      </div>
    </main>
  );
}
