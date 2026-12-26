import { Suspense } from "react";
import { notFound } from "next/navigation";
import { DictationSession } from "./DictationSession";
import { LEVELS, levelMeta } from "../../../lib/vocab";

export function generateStaticParams() {
  return LEVELS.map((meta) => ({ level: String(meta.level) }));
}

export default async function SessionPage({ params }: { params: Promise<{ level: string }> }) {
  const { level } = await params;
  const meta = levelMeta(Number(level));
  if (!meta) notFound();
  return (
    <main>
      <Suspense
        fallback={<p className="py-12 text-center text-sm text-stone-500">Loading your round…</p>}
      >
        <DictationSession level={meta.level} />
      </Suspense>
    </main>
  );
}
