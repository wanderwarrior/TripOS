import Link from "next/link";
import { Check } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { ActivationCheck, UpgradeButton } from "@/components/settings/upgrade-button";
import { PlanPicker } from "@/components/billing/plan-picker";
import { requireAgency } from "@/lib/session";
import { getEffectivePlan, getOrCreateSubscription, isPreview, seatUsage } from "@/server/services/subscription";
import { billingReady, trialEligible } from "@/server/services/agency-billing";
import { manageBilling } from "@/server/actions/agency-billing";
import { PLANS, PRICING_ORDER, TRIAL_MANDATE_DAYS, formatPlanPrice } from "@/lib/plans";
import { formatDate } from "@/lib/utils";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Billing · tripOS" };

export default async function BillingPage(props: { searchParams: Promise<{ check?: string }> }) {
  const searchParams = await props.searchParams;
  const { agencyId, user } = await requireAgency();
  const sub = await getOrCreateSubscription(agencyId);
  const [access, seats, trip] = await Promise.all([
    getEffectivePlan(agencyId),
    seatUsage(agencyId),
    prisma.trip.findFirst({
      where: { agencyId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, destination: true },
    }),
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

  const status = isPreview(sub)
    ? "Free itinerary · trial not started"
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
    : access.mandate
      ? "You're on a free trial"
      : access.needsUpgrade && trip
        ? "Turn your itinerary into a proposal"
        : "Agency billing";

  const lead = eligible
    ? `Pick a plan and approve autopay. ₹0 today: you get full access for ${TRIAL_MANDATE_DAYS} days, a reminder before any charge, and you can cancel in Billing before the trial ends.`
    : access.mandate
      ? "Everything is unlocked. Your work stays saved whatever you decide."
      : access.graceUntil
        ? `From ${formatDate(access.graceUntil)}, client links, PDFs and new trips need a plan. Nothing is deleted.`
        : keepTrial
          ? `Your trial runs until ${formatDate(sub.trialEndsAt!)}. Set up autopay now and the first charge happens only when it ends.`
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
            {status} · {seats.used} of {seats.max} seats
          </p>
          <h1 className="tc-page-title mt-3">{title}</h1>
          <p className="mt-3 max-w-2xl text-muted">{lead}</p>
          {sub.currentPeriodEnd && !access.needsUpgrade && (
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
                  Trial ends {formatDate(sub.trialEndsAt!)}. Then {next.name} at{" "}
                  {formatPlanPrice(next.priceMonthly)} a month through autopay.
                </h2>
                <p className="mt-1 text-sm text-muted">
                  We email you before the first charge. Cancel before {formatDate(sub.trialEndsAt!)} and you
                  won&rsquo;t be charged; you keep access until the trial ends.
                </p>
              </div>
            ) : null}
            {access.needsUpgrade && (
              <>
                <ActivationCheck />
                <p>
                  After approving on Razorpay, stay here while we check activation. If you already approved,
                  refresh the status instead of paying again.
                </p>
              </>
            )}
            <div className="flex flex-wrap gap-3">
              {(access.needsUpgrade ? ["resume", "refresh"] : ["refresh"]).map((action) => (
                <form action={manageBilling} key={action}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="action" value={action} />
                  <UpgradeButton label={action === "resume" ? "Continue checkout" : "Refresh status"} />
                </form>
              ))}
            </div>
            {!sub.cancelAtPeriodEnd && (
              <details>
                <summary className="cursor-pointer">
                  {access.mandate ? "Cancel the trial before you're charged" : "Cancel subscription or pending checkout"}
                </summary>
                <form action={manageBilling} className="mt-3">
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="action" value="cancel" />
                  <p className="mb-3">
                    {access.mandate
                      ? `This cancels autopay now. Nothing is charged, and you keep access until ${formatDate(sub.trialEndsAt!)}.`
                      : "This stops future renewals. Access continues through the paid period."}
                  </p>
                  <UpgradeButton label="Confirm cancellation" />
                </form>
              </details>
            )}
          </section>
        ) : null}

        {showPicker ? (
          <div className="mt-6">
            <PlanPicker trial={eligible} chargeAt={keepTrial ? sub.trialEndsAt : null} />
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
