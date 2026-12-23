import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import { standardStarterPrice } from "@/lib/plans";
import { getSessionUser } from "@/lib/session";
import Link from "next/link";
import { ArrowRight, Check, Sparkles, X } from "lucide-react";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { JsonLd } from "@/components/seo/json-ld";
import { breadcrumbSchema } from "@/lib/structured-data";
import { PLANS, PRICING_ORDER, RECOMMENDED_BADGE, formatPlanPrice, perDayPrice } from "@/lib/plans";
import {
  FOUNDING_DISCOUNT_PCT,
  FOUNDING_PRICES,
  standardMonthly,
} from "@/lib/founding";
import { getFoundingStatus } from "@/server/services/founding";
import { verifiedReviews } from "@/lib/reviews";
import { getVariant } from "@/server/experiments";
import { ExperimentTracker } from "@/components/experiment-tracker";
import { TrackedLink } from "@/components/tracked-link";
import { PREVIEW_SUPPLIER_IMPORTS, TRIAL_REMINDER_DAYS_BEFORE } from "@/lib/plans";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMeta({
  title: "Pricing",
  description:
    `Simple per-agency pricing for tripOS — the operating system for Indian travel agencies. From ${standardStarterPrice}/month, billed per agency (not per seat). Send your first proposal free, then try everything for 7 days.`,
  path: "/pricing",
});

const COMPARISON: { label: string; key: "starter" | "pro-only" }[] = [
  { label: "AI itineraries & proposals", key: "starter" },
  { label: "Supplier PDF → branded proposal (Starter 30 / Pro 200 AI reads a month)", key: "starter" },
  { label: "Budget · Standard · Premium options on one link", key: "starter" },
  { label: "Quotes, bookings & GST invoices", key: "starter" },
  { label: "One-tap WhatsApp sharing", key: "starter" },
  { label: "Online payment collection", key: "starter" },
  { label: "Vendors, vouchers & operations", key: "starter" },
  { label: "Traveller profiles & passports", key: "starter" },
  { label: "Reports & analytics dashboard", key: "pro-only" },
  { label: "Priority support", key: "pro-only" },
];

const FAQ = [
  {
    q: "Do I pay anything to try tripOS?",
    a: `Not to start: your first proposal is free to build, price and send to your client as a link or PDF. For more trips, pick Starter or Pro and approve autopay on Razorpay to start a 7-day free trial. Nothing is charged for the plan for 7 days; Razorpay takes ₹5 to check your payment method and refunds it automatically. Cancel in Billing before day 7 and you pay nothing.`,
  },
  {
    q: "What counts as a 'seat'?",
    a: "A seat is one active team member you invite into your agency workspace. Starter includes 3, Pro includes 15.",
  },
  {
    q: "When am I charged?",
    a: `On day 7 of your free trial, through the autopay you approved when you started it, and then monthly. We email you ${TRIAL_REMINDER_DAYS_BEFORE} days before the first payment, and your bank sends its own notice before each debit. Cancel in Billing before day 7 and you pay nothing.`,
  },
  {
    q: "Do I need to talk to sales or book a demo?",
    a: "No. Sign up, follow the guided first proposal and the Help centre. Everything is self-serve.",
  },
  {
    q: "What is a supplier quote import?",
    a: "Upload a DMC's or supplier's quote (PDF, scan, photo or pasted text) and AI reads it into a draft proposal you review and price. Starter includes 30 AI reads a month and Pro 200. After that you can still import digital PDFs and pasted text without AI and fill in the rest yourself.",
  },
  {
    q: "Can I switch plans later?",
    a: "Cancel renewal in Billing, then choose a new plan after your paid period ends.",
  },
  {
    q: "What happens when my free trial ends?",
    a: "On day 7 the plan you picked starts and the first month is charged through the autopay you approved. We email you two days before, and your bank sends its own notice before the debit. If you cancel before then, nothing is charged and your trips stay saved.",
  },
];

export default async function PricingPage() {
  const [founding, sessionUser, framing] = await Promise.all([
    getFoundingStatus(),
    getSessionUser(),
    getVariant("pricing_daily"),
  ]);
  const signedIn = !!sessionUser;
  const showDaily = signedIn || framing.variant === "daily";
  const isFounding = founding.isOpen;
  // First verified customer quote — real social proof at the decision point.
  const proof = verifiedReviews()[0];
  return (
    <MarketingShell isAuthed={!!sessionUser}>
      <JsonLd
        data={breadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Pricing", path: "/pricing" },
        ])}
      />
      {!signedIn && <ExperimentTracker {...framing} />}
      <section className="mx-auto max-w-6xl px-5 md:px-10 pt-16 md:pt-20 pb-10 text-center">
        <p className="tc-eyebrow gold">Pricing</p>
        <h1 className="mt-3 font-display text-4xl md:text-6xl text-ink leading-tight">
          One price per agency. No surprises.
        </h1>
        <p className="mt-4 max-w-xl mx-auto text-base text-ink/75">
          Your first proposal is free to send. Then try everything for 7 days: ₹0 today, cancel anytime before day 7 and you pay nothing.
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
                {RECOMMENDED_BADGE[tier] && (
                  <span className="inline-flex items-center gap-1 rounded-[6px] bg-gold-soft border border-[var(--gold-line)] px-3 py-1 text-[10px] uppercase tracking-[0.18em] text-gold-deep">
                    <Sparkles className="h-3 w-3" />
                    {RECOMMENDED_BADGE[tier]}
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
                <p className="mt-1 text-xs text-muted">
                  {showDaily
                    ? `About ${formatPlanPrice(perDayPrice(def.priceMonthly))} a day · per agency, not per seat`
                    : "Monthly per agency"}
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
              <TrackedLink
                href={signedIn ? "/settings/billing#" + tier : "/signup"}
                event={signedIn ? undefined : { cta: "pricing_plan", plan: tier, variant: framing.variant }}
                className={
                  "mt-8 inline-flex items-center justify-center gap-2 rounded-[8px] px-5 py-3 text-sm font-medium transition-colors " +
                  (featured
                    ? "bg-inkwash text-[var(--on-dark)] hover:bg-inkwash/90"
                    : "border border-line text-ink hover:border-line-2")
                }
              >
                {signedIn ? "View " + def.name + " in Billing" : "Start 7-day free trial"}
                <ArrowRight className="h-4 w-4" />
              </TrackedLink>
            </div>
          );
        })}
      </section>

      {/* Risk reducers: each is how billing actually works (see FAQ). */}
      <section className="mx-auto max-w-5xl px-5 md:px-10 mt-8">
        <ul className="grid gap-3 text-sm text-ink/80 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["₹0 today", "Your first proposal is free. The 7-day trial starts at ₹0: Razorpay checks your payment method with ₹5 and refunds it."],
            ["Reminder before any charge", `We email you ${TRIAL_REMINDER_DAYS_BEFORE} days before the first payment.`],
            ["Cancel in two clicks", "From Billing, any time. No call, no form to email."],
            ["Your work stays yours", "Cancel and your trips, clients and invoices stay saved."],
          ].map(([t, d]) => (
            <li key={t} className="rounded-lg border border-line bg-paper p-4">
              <p className="font-medium text-ink">{t}</p>
              <p className="mt-1 text-muted">{d}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Which plan */}
      <section className="mx-auto max-w-3xl px-5 md:px-10 pt-16">
        <h2 className="font-display text-2xl text-ink text-center">Which plan fits?</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-line bg-paper p-5 text-sm">
            <p className="font-medium text-ink">Choose Starter if</p>
            <ul className="mt-2 space-y-1.5 text-ink/80">
              <li>· You&rsquo;re 1 to 3 people</li>
              <li>· You read up to 30 supplier quotes a month with AI</li>
              <li>· You send up to 100 AI itineraries a month</li>
            </ul>
          </div>
          <div className="rounded-lg border border-[var(--gold-line)] bg-paper p-5 text-sm">
            <p className="font-medium text-ink">Choose Pro if</p>
            <ul className="mt-2 space-y-1.5 text-ink/80">
              <li>· You&rsquo;re 4 to 15 people</li>
              <li>· You handle more than 30 supplier quotes a month</li>
              <li>· You want reports on sales and team performance</li>
            </ul>
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-muted">
          Not sure? Start with Starter. Your first proposal and {PREVIEW_SUPPLIER_IMPORTS} supplier imports are free before you pick.
        </p>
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
