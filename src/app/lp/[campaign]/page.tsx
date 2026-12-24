import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import { notFound } from "next/navigation";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { SupplierPicture, OptionsPicture } from "@/components/marketing/home/flagship-features";
import { EnquiryPicture } from "@/components/marketing/enquiry-picture";
import { HeroTripGenerator } from "@/components/marketing/hero-trip-generator";
import { QuoteNight } from "@/components/marketing/home/quote-night";
import { TrackedLink } from "@/components/tracked-link";
import { CAMPAIGN_PAGES, campaignPage } from "@/lib/campaign-pages";
import { PLANS, TRIAL_MANDATE_DAYS, formatPlanPrice, perDayPrice } from "@/lib/plans";

// Ad landing pages. Static, not indexed (they repeat the main site).
export const dynamicParams = false;
export function generateStaticParams() {
  return CAMPAIGN_PAGES.map((p) => ({ campaign: p.slug }));
}

export async function generateMetadata(props: { params: Promise<{ campaign: string }> }): Promise<Metadata> {
  const page = campaignPage((await props.params).campaign);
  if (!page) return {};
  // Ad landing pages: shared in ads, never indexed.
  return pageMeta({ title: page.title, description: page.sub, path: `/lp/${page.slug}`, robots: { index: false, follow: true } });
}

export default async function CampaignLanding(props: { params: Promise<{ campaign: string }> }) {
  const page = campaignPage((await props.params).campaign);
  if (!page) notFound();
  const starter = PLANS.STARTER.priceMonthly;
  const cta = (where: string) => ({ cta: `lp_${where}`, campaign: page.slug });
  // Sign-up from a feature's page opens that feature (e.g. importing a quote).
  const signupHref = page.signupNext ? `/signup?next=${encodeURIComponent(page.signupNext)}` : "/signup";

  return (
    <MarketingShell>
      <section className="mx-auto max-w-5xl px-5 pb-12 pt-14 text-center md:px-10 md:pt-20">
        <p className="tc-eyebrow gold">{page.eyebrow}</p>
        <h1 className="mx-auto mt-4 max-w-3xl text-balance font-display text-4xl leading-tight text-ink md:text-6xl">
          {page.headline}
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base text-ink/75 md:text-lg">{page.sub}</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <TrackedLink
            href={signupHref}
            event={cta("hero")}
            className="inline-flex items-center gap-2 rounded-full bg-inkwash px-6 py-3.5 text-sm font-semibold text-[var(--on-dark)] hover:bg-inkwash/90"
          >
            Try it free <ArrowRight className="h-4 w-4" />
          </TrackedLink>
          {page.demo && (
            <a href="#try" className="rounded-full border border-line px-6 py-3.5 text-sm font-medium text-ink hover:border-line-2">
              Try without signing up
            </a>
          )}
        </div>
        <p className="mt-4 text-xs text-muted">
          First itinerary free · then {TRIAL_MANDATE_DAYS} days free, ₹0 today · {formatPlanPrice(starter)}/month after, about{" "}
          {formatPlanPrice(perDayPrice(starter))} a day
        </p>
      </section>

      {page.story && <QuoteNight fixHref="#how" fixLabel="See how tripOS fixes it" />}

      {page.steps && (
        <section className="mx-auto max-w-5xl px-5 pb-14 md:px-10">
          <ol className="grid gap-3 md:grid-cols-5">
            {page.steps.map((s, i) => (
              <li key={s.title} className="rounded-2xl border border-line bg-paper p-5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink font-mono text-xs font-semibold text-canvas">{i + 1}</span>
                <h2 className="mt-3 font-display text-xl text-ink">{s.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section id="how" className="mx-auto max-w-4xl scroll-mt-24 px-5 md:px-10">
        <div className="rounded-3xl border border-line bg-paper-2/60 p-5 md:p-8">
          {page.picture === "supplier" ? <SupplierPicture /> : page.picture === "options" ? <OptionsPicture /> : <EnquiryPicture />}
          <p className="mt-4 text-center text-[11px] text-muted">Sample data for illustration. Names and prices are fictional.</p>
        </div>
      </section>

      <section className="mx-auto grid max-w-5xl gap-4 px-5 py-14 md:grid-cols-3 md:px-10">
        {page.points.map((p) => (
          <div key={p.title} className="rounded-2xl border border-line bg-paper p-6">
            <Check className="h-5 w-5 text-ok" />
            <h2 className="mt-3 font-medium text-ink">{p.title}</h2>
            <p className="mt-1.5 text-sm text-muted">{p.body}</p>
          </div>
        ))}
      </section>

      {page.demo && (
        <section id="try" className="scroll-mt-24 bg-[#080f17] px-5 py-14 text-center text-white md:px-10">
          <h2 className="font-display text-3xl md:text-4xl">Paste an enquiry. Get a day-by-day plan.</h2>
          <p className="mt-2 text-sm text-white/60">No sign-up needed for this preview.</p>
          <div className="mx-auto max-w-3xl">
            <HeroTripGenerator />
          </div>
        </section>
      )}

      <section className="mx-auto max-w-3xl px-5 py-14 md:px-10">
        <div className="rounded-2xl border border-[var(--gold-line)] bg-paper p-6 text-center">
          <p className="font-display text-2xl text-ink">
            {formatPlanPrice(starter)} a month per agency, about {formatPlanPrice(perDayPrice(starter))} a day
          </p>
          <p className="mt-2 text-sm text-muted">
            Starter: up to 3 people, {PLANS.STARTER.supplierImportsPerMonth} supplier imports and{" "}
            {PLANS.STARTER.aiItinerariesPerMonth} AI itineraries a month. Pro {formatPlanPrice(PLANS.PRO.priceMonthly)} for up to 15
            people.
          </p>
          <ul className="mx-auto mt-4 flex max-w-xl flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-ink/80">
            <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-ok" /> ₹0 today</li>
            <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-ok" /> Reminder before any charge</li>
            <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-ok" /> Cancel online any time</li>
          </ul>
        </div>

        <h2 className="mt-14 text-center font-display text-3xl text-ink">Questions</h2>
        <div className="mt-6 space-y-3">
          {page.faqs.map((f) => (
            <details key={f.q} className="rounded-xl border border-line bg-paper p-5">
              <summary className="cursor-pointer font-medium text-ink">{f.q}</summary>
              <p className="mt-2 text-sm text-ink/75">{f.a}</p>
            </details>
          ))}
        </div>

        <div className="mt-12 text-center">
          <TrackedLink
            href={signupHref}
            event={cta("bottom")}
            className="inline-flex items-center gap-2 rounded-full bg-inkwash px-7 py-3.5 text-sm font-semibold text-[var(--on-dark)] hover:bg-inkwash/90"
          >
            Start free <ArrowRight className="h-4 w-4" />
          </TrackedLink>
        </div>
      </section>
    </MarketingShell>
  );
}
