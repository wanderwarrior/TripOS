"use server";

import { TEMPLATE_IDS } from "@/lib/templates";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertCan } from "@/lib/session";
import {
  getAgencySettings,
  upsertAgencySettings,
} from "@/server/services/agency-settings";
import { COVER_STYLES } from "@/lib/proposal-branding";

const optStr = (max: number) =>
  z
    .string()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.trim() ? v.trim() : null));

// Reasonably permissive hex — allows #fff / #ffffff / #ffffffff.
const hexColor = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "Use a hex colour like #C8A96A")
  .optional()
  .nullable()
  .transform((v) => (v && v.trim() ? v.trim() : null));

const schema = z.object({
  theme: z.enum(TEMPLATE_IDS).default("classic"),
  accentColor: hexColor,
  surfaceColor: hexColor,
  tintColor: hexColor,
  coverStyle: z.enum(COVER_STYLES).default("photo"),
  showAtAGlance: z.boolean().default(true),
  showInclusions: z.boolean().default(true),
  showTerms: z.boolean().default(true),
  tagline: optStr(80),
  showContactStrip: z.boolean().default(true),
  showRegisteredFooter: z.boolean().default(true),
  signatureNote: optStr(400),
  repeatLogo: z.boolean().default(true),
});

export type ProposalBrandingInput = z.input<typeof schema>;

export async function saveProposalBrandingAction(input: ProposalBrandingInput) {
  const data = schema.parse(input);
  const user = await assertCan("agency:settings");

  // Branding sits on AgencySettings, which needs a legal name. A new agency
  // starts from its signup name (editable in Settings → Agency), as the logo
  // shortcut does, rather than being sent off to fill in GST details first.
  const existing = await getAgencySettings();

  await upsertAgencySettings({
    legalName: existing?.legalName ?? user.activeAgencyName,
    proposalTheme: data.theme,
    proposalAccentColor: data.accentColor,
    proposalSurfaceColor: data.surfaceColor,
    proposalTintColor: data.tintColor,
    proposalCoverStyle: data.coverStyle,
    proposalShowAtAGlance: data.showAtAGlance,
    proposalShowInclusions: data.showInclusions,
    proposalShowTerms: data.showTerms,
    proposalTagline: data.tagline,
    proposalShowContactStrip: data.showContactStrip,
    proposalShowRegisteredFooter: data.showRegisteredFooter,
    proposalSignatureNote: data.signatureNote,
    proposalRepeatLogo: data.repeatLogo,
  });

  revalidatePath("/settings/proposal");
  // Every proposal page reads these — bust them so the next preview is fresh.
  revalidatePath("/trips", "layout");
  revalidatePath("/share", "layout");

  return { ok: true as const };
}
