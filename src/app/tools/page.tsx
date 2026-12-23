import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import Link from "next/link";
import { Calculator, FileText, Percent } from "lucide-react";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = pageMeta({
  title: "Free tools for travel agents",
  description: "Free package cost calculator, markup vs margin calculator and travel quotation template for travel agents. Browser-only, no sign-up.",
  path: "/tools",
});

const ICON = { "package-cost-calculator": Calculator, "markup-margin-calculator": Percent, "quotation-template": FileText } as const;

export default function ToolsPage() {
  return (
    <MarketingShell>
      <section className="mx-auto max-w-5xl px-5 pb-20 pt-14 md:px-10">
        <p className="tc-eyebrow gold">Free tools</p>
        <h1 className="mt-3 font-display text-4xl text-ink md:text-5xl">Free tools for travel agents</h1>
        <p className="mt-3 max-w-2xl text-ink/75">No sign-up. They run in your browser and nothing you type is stored.</p>
        <ul className="mt-10 grid gap-4 md:grid-cols-3">
          {TOOLS.map((t) => {
            const Icon = ICON[t.slug];
            return (
              <li key={t.slug}>
                <Link href={`/tools/${t.slug}`} className="block h-full rounded-2xl border border-line bg-paper p-6 transition hover:border-[var(--gold-line)]">
                  <Icon className="h-5 w-5 text-gold-deep" />
                  <h2 className="mt-3 font-medium text-ink">{t.title}</h2>
                  <p className="mt-1.5 text-sm text-muted">{t.description}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </MarketingShell>
  );
}
