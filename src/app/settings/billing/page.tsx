import Link from "next/link";
import { headers } from "next/headers";
import { Check } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { ActivationCheck, UpgradeButton } from "@/components/settings/upgrade-button";
import { PlanPicker } from "@/components/billing/plan-picker";
import { RazorpayCheckout } from "@/components/billing/razorpay-checkout";
import { requireAgency } from "@/lib/session";
import { getEffectivePlan, getOrCreateSubscription, isPreview, seatUsage, supplierImportUsage } from "@/server/services/subscription";
import { billingReady, checkoutKey, popupCheckoutHost, trialEligible } from "@/server/services/agency-billing";
import { manageBilling } from "@/server/actions/agency-billing";
import { PLANS, PRICING_ORDER, TRIAL_MANDATE_DAYS, formatPlanPrice } from "@/lib/plans";
import { formatDate } from "@/lib/utils";
import { prisma } from "@/lib/prisma";
import { paymentHistory } from "@/server/services/billing-ledger";
import { hasActivePromos } from "@/server/services/promos";
import { CANCEL_REASONS } from "@/lib/growth-events";

export const dynamic = "force-dynamic";
export const metadata = { title: "Billing" };

/** "30 Dec 2026, 3:25 am" in India time: the exact moment a trial converts. */
function when(d: Date) {
  return d.toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

export default async function BillingPage(props: {
  searchParams: Promise<{ check?: string; pay?: string; approved?: string; cancelled?: string; promo?: string }>;
}) {
  const searchParams = await props.searchParams;
  const { agencyId, user } = await requireAgency();
  const sub = await getOrCreateSubscription(agencyId);
  const [access, seats, trip, imports, payments, promosOn] = await Promise.all([
    getEffectivePlan(agencyId),
    seatUsage(agencyId),
    prisma.trip.findFirst({
      where: { agencyId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, destination: true },
    }),
    supplierImportUsage(agencyId),
    user.activeAgencyRole === "OWNER" ? paymentHistory(agencyId).catch(() => []) : Promise.resolve([]),
    hasActivePromos().catch(() => false),
  ]);
  const owner = user.activeAgencyRole === "OWNER";
  const ready = billingReady();
  const id = sub.providerSubId;
  const pending = id?.startsWith("creating_");
  const eligible = trialEligible(sub);
  // A dated trial without autopay can set it up now; the first charge stays at the trial end.
  const keepTrial = access.trialActive && !!sub.trialEndsAt && !sub.firstPaidAt && !id;
  const showPicker = owner && ready && !id && (access.needsUpgrade || keepTrial);
  const next = access.pendingPlan ? PLANS[access.pendingPlan] : null;
  // A Razorpay subscription exists but its mandate isn't confirmed yet: the
  // owner still has to approve autopay (or the webhook is on its way).
  const key = popupCheckoutHost((await headers()).get("host")) ? checkoutKey() : null;
  // The autopay charge failed (Razorpay may still be retrying): not a checkout to approve.
  const failed = access.status === "PAST_DUE" && !!id?.startsWith("sub_");
  const awaiting = !!id?.startsWith("sub_") && !access.mandate && !failed && (access.needsUpgrade || access.trialActive);
  const charging = access.chargePending ? PLANS[access.tier] : null;

  const status = isPreview(sub)
    ? "Free first proposal · trial not started"
    : failed
      ? "Payment failed"
      : charging
        ? `${charging.name} · payment processing`
        : access.mandate && next
      ? `Free trial · ${next.name} from ${formatDate(sub.trialEndsAt!)}`
      : access.trialActive
        ? "Trial until " + formatDate(sub.trialEndsAt!)
        : access.graceUntil
          ? "Plans start " + formatDate(access.graceUntil)
          : access.needsUpgrade
            ? "Plan inactive"
            : PLANS[sub.plan].name;

  const title = eligible
    ? `Start your ${TRIAL_MANDATE_DAYS}-day free trial`
    : failed
      ? "Your last payment didn't go through"
      : access.mandate
      ? "You're on a free trial"
      : access.needsUpgrade && trip
        ? "Turn your itinerary into a proposal"
        : "Agency billing";

  const lead = eligible
    ? `Pick a plan and approve autopay. ₹0 today: you get full access for ${TRIAL_MANDATE_DAYS} days, a reminder before any charge, and you can cancel in Billing before the trial ends.`
    : failed
      ? "Your trips, quotes and clients are saved. Client links, PDFs and new trips are paused until a payment goes through."
      : charging
        ? `Razorpay is collecting your ${charging.name} payment of ${formatPlanPrice(charging.priceMonthly)}. You keep full access while it's confirmed.`
        : access.mandate
      ? "Everything is unlocked. Your work stays saved whatever you decide."
      : access.graceUntil
        ? `From ${formatDate(access.graceUntil)}, client links, PDFs and new trips need a plan. Nothing is deleted.`
        : keepTrial || (awaiting && access.trialActive && sub.trialEndsAt)
          ? `Your trial runs until ${when(sub.trialEndsAt!)}. Set up autopay now and the first charge happens only when it ends.`
          : access.needsUpgrade
            ? "Your work stays saved. Unlock branded PDFs, shareable links and more trips."
            : "Manage your agency's plan here.";

  return (
    <PageShell>
      <div className="mx-auto max-w-4xl">
        <Link className="text-sm underline" href={trip ? "/trips/" + trip.id : "/dashboard"}>
          ← {trip ? trip.destination : "Dashboard"}
        </Link>
        <header className="my-7">
          <p className="tc-eyebrow gold">
            {status} · {seats.used} of {seats.max} seats · {imports.used} of {imports.limit} supplier imports {imports.preview ? "in preview" : "this month"}
          </p>
          <h1 className="tc-page-title mt-3">{title}</h1>
          <p className="mt-3 max-w-2xl text-muted">{lead}</p>
          {sub.currentPeriodEnd && !access.needsUpgrade && !charging && (
            <p className="mt-2">
              {sub.cancelAtPeriodEnd ? "Renewal stopped. Access through " : "Current period ends "}
              {formatDate(sub.currentPeriodEnd)}
            </p>
          )}
        </header>

        {!access.needsUpgrade && !access.mandate && trip && (
          <div className="mb-6 rounded-xl bg-ok-soft p-5 text-ok-ink">
            <p className="font-medium">You can now prepare your quote and share it.</p>
            <Link href={`/trips/${trip.id}#first-quote`} className="mt-2 inline-block underline">
              Continue with {trip.destination} →
            </Link>
          </div>
        )}
        {searchParams.cancelled && !id && (
          <p role="status" className="mb-6 rounded-xl bg-ok-soft p-4 text-ok-ink">
            Autopay cancelled. Nothing will be charged
            {access.trialActive && sub.trialEndsAt ? `, and you keep access until ${when(sub.trialEndsAt)}` : ""}.
          </p>
        )}
        {searchParams.promo === "invalid" && (
          <p role="alert" className="mb-6 rounded-xl bg-warn-soft p-4 text-warn-ink">
            That promo code isn&rsquo;t valid for this plan, or the offer has ended. Nothing was started; check the
            code or continue without one.
          </p>
        )}
        {searchParams.check && (
          <p role="alert" className="mb-6 rounded-xl bg-warn-soft p-4 text-warn-ink">
            We couldn&rsquo;t confirm the change. Refresh your status before trying again. Contact support if a
            payment was made.
          </p>
        )}

        {!owner ? (
          <p className="rounded-xl bg-paper-2 p-4">Ask your agency owner to manage billing.</p>
        ) : pending || (!ready && (access.needsUpgrade || keepTrial)) ? (
          <p className="rounded-xl bg-warn-soft p-4 text-warn-ink">
            {pending
              ? "Checkout is being verified. Refresh this page shortly."
              : "Online subscriptions are currently unavailable. Your work stays saved."}{" "}
            <Link className="underline" href="/settings/billing">
              Check again
            </Link>
          </p>
        ) : id ? (
          <section className="space-y-4 rounded-2xl border border-line bg-paper p-5">
            {access.mandate && next ? (
              <div>
                <h2 className="font-medium text-ink">
                  Trial ends {when(sub.trialEndsAt!)}. Then {next.name} at{" "}
                  {formatPlanPrice(next.priceMonthly)} a month through autopay.
                </h2>
                <p className="mt-1 text-sm text-muted">
                  We email you before the first charge. Cancel before then and you won&rsquo;t be charged; you
                  keep access until the trial ends.
                </p>
              </div>
            ) : null}
            {failed ? (
              <div className="space-y-2">
                <p className="font-medium text-ink">
                  Razorpay couldn&rsquo;t collect your {PLANS[sub.plan === "TRIAL" ? (sub.pendingPlan ?? "STARTER") : sub.plan].name} payment.
                </p>
                <p className="text-sm text-muted">
                  Razorpay may retry the same UPI or card over the next few days: use Refresh status to see if it
                  went through. To pay another way now, cancel this autopay below, then choose your plan again
                  with another UPI app or card. Nothing is deleted.
                </p>
              </div>
            ) : charging ? (
              <>
                <ActivationCheck every={30000} times={20} />
                <p role="status" className="font-medium text-ink">
                  Payment processing. Your plan stays active meanwhile; please don&rsquo;t pay again.
                </p>
              </>
            ) : null}
            {awaiting && searchParams.approved ? (
              <>
                <ActivationCheck every={3000} times={40} />
                <p role="status" className="font-medium text-ink">
                  Approved on Razorpay. Confirming it now; this usually takes a few seconds. Please don&rsquo;t pay
                  again.
                </p>
              </>
            ) : awaiting ? (
              <div className="space-y-3">
                <p className="font-medium text-ink">
                  One step left: approve autopay on Razorpay
                  {eligible || access.trialActive ? " to start your free trial." : " to activate your plan."}
                </p>
                {key ? (
                  <RazorpayCheckout
                    keyId={key}
                    subscriptionId={id!}
                    autoOpen={searchParams.pay === "1"}
                    prefill={{ name: user.name ?? undefined, email: user.email }}
                  />
                ) : (
                  <form action={manageBilling}>
                    <input type="hidden" name="id" value={id!} />
                    <input type="hidden" name="action" value="resume" />
                    <UpgradeButton label="Approve autopay on Razorpay" />
                    <p className="mt-2 text-sm text-muted">
                      You&rsquo;ll approve on Razorpay&rsquo;s secure page. Then come back to this page.
                    </p>
                  </form>
                )}
              </div>
            ) : (
              access.needsUpgrade && !failed && (
                <>
                  <ActivationCheck />
                  <p>
                    After approving on Razorpay, stay here while we check activation. If you already approved,
                    refresh the status instead of paying again.
                  </p>
                </>
              )
            )}
            <div className="flex flex-wrap items-center gap-3">
              {(access.needsUpgrade && !awaiting && !failed ? ["resume", "refresh"] : ["refresh"]).map((action) => (
                <form action={manageBilling} key={action}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="action" value={action} />
                  <UpgradeButton label={action === "resume" ? "Continue checkout" : "Refresh status"} />
                </form>
              ))}
              {awaiting && key && !searchParams.approved && (
                <form action={manageBilling}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="action" value="resume" />
                  <button type="submit" className="text-sm text-muted underline">
                    Pop-up not opening? Use Razorpay&rsquo;s page instead
                  </button>
                </form>
              )}
            </div>
            {!sub.cancelAtPeriodEnd && (
              <details>
                <summary className="cursor-pointer">
                  {access.mandate
                    ? "Cancel the trial before you're charged"
                    : failed
                      ? "Cancel this autopay to pay another way"
                      : awaiting
                      ? "Cancel this checkout"
                      : sub.firstPaidAt && !access.needsUpgrade
                        ? "Cancel subscription"
                        : "Cancel subscription or pending checkout"}
                </summary>
                <form action={manageBilling} className="mt-3">
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="action" value="cancel" />
                  <p className="mb-3">
                    {access.mandate
                      ? `This cancels autopay now. Nothing is charged, and you keep access until ${when(sub.trialEndsAt!)}.`
                      : failed
                        ? "This cancels the failed autopay now, so nothing more is charged on it. Then choose a plan again below."
                        : awaiting
                        ? "This cancels the autopay request you haven't approved yet. Nothing is charged."
                        : "This stops future renewals. Access continues through the paid period."}
                  </p>
                  {!awaiting && (
                    <label className="mb-3 block max-w-md text-sm">
                      <span className="text-muted">What&rsquo;s the main reason? (optional, helps us improve)</span>
                      <select name="reason" defaultValue="" className="mt-1 h-10 w-full rounded-[9px] border border-line bg-paper px-3 text-sm focus:border-[var(--gold-line)] focus:outline-none">
                        <option value="">Prefer not to say</option>
                        {CANCEL_REASONS.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <UpgradeButton label="Confirm cancellation" />
                </form>
              </details>
            )}
          </section>
        ) : null}

        {owner && payments.length > 0 && (
          <section className="mt-6 rounded-2xl border border-line bg-paper p-5" aria-labelledby="payments-h">
            <h2 id="payments-h" className="font-medium text-ink">
              Payment history
            </h2>
            <p className="mt-1 text-sm text-muted">Charges confirmed by Razorpay. Receipts open on Razorpay.</p>
            <table className="mt-3 w-full text-sm">
              <thead className="text-left text-muted">
                <tr>
                  <th className="py-1 font-normal">Date</th>
                  <th className="py-1 font-normal">Plan</th>
                  <th className="py-1 font-normal">Amount</th>
                  <th className="py-1 font-normal">Status</th>
                  <th className="py-1 font-normal">
                    <span className="sr-only">Receipt</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-t border-line">
                    <td className="py-2">{formatDate(p.paidAt)}</td>
                    <td className="py-2">{p.plan ? PLANS[p.plan].name : "—"}{p.interval === "annual" ? " (annual)" : ""}</td>
                    <td className="py-2">{formatPlanPrice(Math.round(p.amount / 100))}</td>
                    <td className="py-2">
                      {p.status === "refunded"
                        ? "Refunded"
                        : p.status === "partially_refunded"
                          ? `Part refunded (${formatPlanPrice(Math.round(p.amountRefunded / 100))})`
                          : "Paid"}
                    </td>
                    <td className="py-2 text-right">
                      {p.invoiceUrl && (
                        <a className="underline" href={p.invoiceUrl} target="_blank" rel="noopener noreferrer">
                          Receipt
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {showPicker ? (
          <div className="mt-6">
            <PlanPicker trial={eligible} chargeAt={keepTrial ? sub.trialEndsAt : null} promo={promosOn} />
          </div>
        ) : (
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            {PRICING_ORDER.map((tier) => {
              const plan = PLANS[tier];
              return (
                <section key={tier} id={tier} className="flex flex-col rounded-2xl border border-line bg-paper p-6">
                  <h2 className="font-display text-3xl">{plan.name}</h2>
                  <p className="mt-1 text-sm text-muted">{plan.tagline}</p>
                  <p className="my-5">
                    <strong className="text-3xl">{formatPlanPrice(plan.priceMonthly)}</strong> / month per agency
                  </p>
                  <ul className="flex-1 space-y-3">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex gap-2 text-sm">
                        <Check size={16} />
                        {h}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </PageShell>
  );
}
