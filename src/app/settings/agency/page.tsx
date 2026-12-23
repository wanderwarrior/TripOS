import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { AgencySettingsForm } from "@/components/settings/agency-settings-form";
import { OneTimeHint } from "@/components/ui/one-time-hint";
import { getAgencySettings } from "@/server/services/agency-settings";
import { requireAgency } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { suggestInvoicePrefix } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AgencySettingsPage() {
  const [{ user, agencyId }, existing] = await Promise.all([requireAgency(), getAgencySettings()]);
  // Contact details clients see on proposals: start from what signup collected.
  const signupPhone = (
    await prisma.agency.findUnique({ where: { id: agencyId }, select: { requestPhone: true } })
  )?.requestPhone;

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
        <h1 className="tc-page-title mt-2.5">Agency</h1>
        <p className="tc-page-sub max-w-2xl">
          Your agency&apos;s name, logo and contact details appear on every
          proposal you send. GSTIN, address and bank details are only needed
          once you issue GST invoices; each invoice keeps the details it was
          issued with.
        </p>
      </header>

      <OneTimeHint
        id="agency-settings-intro"
        title="No GSTIN? You can still send proposals"
        variant="accent"
        className="mb-6"
      >
        Add your GSTIN and a default GST scheme when you start issuing GST
        invoices (5% without ITC is the most common for tour packages). You
        can change the scheme on each invoice.
      </OneTimeHint>

      {!existing ? (
        <div className="mb-6 rounded-lg border border-[var(--gold-line)] bg-gold-soft/40 p-4 text-sm text-gold-deep inline-flex items-start gap-3">
          <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0" />
          <span>
            <span className="font-medium">Check your agency name and press Save.</span>{" "}
            Add your logo so clients see your brand. GSTIN can wait until you
            issue GST invoices.
          </span>
        </div>
      ) : null}

      <AgencySettingsForm
        initial={
          existing
            ? {
                legalName: existing.legalName,
                tradeName: existing.tradeName,
                gstin: existing.gstin,
                pan: existing.pan,
                logoUrl: existing.logoUrl,
                logoLightUrl: existing.logoLightUrl,
                logoDarkUrl: existing.logoDarkUrl,
                addressLine1: existing.addressLine1,
                addressLine2: existing.addressLine2,
                city: existing.city,
                state: existing.state,
                stateCode: existing.stateCode,
                pincode: existing.pincode,
                country: existing.country,
                phone: existing.phone ?? signupPhone ?? null,
                email: existing.email ?? user.email,
                website: existing.website,
                authorizedSignatory: existing.authorizedSignatory,
                signatoryDesignation: existing.signatoryDesignation,
                invoicePrefix: existing.invoicePrefix,
                defaultTaxScheme: existing.defaultTaxScheme,
                defaultTaxableBasis: existing.defaultTaxableBasis,
                defaultSacCode: existing.defaultSacCode,
                defaultPlaceOfSupplyState: existing.defaultPlaceOfSupplyState,
                defaultPlaceOfSupplyStateCode:
                  existing.defaultPlaceOfSupplyStateCode,
                bankName: existing.bankName,
                bankAccountNumber: existing.bankAccountNumber,
                bankIfscCode: existing.bankIfscCode,
                bankAccountHolder: existing.bankAccountHolder,
                invoiceTerms: existing.invoiceTerms,
                invoiceNotes: existing.invoiceNotes,
                eInvoiceEnabled: existing.eInvoiceEnabled,
                eWayBillEnabled: existing.eWayBillEnabled,
              }
            : // New agency: start from the name given at signup. The owner reviews
              // and saves it; nothing is created until they do.
              {
                legalName: user.activeAgencyName,
                invoicePrefix: suggestInvoicePrefix(user.activeAgencyName),
                phone: signupPhone ?? null,
                email: user.email,
              }
        }
        isNew={!existing}
      />
    </PageShell>
  );
}

export const metadata: Metadata = { title: "Agency settings" };
