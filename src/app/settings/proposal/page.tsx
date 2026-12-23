import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { ProposalBrandingForm } from "@/components/settings/proposal-branding-form";
import { requireAgency } from "@/lib/session";
import { getAgencySettings } from "@/server/services/agency-settings";
import { COVER_STYLES } from "@/lib/proposal-branding";
import { isTemplateId } from "@/lib/templates";

export const dynamic = "force-dynamic";

type Cover = (typeof COVER_STYLES)[number];

function isCover(v: string | null | undefined): v is Cover {
  return !!v && (COVER_STYLES as readonly string[]).includes(v);
}

export default async function ProposalBrandingPage() {
  const { user } = await requireAgency();
  const canEdit = user.activeAgencyRole === "OWNER";
  const settings = await getAgencySettings();

  return (
    <PageShell>
      <div className="mb-6">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </Link>
      </div>

      <header className="mb-8">
        <p className="tc-eyebrow gold">Settings</p>
        <h1 className="tc-page-title mt-2.5">Proposal branding</h1>
        <p className="tc-page-sub max-w-2xl">
          Pick the design new proposals start in, set your colours, and decide
          which sections customers see. Your logo is stamped throughout — on the hero, every
          major section, and the closing — so your brand is what they remember.
        </p>
      </header>

      {!settings && !canEdit ? (
        <div className="rounded-lg border border-[var(--gold-line)] bg-gold-soft/40 p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 mt-0.5 text-gold-deep shrink-0" />
            <div className="flex-1">
              <p className="font-medium text-ink">No proposal design chosen yet</p>
              <p className="mt-1 text-sm text-muted">
                The agency owner picks the design and colours here. Proposals use the classic design until then.
              </p>
            </div>
          </div>
        </div>
      ) : (
        // A new agency can pick a design straight away: the first save stores
        // it with the signup name as the agency name (editable in Settings → Agency).
        <ProposalBrandingForm
          agencyName={settings ? settings.tradeName || settings.legalName : user.activeAgencyName}
          logoUrl={settings?.logoUrl ?? null}
          logoLightUrl={settings?.logoLightUrl ?? null}
          logoDarkUrl={settings?.logoDarkUrl ?? null}
          canEdit={canEdit}
          initial={{
            theme: isTemplateId(settings?.proposalTheme)
              ? settings!.proposalTheme
              : "classic",
            accentColor: settings?.proposalAccentColor ?? null,
            surfaceColor: settings?.proposalSurfaceColor ?? null,
            tintColor: settings?.proposalTintColor ?? null,
            coverStyle: isCover(settings?.proposalCoverStyle)
              ? settings!.proposalCoverStyle
              : "photo",
            showAtAGlance: settings?.proposalShowAtAGlance ?? true,
            showInclusions: settings?.proposalShowInclusions ?? true,
            showTerms: settings?.proposalShowTerms ?? true,
            tagline: settings?.proposalTagline ?? null,
            showContactStrip: settings?.proposalShowContactStrip ?? true,
            showRegisteredFooter: settings?.proposalShowRegisteredFooter ?? true,
            signatureNote: settings?.proposalSignatureNote ?? null,
            repeatLogo: settings?.proposalRepeatLogo ?? true,
          }}
        />
      )}
    </PageShell>
  );
}

export const metadata: Metadata = { title: "Proposal design" };
