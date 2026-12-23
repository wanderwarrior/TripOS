import Link from "next/link";
import { Gift } from "lucide-react";
import { TRIAL_MANDATE_DAYS } from "@/lib/plans";

export type FreeProposalStage = "draft" | "sent" | "accepted";

/**
 * Shown on a new agency's free trip: what's free (this proposal, start to
 * finish) and what the trial adds (more trips). Every line is true for the
 * agency it is shown to: only an owner can start the trial, and only when
 * billing is set up and the agency hasn't had a trial before.
 */
export function FreeProposalBanner({
  stage,
  destination,
  owner,
  ready,
  eligible,
}: {
  stage: FreeProposalStage;
  destination: string;
  owner: boolean;
  ready: boolean;
  eligible: boolean;
}) {
  const offer = eligible
    ? `Start your ${TRIAL_MANDATE_DAYS}-day free trial`
    : "Choose a plan";
  const lead =
    stage === "accepted"
      ? `Your client accepted ${destination}.`
      : stage === "sent"
        ? "Your free proposal is with your client. We'll tell you when they accept."
        : "Your first proposal is free. Finish it, add your price and send it to your client as a link or PDF.";
  const next =
    stage === "draft"
      ? `${offer} when you're ready for more trips${eligible ? ": ₹0 today, cancel anytime" : ""}.`
      : `${offer} to send the next one${eligible ? ": ₹0 today, cancel anytime" : ""}.`;

  return (
    <section
      aria-label="Your free proposal"
      className={`mb-4 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
        stage === "accepted" ? "border-[var(--gold-line)] bg-amber-50" : "bg-paper"
      }`}
    >
      <Gift className="hidden h-5 w-5 shrink-0 text-gold-deep sm:block" aria-hidden />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-ink">{lead}</p>
        <p className="mt-0.5 text-muted">
          {owner ? next : "To create more trips, your agency owner starts a plan in Billing."}
        </p>
      </div>
      {/* Before it's sent the banner only explains: finishing the free proposal comes first. */}
      {owner && ready && stage !== "draft" ? (
        <Link
          href="/settings/billing"
          className="tc-btn tc-btn-primary tc-btn-sm shrink-0"
        >
          {eligible ? `Start ${TRIAL_MANDATE_DAYS}-day free trial` : "Choose a plan"}
        </Link>
      ) : null}
    </section>
  );
}
