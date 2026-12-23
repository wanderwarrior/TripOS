import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { JsonLd } from "@/components/seo/json-ld";
import { TrackedLink } from "@/components/tracked-link";
import { breadcrumbSchema } from "@/lib/structured-data";
import { USE_CASES, findUseCase } from "@/lib/use-cases";
import { PLANS, formatPlanPrice, perDayPrice } from "@/lib/plans";

export const dynamicParams = false;
export function generateStaticParams() {
  return USE_CASES.map((u) => ({ slug: u.slug }));
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const u = findUseCase((await props.params).slug);
  if (!u) return {};
  return pageMeta({ title: u.title, description: u.description, path: `/for/${u.slug}` });
}

export default async function UseCasePage(props: { params: Promise<{ slug: string }> }) {
  const u = findUseCase((await props.params).slug);
  if (!u) notFound();
  const others = USE_CASES.filter((x) => x.slug !== u.slug);
  const starter = PLANS.STARTER.priceMonthly;
  return (
    <MarketingShell>
      <JsonLd data={breadcrumbSchema([{ name: "Home", path: "/" }, { name: u.who, path: `/for/${u.slug}` }])} />
      <section className="mx-auto max-w-4xl px-5 pb-10 pt-14 md:px-10 md:pt-20">
        <p className="tc-eyebrow gold">For {u.who.toLowerCase()}</p>
        <h1 className="mt-4 text-balance font-display text-4xl leading-tight text-ink md:text-5xl">{u.headline}</h1>
        <p className="mt-5 max-w-2xl text-base text-ink/75 md:text-lg">{u.problem}</p>
      </section>

      <section className="mx-auto max-w-4xl px-5 md:px-10">
        <h2 className="font-display text-2xl text-ink">How it works</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-2">
          {u.steps.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-line bg-paper p-6">
              <span className="font-mono text-xs text-faint">0{i + 1}</span>
              <h3 className="mt-1 font-medium text-ink">{s.title}</h3>
              <p className="mt-1.5 text-sm text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto grid max-w-4xl gap-6 px-5 py-14 md:grid-cols-2 md:px-10">
        <div>
          <h2 className="font-display text-2xl text-ink">What you&rsquo;ll use</h2>
          <ul className="mt-4 space-y-2.5">
            {u.features.map((f) => (
              <li key={f} className="flex items-start gap-2 text-sm text-ink/85">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" />
                {f}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-line bg-paper-2/60 p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{u.example.label}</p>
          <ul className="mt-3 space-y-1.5 font-mono text-sm text-ink/80">
            {u.example.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-5 pb-16 text-center md:px-10">
        <p className="text-sm text-muted">
          Starter {formatPlanPrice(starter)}/month per agency (about {formatPlanPrice(perDayPrice(starter))} a day). First
          itinerary free, then 7 days free with ₹0 today.
        </p>
        <TrackedLink
          href="/signup"
          event={{ cta: "use_case", page: u.slug }}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-inkwash px-7 py-3.5 text-sm font-semibold text-[var(--on-dark)] hover:bg-inkwash/90"
        >
          Build your first itinerary free <ArrowRight className="h-4 w-4" />
        </TrackedLink>
        <p className="mt-10 text-sm text-muted">
          Also for:{" "}
          {others.map((o, i) => (
            <span key={o.slug}>
              {i > 0 && " · "}
              <Link href={`/for/${o.slug}`} className="underline underline-offset-4 hover:text-ink">
                {o.who}
              </Link>
            </span>
          ))}
          {" · "}
          <Link href="/pricing" className="underline underline-offset-4 hover:text-ink">
            Pricing
          </Link>
        </p>
      </section>
    </MarketingShell>
  );
}
