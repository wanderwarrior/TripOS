import "server-only";
import { prisma } from "@/lib/prisma";
import { brandedEmail, esc, sendEmail } from "@/lib/email";
import { TRIAL_MANDATE_DAYS } from "@/lib/plans";
import { getOrCreateSubscription } from "@/server/services/subscription";
import { billingReady, trialEligible } from "@/server/services/agency-billing";

function appBase(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.AUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
}

/** Subject and body for the "your client said yes" email. Pure, for tests. */
export function acceptanceEmail(input: {
  destination: string;
  optionName: string | null;
  url: string;
  /** Billing page link when this was the agency's free proposal and it can start a trial. */
  trialUrl?: string | null;
}) {
  const what = input.optionName ? `${input.destination} (${input.optionName})` : input.destination;
  const subject = `Your client accepted the ${what} proposal`;
  const trialLine = `This was your free proposal. Start your ${TRIAL_MANDATE_DAYS}-day free trial to send the next one (₹0 today, cancel anytime)`;
  const text =
    `Good news: your client accepted the ${what} proposal from the link you shared.\n\n` +
    `tripOS has created the booking. Next, confirm hotels and transfers with your suppliers and send the client the payment details.\n\n` +
    (input.trialUrl ? `${trialLine}: ${input.trialUrl}\n\n` : "") +
    `Open the trip: ${input.url}`;
  const html = brandedEmail({
    heading: "Your client said yes",
    bodyHtml:
      `<p>Your client accepted the <strong>${esc(what)}</strong> proposal from the link you shared.</p>` +
      `<p>tripOS has created the booking. Next, confirm hotels and transfers with your suppliers and send the client the payment details.</p>` +
      (input.trialUrl ? `<p>${esc(trialLine)}: <a href="${esc(input.trialUrl)}">start it in Billing</a>.</p>` : ""),
    cta: { label: "Open the trip", url: input.url },
  });
  return { subject, text, html };
}

/**
 * Emails the agency's active owners when a client accepts on the public link.
 * Best-effort: the caller must not fail the client's acceptance on an error.
 */
export async function notifyQuoteAccepted(input: {
  agencyId: string;
  tripId: string;
  destination: string;
  optionName: string | null;
}): Promise<void> {
  const owners = await prisma.membership.findMany({
    where: { agencyId: input.agencyId, role: "OWNER", suspendedAt: null },
    select: { user: { select: { email: true } } },
    take: 5,
  });
  const sub = await getOrCreateSubscription(input.agencyId);
  const mail = acceptanceEmail({
    destination: input.destination,
    optionName: input.optionName,
    url: `${appBase()}/trips/${input.tripId}`,
    trialUrl: trialEligible(sub) && billingReady() ? `${appBase()}/settings/billing` : null,
  });
  for (const o of owners) {
    if (o.user.email) await sendEmail({ to: o.user.email, ...mail });
  }
}
