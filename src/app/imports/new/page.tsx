import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/page-shell";
import { ImportUploader } from "@/components/imports/import-uploader";
import { prisma } from "@/lib/prisma";
import { can, requireAgency } from "@/lib/session";
import { genai } from "@/lib/ai";
import { getEffectivePlan, supplierImportUsage } from "@/server/services/subscription";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Import supplier quote" };

export default async function NewImportPage(props: { searchParams: Promise<{ tripId?: string; contactId?: string }> }) {
  const sp = await props.searchParams;
  const { agencyId, user } = await requireAgency();
  const [plan, usage] = await Promise.all([getEffectivePlan(agencyId), supplierImportUsage(agencyId)]);
  const trip = sp.tripId
    ? await prisma.trip.findFirst({ where: { id: sp.tripId, agencyId, deletedAt: null }, select: { id: true, destination: true } })
    : null;

  if (!can(user.activeAgencyRole, "trip:create")) {
    return (
      <PageShell>
        <p className="mx-auto max-w-md text-center text-muted">Your role can view proposals but not import supplier quotes. Ask the agency owner for staff access.</p>
      </PageShell>
    );
  }
  if (plan.locked && !usage.preview) {
    return (
      <PageShell>
        <section className="mx-auto max-w-lg rounded-2xl border bg-white p-8">
          <p className="tc-eyebrow gold">Supplier quotes</p>
          <h1 className="my-4 font-display text-3xl">Choose a plan to import quotes</h1>
          <p>Your earlier imports and proposals are saved.</p>
          <Link className="mt-6 inline-block rounded-lg bg-ink px-5 py-3 text-white" href="/settings/billing">Compare plans</Link>
        </section>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div className="mb-10 text-center">
        <p className="tc-eyebrow gold">{trip ? `Add to ${trip.destination}` : "From supplier quote"}</p>
        <h1 className="mt-4 font-display text-4xl text-ink md:text-5xl">Supplier PDF in. Your proposal out.</h1>
        <p className="mx-auto mt-3 max-w-lg text-base text-muted">
          Upload the DMC’s quote. We read the itinerary, hotels and prices, you check them side by side with the original, set your markup, and send it under your agency’s name.
        </p>
      </div>
      <ImportUploader
        tripId={trip?.id ?? null}
        contactId={sp.contactId ?? null}
        aiEnabled={!!genai}
        aiLeft={Math.max(0, usage.limit - usage.used)}
      />
      <p className="mt-8 text-center text-sm">
        <Link href="/imports" className="text-muted underline underline-offset-4 hover:text-ink">See earlier imports</Link>
      </p>
    </PageShell>
  );
}
