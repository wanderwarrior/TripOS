import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import Link from "next/link";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { LessonList } from "@/components/academy/lesson-list";
import { ACADEMY } from "@/lib/academy";

export const metadata: Metadata = pageMeta({
  title: "tripOS Academy",
  description: "Learn tripOS step by step: set up your agency, send your first proposal, resell supplier packages, price with confidence and get paid.",
  path: "/academy",
});

export default function AcademyPage() {
  return (
    <MarketingShell>
      <section className="mx-auto max-w-3xl px-5 pb-20 pt-14 md:px-10">
        <p className="tc-eyebrow gold">Academy</p>
        <h1 className="mt-3 font-display text-4xl text-ink md:text-5xl">Learn tripOS, in the order you&rsquo;ll need it</h1>
        <p className="mt-3 text-ink/75">
          Six short modules built from our{" "}
          <Link href="/help" className="underline">help centre</Link> guides. Start at the top; tick lessons off as you go.
        </p>
        <LessonList modules={ACADEMY} />
      </section>
    </MarketingShell>
  );
}
