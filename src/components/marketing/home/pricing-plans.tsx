// Section 10. Pricing: how the free quotation, the 7-day trial and the monthly
// plan follow each other, then the two plans. Every number comes from
// lib/plans, and the trial and tax wording follows the Help Centre and Terms.

import Link from "next/link";
import type { PlanTier } from "@prisma/client";
import { ArrowRight, Check, Minus } from "lucide-react";
import { TrackedLink } from "@/components/tracked-link";
import {
  PLANS,
  PRICING_ORDER,
  RECOMMENDED_BADGE,
  TRIAL_MANDATE_DAYS,
  TRIAL_REMINDER_DAYS_BEFORE,
  TRIAL_SUPPLIER_IMPORTS,
  formatPlanPrice,
  perDayPrice,
} from "@/lib/plans";

// Plain-words taglines for this page; lib/plans keeps its own for /pricing and Billing.
const TAGLINE: Partial<Record<PlanTier, string>> = {
  STARTER: "For one agent or a small team.",
  PRO: "For bigger teams.",
};

const STEPS = [
  {
    when: "Today",
    title: "Your first quotation, free",
    body: "Sign up without a card. Make one quotation from an enquiry or a supplier PDF, and send it to your customer.",
  },
  {
    when: `${TRIAL_MANDATE_DAYS}-day free trial`,
    title: "For more quotations",
    body: `Pick a plan and set up autopay on Razorpay. You pay nothing for the plan for ${TRIAL_MANDATE_DAYS} days. Razorpay takes ₹5 to check your payment details and gives it back. We email you ${TRIAL_REMINDER_DAYS_BEFORE} days before the first payment.`,
  },
  {
    when: `From day ${TRIAL_MANDATE_DAYS + 1}`,
    title: "Monthly. Cancel any time.",
    body: `Cancel in Billing before day ${TRIAL_MANDATE_DAYS} and you pay nothing. After that, stop the plan any time. You can keep using it until the paid month ends.`,
  },
];

type Row = { label: string; starter: string | boolean; pro: string | boolean };

function rows(): Row[] {
  const s = PLANS.STARTER;
  const p = PLANS.PRO;
  const ai = (n: number | null) => (n === null ? "Unlimited" : `${n} a month`);
  return [
    { label: "Team members", starter: `Up to ${s.seats}`, pro: `Up to ${p.seats}` },
    { label: "AI itineraries", starter: ai(s.aiItinerariesPerMonth), pro: ai(p.aiItinerariesPerMonth) },
    { label: "Supplier PDFs read", starter: `${s.supplierImportsPerMonth} a month`, pro: `${p.supplierImportsPerMonth} a month` },
    { label: "Reports", starter: false, pro: true },
    { label: "Priority support", starter: false, pro: true },
  ];
}

/** In both plans. */
const SHARED = [
  "Budget · Standard · Premium options",
  "Quotations with your logo, as a link or PDF",
  "Supplier PDF to your own quotation",
  "Leads, follow-ups and bookings",
  "GST invoices",
  "Payments, suppliers, vouchers and daily tasks",
  "Send on WhatsApp in one tap",
  "Works on your phone",
];

function Cell({ v }: { v: string | boolean }) {
  if (v === true) return <Check className="h-4 w-4 shrink-0 text-ok" aria-label="Included" />;
  if (v === false) return <Minus className="h-4 w-4 shrink-0 text-muted/60" aria-label="Not included" />;
  return <span className="font-medium text-ink">{v}</span>;
}

export function PricingPlans({ isAuthed }: { isAuthed: boolean }) {
  const table = rows();
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-16 bg-paper py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">Pricing</p>
          <h2 id="pricing-title" className="mt-3 text-balance font-display text-[2rem] leading-[1.08] tracking-tight text-ink sm:text-[2.6rem] md:text-5xl">
            First quotation free. Then pick a plan.
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-2 md:text-lg">One monthly price for your agency, not per person. No setup fee.</p>
        </div>

        {/* free → trial → monthly */}
        <ol className="mx-auto mt-12 grid max-w-5xl gap-3 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl border border-line bg-paper-2 p-5">
              <span className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-gold-deep">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-[11px] text-[var(--on-dark)]">{i + 1}</span>
                {s.when}
              </span>
              <p className="mt-3 text-[16px] font-semibold text-ink">{s.title}</p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{s.body}</p>
            </li>
          ))}
        </ol>

        {/* plans */}
        <div className="mx-auto mt-10 grid max-w-4xl gap-5 md:grid-cols-2">
          {PRICING_ORDER.map((tier) => {
            const def = PLANS[tier];
            const featured = tier === "PRO";
            return (
              <div
                key={tier}
                className={`flex flex-col rounded-3xl border bg-white p-6 sm:p-7 md:p-6 lg:p-7 ${featured ? "border-ink shadow-lift ring-1 ring-ink" : "border-line"}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-3xl text-ink">{def.name}</h3>
                  {RECOMMENDED_BADGE[tier] ? (
                    <span className="rounded-full bg-gold-soft px-2.5 py-1 text-[11px] font-semibold text-gold-deep ring-1 ring-[var(--gold-line)]">{RECOMMENDED_BADGE[tier]}</span>
                  ) : null}
                </div>
                <p className="mt-1 text-[14px] text-muted">{TAGLINE[tier]}</p>
                <p className="mt-5 flex items-baseline gap-1.5">
                  <span className="font-display text-5xl tabular-nums text-ink">{formatPlanPrice(def.priceMonthly)}</span>
                  <span className="text-[15px] text-muted">/ month</span>
                </p>
                <p className="mt-1 text-[13px] text-muted">About {formatPlanPrice(perDayPrice(def.priceMonthly))} a day · per agency</p>

                <ul className="mt-6 flex-1 divide-y divide-line border-y border-line">
                  {table.map((r) => (
                    <li key={r.label} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                      <span className="text-ink-2">{r.label}</span>
                      <Cell v={tier === "PRO" ? r.pro : r.starter} />
                    </li>
                  ))}
                </ul>

                {isAuthed ? (
                  <Link
                    href={`/settings/billing#${tier}`}
                    className={`mt-6 inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 text-[14px] font-semibold transition lg:px-5 lg:text-[15px] ${featured ? "bg-ink text-[var(--on-dark)] hover:bg-ink/90" : "border border-line text-ink hover:border-ink"}`}
                  >
                    View {def.name} in Billing <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <TrackedLink
                    href="/signup"
                    event={{ cta: "pricing_plan", plan: tier }}
                    className={`mt-6 inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 text-[14px] font-semibold transition lg:px-5 lg:text-[15px] ${featured ? "bg-ink text-[var(--on-dark)] hover:bg-ink/90" : "border border-line text-ink hover:border-ink"}`}
                  >
                    Create my first quotation free <ArrowRight className="h-4 w-4" />
                  </TrackedLink>
                )}
              </div>
            );
          })}
        </div>

        <div className="mx-auto mt-6 max-w-4xl rounded-3xl border border-line bg-paper-2 p-5 sm:p-6">
          <p className="text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">Both plans include</p>
          <ul className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {SHARED.map((f) => (
              <li key={f} className="flex items-start gap-2 text-[14px] text-ink-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" /> {f}
              </li>
            ))}
          </ul>
        </div>

        <div className="mx-auto mt-8 max-w-3xl space-y-2 text-center text-[13.5px] leading-relaxed text-muted">
          <p>
            Prices do not include GST or other taxes (see our{" "}
            <Link href="/legal/terms" className="underline underline-offset-2 hover:text-ink">Terms</Link>). Check the total on Razorpay before you approve autopay.
          </p>
          <p>
            Free trial: up to {PLANS.STARTER.aiItinerariesPerMonth} AI itineraries and {TRIAL_SUPPLIER_IMPORTS} supplier PDFs.
            If your plan ends, nothing is deleted. Pick a plan again to edit, send or download quotations.
          </p>
          <p>
            <Link href="/pricing" className="font-medium text-ink underline decoration-[var(--gold-line)] underline-offset-4 hover:decoration-ink">
              Full pricing and billing questions
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
