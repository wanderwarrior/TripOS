import Link from "next/link";
import { ArrowDown, PartyPopper } from "lucide-react";
import { PlanPicker } from "@/components/billing/plan-picker";
import { TRIAL_MANDATE_DAYS } from "@/lib/plans";

/**
 * The first-itinerary paywall. The agency sees its itinerary (later days
 * blurred) next to the plan choice; starting the trial costs ₹0 today.
 */
export function TrialPaywall({
  destination,
  days,
  owner,
  ready,
  checkoutStarted,
  eligible,
  children,
}: {
  destination: string;
  days: number;
  owner: boolean;
  ready: boolean;
  checkoutStarted: boolean;
  /** First mandate for this agency: free trial before the first charge. */
  eligible: boolean;
  children: React.ReactNode;
}) {
  const pitch = eligible
    ? `Start your ${TRIAL_MANDATE_DAYS}-day free trial to open all ${days} days, edit them and send the proposal to your client. ₹0 today, cancel anytime.`
    : `Choose a plan to open all ${days} days, edit them and send the proposal to your client.`;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
      <a
        href="#start-trial"
        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--gold-line)] bg-gold-soft px-4 py-3 text-sm text-ink lg:hidden"
      >
        <span>
          <strong>Your {destination} itinerary is ready.</strong>{" "}
          {eligible ? "Start your free trial to open it." : "Choose a plan to open it."}
        </span>
        <ArrowDown className="h-4 w-4 shrink-0 text-gold-deep" />
      </a>

      <div className="min-w-0">{children}</div>

      <aside id="start-trial" className="scroll-mt-24 lg:sticky lg:top-24">
        <div className="rounded-2xl border border-[var(--gold-line)] bg-paper/90 p-5 shadow-lift backdrop-blur-xl md:p-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gold/15 text-gold-deep">
              <PartyPopper className="h-5 w-5" />
            </span>
            <p className="tc-eyebrow gold">First itinerary</p>
          </div>
          <h1 className="mt-3 font-display text-[28px] leading-tight text-ink">
            Your {destination} itinerary is ready
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{pitch}</p>

          <div className="mt-5">
            {!owner ? (
              <p className="rounded-xl bg-paper-2 p-4 text-sm text-ink-2">
                Ask your agency owner to {eligible ? "start the free trial" : "choose a plan"} to open and
                send this itinerary.
              </p>
            ) : !ready ? (
              <p className="rounded-xl bg-warn-soft p-4 text-sm text-warn-ink">
                Online subscriptions are not available yet. Your itinerary stays saved.{" "}
                <Link href="/contact" className="underline">
                  Contact us
                </Link>{" "}
                to get started.
              </p>
            ) : checkoutStarted ? (
              <p className="rounded-xl bg-paper-2 p-4 text-sm text-ink-2">
                You&rsquo;ve started checkout. Approve autopay on Razorpay, then check your status in{" "}
                <Link href="/settings/billing" className="underline">
                  Billing
                </Link>
                .
              </p>
            ) : (
              <PlanPicker trial={eligible} chargeAt={null} compact />
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
