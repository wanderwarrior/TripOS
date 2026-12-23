import { BellRing, Check, CreditCard, Sparkles } from "lucide-react";
import { manageBilling } from "@/server/actions/agency-billing";
import { UpgradeButton } from "@/components/settings/upgrade-button";
import { PLANS, PRICING_ORDER, TRIAL_MANDATE_DAYS, TRIAL_REMINDER_DAYS_BEFORE, formatPlanPrice } from "@/lib/plans";

const DAY_MS = 24 * 60 * 60 * 1000;

function day(d: Date) {
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

/**
 * Owner plan choice → Razorpay mandate. No plan is preselected; the native
 * `required` radio group makes the owner pick one. With `trial`, nothing is
 * charged today and the first charge is scheduled at `chargeAt`.
 */
export function PlanPicker({
  trial,
  chargeAt,
  compact = false,
  promo = false,
}: {
  /** Show a promo code field (only while a real offer is running). */
  promo?: boolean;
  /** First mandate of a new agency: ₹0 today, first charge after the trial. */
  trial: boolean;
  /** When the first charge happens (trial end), or null to charge at checkout. */
  chargeAt: Date | null;
  compact?: boolean;
}) {
  const charge = chargeAt ?? (trial ? new Date(Date.now() + TRIAL_MANDATE_DAYS * DAY_MS) : null);
  const reminder = charge ? new Date(charge.getTime() - TRIAL_REMINDER_DAYS_BEFORE * DAY_MS) : null;
  const deferred = !!charge;

  return (
    <form action={manageBilling} className="space-y-5">
      <fieldset>
        <legend className="mb-3 text-sm font-medium text-ink">Choose your plan</legend>
        <div className={`grid gap-3 ${compact ? "sm:grid-cols-2 lg:grid-cols-1" : "md:grid-cols-2"}`}>
          {PRICING_ORDER.map((tier) => {
            const plan = PLANS[tier];
            return (
              <label
                key={tier}
                id={tier}
                className="group relative flex cursor-pointer flex-col rounded-2xl border border-line bg-paper p-5 transition-all hover:border-[var(--gold-line)] has-[:checked]:border-gold has-[:checked]:shadow-[0_0_0_3px_rgb(var(--c-gold)/0.18)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold"
              >
                <input type="radio" name="action" value={tier} required className="peer sr-only" />
                <span className="absolute right-4 top-4 inline-flex h-5 w-5 items-center justify-center rounded-full border border-line text-transparent peer-checked:border-gold peer-checked:bg-gold peer-checked:text-[#0c1620]">
                  <Check className="h-3 w-3" />
                </span>
                <span className="font-display text-2xl text-ink">{plan.name}</span>
                <span className="mt-0.5 text-sm text-muted">{plan.tagline}</span>
                <span className="mt-4">
                  <strong className="text-2xl text-ink">{formatPlanPrice(plan.priceMonthly)}</strong>
                  <span className="text-sm text-muted"> / month per agency</span>
                </span>
                {!compact ? (
                  <ul className="mt-4 space-y-2">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex gap-2 text-sm text-ink-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-gold-deep" />
                        {h}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="mt-2 text-xs text-muted">{plan.highlights.filter((h) => !h.endsWith(":")).slice(0, 2).join(" · ")}</span>
                )}
              </label>
            );
          })}
        </div>
      </fieldset>

      {promo ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">Have a promo code?</summary>
          <input
            name="promo"
            maxLength={24}
            autoComplete="off"
            aria-label="Promo code"
            placeholder="CODE"
            className="mt-2 h-10 w-48 rounded-[9px] border border-line bg-paper px-3 font-mono uppercase text-sm focus:border-[var(--gold-line)] focus:outline-none"
          />
          <p className="mt-1 text-xs text-muted">Razorpay shows the discounted amount before you approve.</p>
        </details>
      ) : null}

      {trial && charge && reminder ? (
        <ol className={`grid gap-3 rounded-2xl border border-line bg-paper-2 p-4 text-sm ${compact ? "" : "sm:grid-cols-3"}`}>
          <li className="flex gap-3">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-gold-deep" />
            <span>
              <strong className="block text-ink">Today · ₹0</strong>
              <span className="text-muted">Every feature, up to 100 AI itineraries. Razorpay checks your payment method with ₹5 and refunds it.</span>
            </span>
          </li>
          <li className="flex gap-3">
            <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-gold-deep" />
            <span>
              <strong className="block text-ink">{day(reminder)} · reminder</strong>
              <span className="text-muted">We email you before any charge.</span>
            </span>
          </li>
          <li className="flex gap-3">
            <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-gold-deep" />
            <span>
              <strong className="block text-ink">{day(charge)} · first charge</strong>
              <span className="text-muted">Cancel before then and pay nothing. Your trips stay saved.</span>
            </span>
          </li>
        </ol>
      ) : null}

      <label className="flex items-start gap-2.5 text-sm text-ink-2">
        <input type="checkbox" required name="consent" className="mt-1" />
        <span>
          {deferred
            ? `I approve an autopay mandate for the plan I picked: ₹0 today (Razorpay's ₹5 check is refunded), then its monthly price from ${day(charge!)}, monthly for up to 60 payments. I can cancel in Billing before ${day(charge!)} and won't be charged.`
            : "I agree to the plan's monthly price, charged now and then monthly for up to 60 payments. I can cancel future renewals in Billing."}
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <UpgradeButton
          label={trial ? `Start ${TRIAL_MANDATE_DAYS}-day free trial · ₹0 today` : deferred ? "Set up autopay · ₹0 today" : "Continue to Razorpay"}
        />
        <p className="text-xs text-muted">
          You approve autopay on Razorpay (UPI or card).
        </p>
      </div>
    </form>
  );
}
