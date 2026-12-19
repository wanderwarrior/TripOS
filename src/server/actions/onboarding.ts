"use server";

import { z } from "zod";
import { requireAgency } from "@/lib/session";
import { notifyAdmin } from "@/lib/notify";
import { rateLimit } from "@/lib/rate-limit";
import {
  MARKETS,
  SPECIALITIES,
  VOLUMES,
  type Speciality,
} from "@/lib/onboarding";

const answersSchema = z.object({
  market: z.enum(["domestic", "international", "both"]).nullable(),
  specialities: z
    .array(z.enum(SPECIALITIES.map((s) => s.id) as [Speciality, ...Speciality[]]))
    .max(SPECIALITIES.length),
  volume: z.enum(["lt20", "20to100", "100to500", "500plus"]).nullable(),
});

/**
 * Passes a new owner's three onboarding answers to the founder's signup
 * webhook (same channel as the signup ping), so support knows what the agency
 * sells. Nothing is stored. Best-effort: never blocks onboarding.
 */
export async function shareOnboardingAnswersAction(
  input: z.input<typeof answersSchema>
) {
  const parsed = answersSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const };
  const { agencyId, user } = await requireAgency();
  if (user.activeAgencyRole !== "OWNER") return { ok: false as const };
  if (!rateLimit(`onboarding-answers:${agencyId}`, 3, 24 * 60 * 60 * 1000).ok) {
    return { ok: false as const };
  }

  const a = parsed.data;
  const market = MARKETS.find((m) => m.id === a.market)?.label ?? "—";
  const specs =
    a.specialities
      .map((id) => SPECIALITIES.find((s) => s.id === id)?.label)
      .filter(Boolean)
      .join(", ") || "—";
  const volume = VOLUMES.find((v) => v.id === a.volume)?.label ?? "—";

  await notifyAdmin(
    `🧭 Onboarding · ${user.activeAgencyName}\nSells: ${market}\nMost: ${specs}\nEnquiries/month: ${volume}`
  );
  return { ok: true as const };
}
