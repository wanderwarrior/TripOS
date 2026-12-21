import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { JsonLd } from "@/components/seo/json-ld";
import { TrackedLink } from "@/components/tracked-link";
import { breadcrumbSchema } from "@/lib/structured-data";
import { TOOLS } from "@/lib/tools";

/** Shared frame for the free tools: title, the tool, a short guide, one CTA. */
export function ToolPage({ slug, children, guide }: { slug: string; children: React.ReactNode; guide: React.ReactNode }) {
  const tool = TOOLS.find((t) => t.slug === slug)!;
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbSchema([{ name: "Home", path: "/" }, { name: "Free tools", path: "/tools" }, { name: tool.title, path: `/tools/${slug}` }])} />
      <section className="mx-auto max-w-6xl px-5 pb-6 pt-12 md:px-10">
        <p className="tc-eyebrow gold"><Link href="/tools">Free tools</Link></p>
        <h1 className="mt-3 font-display text-4xl text-ink md:text-5xl">{tool.title}</h1>
        <p className="mt-3 max-w-2xl text-ink/75">{tool.description}</p>
      </section>
      <section className="mx-auto max-w-6xl px-5 md:px-10">{children}</section>
      <section className="mx-auto max-w-3xl space-y-4 px-5 py-14 text-[15px] leading-relaxed text-ink/85 md:px-10 [&_h2]:mt-6 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:text-ink">{guide}</section>
      <section className="mx-auto max-w-3xl px-5 pb-20 text-center md:px-10">
        <div className="rounded-2xl border border-[var(--gold-line)] bg-paper p-6">
          <p className="font-display text-2xl text-ink">Do this inside every proposal</p>
          <p className="mt-2 text-sm text-muted">{tool.cta}</p>
          <TrackedLink href="/signup" event={{ cta: "tool", tool: slug }} className="mt-4 inline-flex items-center gap-2 rounded-full bg-inkwash px-6 py-3 text-sm font-semibold text-[var(--on-dark)]">
            Build your first itinerary free <ArrowRight className="h-4 w-4" />
          </TrackedLink>
        </div>
        <p className="mt-6 text-sm text-muted">
          More free tools:{" "}
          {TOOLS.filter((t) => t.slug !== slug).map((t, i) => (
            <span key={t.slug}>{i > 0 && " · "}<Link href={`/tools/${t.slug}`} className="underline underline-offset-4">{t.title}</Link></span>
          ))}
        </p>
      </section>
    </MarketingShell>
  );
}
