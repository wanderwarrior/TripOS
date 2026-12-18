import { standardStarterPrice } from "@/lib/plans";
import { getSessionUser } from "@/lib/session";
import Link from "next/link";
import { ArrowRight, Check, Sparkles, X } from "lucide-react";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbSchema } from "@/lib/structured-data";
import { PLANS, PRICING_ORDER, formatPlanPrice } from "@/lib/plans";
import {
  FOUNDING_DISCOUNT_PCT,
  FOUNDING_PRICES,
  standardMonthly,
} from "@/lib/founding";
import { getFoundingStatus } from "@/server/services/founding";
import { verifiedReviews } from "@/lib/reviews";

export const dynamic = "force-dynamic";

export const metadata = {
  alternates: { canonical: "/pricing" },
  title: "Pricing",
  description:
    `Simple per-agency pricing for tripOS — the operating system for Indian travel agencies. From ${standardStarterPrice}/month, billed per agency (not per seat). Start with a 14-day free trial, no card required.`,
};

const COMPARISON: { label: string; key: "starter" | "pro-only" }[] = [
  { label: "AI itineraries & proposals", key: "starter" },
  { label: "Quotes, bookings & GST invoices", key: "starter" },
  { label: "WhatsApp messaging", key: "starter" },
  { label: "Online payment collection", key: "starter" },
  { label: "Vendors, vouchers & operations", key: "starter" },
  { label: "Traveller profiles & passports", key: "starter" },
  { label: "Reports & analytics dashboard", key: "pro-only" },
  { label: "WhatsApp automations", key: "pro-only" },
  { label: "Priority support", key: "pro-only" },
];

const FAQ = [
  {
    q: "Do I need a credit card to start?",
    a: `No. Try all features for 14 days without a card.`,
  },
  {
    q: "What counts as a 'seat'?",
    a: "A seat is one active team member you invite into your agency workspace. Starter includes 3, Pro includes 15.",
  },
  {
    q: "When am I charged?",
    a: "Your free trial carries no automatic charge. Online checkout is coming soon.",
  },
  {
    q: "Do I need to talk to sales or book a demo?",
    a: "No. Sign up, follow the guided first proposal and the Help centre. Everything is self-serve.",
  },
  {
    q: "Which plan should I choose?",
    a: "Starter fits up to three people. Pro supports up to 15 and adds reporting and automation.",
  },
  {
    q: "What happens after my trial?",
    a: "Nothing is deleted and nothing is charged. You keep working with Starter features and up to 3 team members; Reports and WhatsApp automations pause until you choose Pro.",
  },
];

export default async function PricingPage() {
  const founding = await getFoundingStatus();
  const signedIn = !!(await getSessionUser());
  const isFounding = founding.isOpen;
  // First verified customer quote — real social proof at the decision point.
  const proof = verifiedReviews()[0];
  return (
    <MarketingShell>
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Pricing", path: "/pricing" },
        ])}
      />
      <section className="mx-auto max-w-6xl px-5 md:px-10 pt-16 md:pt-20 pb-10 text-center">
        <p className="tc-eyebrow gold">Pricing</p>
        <h1 className="mt-3 font-display text-4xl md:text-6xl text-ink leading-tight">
          One price per agency. No surprises.
        </h1>
        <p className="mt-4 max-w-xl mx-auto text-base text-ink/75">
          Try the full workflow for 14 days. No card required. Online checkout is coming soon.
        </p>
        {isFounding && (
          <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-[var(--gold-line)] bg-gold-soft px-4 py-1.5 text-xs font-semibold text-gold-deep">
            <Sparkles className="h-3.5 w-3.5" />
            Founding offer · {FOUNDING_DISCOUNT_PCT}% off for life ·{" "}
            <span className="font-mono tabular-nums">{founding.spotsLeft}</span>{" "}
            of {founding.cap} spots left
          </p>
        )}
      </section>

      {/* Plan cards */}
      <section className="mx-auto max-w-5xl px-5 md:px-10 grid gap-5 md:grid-cols-2">
        {PRICING_ORDER.map((tier) => {
          const def = PLANS[tier];
          const featured = tier === "PRO";
          return (
            <div
              key={tier}
              className={
                "rounded-lg border bg-paper p-8 shadow-soft flex flex-col " +
                (featured
                  ? "border-[var(--gold-line)] ring-1 ring-[rgba(200,169,106,0.22)]"
                  : "border-line")
              }
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-3xl text-ink">{def.name}</h2>
                {featured && (
                  <span className="inline-flex items-center gap-1 rounded-[6px] bg-gold-soft border border-[var(--gold-line)] px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-gold-deep">
                    <Sparkles className="h-3 w-3" />
                    Popular
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-sm text-muted">
                {def.tagline}
              </p>
              <p className="mt-6">
                <span className="font-display text-5xl text-ink tabular-nums">
                  {formatPlanPrice(
                    isFounding
                      ? FOUNDING_PRICES[tier as "STARTER" | "PRO"]
                      : def.priceMonthly
                  )}
                </span>
                <span className="text-sm text-muted"> / month</span>
              </p>
              {isFounding ? (
                <p className="mt-1 text-xs text-muted">
                  <span className="font-mono tabular-nums line-through">
                    {formatPlanPrice(standardMonthly(tier as "STARTER" | "PRO"))}
                  </span>{" "}
                  standard ·{" "}
                  <span className="font-medium text-gold-deep">
                    locked for life
                  </span>
                </p>
              ) : (
                <p className="mt-1 text-xs text-muted font-mono tabular-nums">
                  Monthly per agency
                </p>
              )}
              <ul className="mt-6 space-y-2.5 flex-1">
                {def.highlights.map((h, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 text-sm text-ink/85"
                  >
                    <Check className="h-4 w-4 text-ok mt-0.5 shrink-0" />
                    {h}
                  </li>
                ))}
              </ul>
              <Link
                href={signedIn ? "/settings/billing#" + tier : "/signup"}
                className={
                  "mt-8 inline-flex items-center justify-center gap-2 rounded-[8px] px-5 py-3 text-sm font-medium transition-colors " +
                  (featured
                    ? "bg-inkwash text-[var(--on-dark)] hover:bg-inkwash/90"
                    : "border border-line text-ink hover:border-line-2")
                }
              >
                {signedIn ? "View " + def.name + " in Billing" : "Start free trial"}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          );
        })}
      </section>

      {/* Comparison table */}
      <section className="mx-auto max-w-3xl px-5 md:px-10 py-20">
        <h2 className="font-display text-2xl text-ink text-center mb-8">
          What&apos;s included
        </h2>
        <div className="rounded-lg border border-line bg-paper overflow-hidden shadow-soft">
          <div className="grid grid-cols-[1fr_auto_auto] gap-4 px-5 py-3 border-b border-line bg-paper-2 text-[10px] uppercase tracking-[0.18em] text-muted">
            <span>Feature</span>
            <span className="w-16 text-center">Starter</span>
            <span className="w-16 text-center">Pro</span>
          </div>
          {COMPARISON.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-[1fr_auto_auto] gap-4 px-5 py-3 border-b border-line/60 last:border-0 items-center"
            >
              <span className="text-sm text-ink/85">{row.label}</span>
              <span className="w-16 flex justify-center">
                {row.key === "starter" ? (
                  <Check className="h-4 w-4 text-ok" />
                ) : (
                  <X className="h-4 w-4 text-faint" />
                )}
              </span>
              <span className="w-16 flex justify-center">
                <Check className="h-4 w-4 text-ok" />
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-5 md:px-10 pb-24">
        <h2 className="font-display text-3xl text-ink text-center mb-10">
          Frequently asked
        </h2>
        <div className="space-y-4">
          {FAQ.map((f) => (
            <div
              key={f.q}
              className="rounded-lg border border-line bg-paper p-6"
            >
              <p className="font-medium text-ink">{f.q}</p>
              <p className="mt-2 text-sm text-ink/75 leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>
        {proof && (
          <figure className="mx-auto mt-14 max-w-2xl rounded-xl border border-line bg-paper-2 p-7 text-center shadow-soft">
            <blockquote className="font-display text-lg leading-snug text-ink md:text-xl">
              &ldquo;{proof.body}&rdquo;
            </blockquote>
            <figcaption className="mt-4 text-sm text-muted">
              — {proof.name}, {proof.role}, {proof.city}
            </figcaption>
          </figure>
        )}
        <div className="mt-12 text-center">
          <Link
            href={signedIn ? "/settings/billing" : "/signup"}
            className="inline-flex items-center gap-2 rounded-[8px] bg-inkwash px-6 py-3 text-sm font-medium text-[var(--on-dark)] hover:bg-inkwash/90 transition-colors"
          >
            {signedIn ? "Manage billing" : "Start your free trial"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </MarketingShell>
  );
}
