import "server-only";
import { prisma } from "@/lib/prisma";
import { brandedEmail, esc, sendEmail } from "@/lib/email";

function appBase(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.AUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
}

/** Subject and body for the "your client said yes" email. Pure, for tests. */
export function acceptanceEmail(input: { destination: string; optionName: string | null; url: string }) {
  const what = input.optionName ? `${input.destination} (${input.optionName})` : input.destination;
  const subject = `Your client accepted the ${what} proposal`;
  const text =
    `Good news: your client accepted the ${what} proposal from the link you shared.\n\n` +
    `tripOS has created the booking. Next, confirm hotels and transfers with your suppliers and send the client the payment details.\n\n` +
    `Open the trip: ${input.url}`;
  const html = brandedEmail({
    heading: "Your client said yes",
    bodyHtml:
      `<p>Your client accepted the <strong>${esc(what)}</strong> proposal from the link you shared.</p>` +
      `<p>tripOS has created the booking. Next, confirm hotels and transfers with your suppliers and send the client the payment details.</p>`,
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
  const mail = acceptanceEmail({
    destination: input.destination,
    optionName: input.optionName,
    url: `${appBase()}/trips/${input.tripId}`,
  });
  for (const o of owners) {
    if (o.user.email) await sendEmail({ to: o.user.email, ...mail });
  }
}
