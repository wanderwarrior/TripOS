import type { Metadata } from "next";
import { getOrCreateSubscription, getEffectivePlan, isPreview, supplierImportUsage } from "@/server/services/subscription";
import { genai } from "@/lib/ai";
import Link from "next/link";
import { TRIAL_MANDATE_DAYS } from "@/lib/plans";
import { PageShell } from "@/components/page-shell";
import { NewTripTabs } from "@/components/new-trip-tabs";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/session";
import { toDateInputValue } from "@/lib/utils";

export const dynamic = "force-dynamic";

function daysBetween(start: Date | null, end: Date | null) {
  if (!start || !end) return null;
  const ms = end.getTime() - start.getTime();
  if (ms <= 0) return null;
  return Math.max(1, Math.round(ms / (1000 * 60 * 60 * 24)));
}

export default async function NewTripPage(
  props: {
    searchParams: Promise<{ contactId?: string; from?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const { agencyId } = await requireAgency();
  const sub = await getOrCreateSubscription(agencyId);
  const preview = isPreview(sub);
  if ((await getEffectivePlan(agencyId)).locked && (!preview || sub.previewUsedAt)) {
    const saved = await prisma.trip.findFirst({ where: { agencyId, deletedAt: null }, orderBy: { createdAt: "desc" } });
    return <PageShell><section className="tc-card mx-auto max-w-lg p-8">
      <p className="tc-eyebrow gold">Agency workspace</p>
      <h1 className="font-display text-3xl text-ink my-4">{preview ? "Ready for your next trip?" : saved ? "Your work is saved" : "Ready for another trip?"}</h1>
      <p className="text-sm text-ink-2">{preview
        ? `Your first proposal was free. Start your ${TRIAL_MANDATE_DAYS}-day free trial for more trips: ₹0 today, cancel anytime.`
        : "Choose a plan for more itineraries, branded PDFs and client links."}</p>
      <Link className="tc-btn tc-btn-primary mt-6" href="/settings/billing">{preview ? `Start ${TRIAL_MANDATE_DAYS}-day free trial` : "Compare plans"}</Link>
      {saved && <Link className="block mt-4 text-sm text-ink underline" href={`/trips/${saved.id}`}>Open {saved.destination}</Link>}
    </section></PageShell>;
  }
  const importUsage = await supplierImportUsage(agencyId);
  let prefill = undefined;

  if (searchParams.contactId) {
    const contact = await prisma.contact.findFirst({
      where: { id: searchParams.contactId, agencyId, deletedAt: null },
      select: {
        id: true,
        name: true,
        destination: true,
        travelStartDate: true,
        travelEndDate: true,
        adults: true,
        budget: true,
        notes: true,
      },
    });
    if (contact) {
      prefill = {
        contactId: contact.id,
        leadName: contact.name,
        destination: contact.destination,
        startDate: contact.travelStartDate
          ? toDateInputValue(contact.travelStartDate)
          : null,
        days: daysBetween(contact.travelStartDate, contact.travelEndDate),
        travelers: contact.adults,
        budget: contact.budget,
        notes: contact.notes,
      };
    }
  }

  return (
    <PageShell>
      <div className="text-center mb-12">
        <p className="tc-eyebrow gold">New trip</p>
        <h1 className="mt-4 font-display text-4xl md:text-5xl text-ink">
          A few details, then we craft.
        </h1>
        <p className="mt-3 text-base text-muted max-w-md mx-auto">
          Walk through the wizard for a fresh idea, paste a detailed brief,
          or start from a supplier’s quote.
        </p>
      </div>
      {preview && <p className="mb-5 text-center text-sm text-muted">Your first proposal is free: build it, add your price and send it to your client. For more trips, start a 7-day free trial.</p>}
      <NewTripTabs
        prefill={prefill}
        supplierImport={{ aiEnabled: !!genai, aiLeft: Math.max(0, importUsage.limit - importUsage.used) }}
        initialTab={searchParams.from === "supplier" ? "supplier" : "wizard"}
      />
    </PageShell>
  );
}

export const metadata: Metadata = { title: "New trip" };
