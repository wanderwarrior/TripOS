import type { Metadata } from "next";
import { Building2 } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { VendorFormDialog } from "@/components/vendors/vendor-form-dialog";
import { ImportVendorsDialog } from "@/components/vendors/import-vendors-dialog";
import { VendorList } from "@/components/vendors/vendor-list";
import { VendorStatTile } from "@/components/vendors/vendor-stat-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { PageGuide } from "@/components/ui/page-guide";
import { listVendors, getVendorStats } from "@/server/services/vendors";
import { requireAgency } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function VendorsPage() {
  const [vendors, stats, { user }] = await Promise.all([
    listVendors(),
    getVendorStats(),
    requireAgency(),
  ]);
  const canEdit = user.activeAgencyRole !== "VIEWER";

  const fmtINR = (n: number) =>
    "₹ " + Math.round(n).toLocaleString("en-IN");

  return (
    <PageShell>
      <header className="flex flex-wrap items-end justify-between gap-6 mb-7">
        <div>
          <p className="tc-eyebrow gold">Operations</p>
          <h1 className="tc-page-title mt-2.5">Vendors</h1>
          <p className="tc-page-sub">
            Hotels, transport, drivers, guides — your supplier roster.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && vendors.length > 0 && <ImportVendorsDialog />}
          {canEdit && <VendorFormDialog />}
        </div>
      </header>

      <PageGuide
        id="vendors"
        body={
          <>
            Your <strong>supplier directory</strong> — hotels, transport,
            guides, DMCs. Add vendors here once, then assign them to trips in
            the <strong>Operations</strong> tab to track confirmations,
            vouchers and payments.
          </>
        }
        cta={{ label: "Open Operations", href: "/operations" }}
      />

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <VendorStatTile label="Total" value={stats.total} />
        <VendorStatTile
          label="Active"
          value={stats.active}
          tone="success"
          hint={`${stats.total - stats.active} archived`}
        />
        <VendorStatTile
          label="Preferred"
          value={stats.preferred}
          tone="accent"
        />
        <VendorStatTile
          label="Pending payments"
          value={fmtINR(stats.pendingPayments)}
          tone={stats.pendingPayments > 0 ? "danger" : "default"}
          hint="Across open assignments"
        />
      </section>

      {vendors.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="Build your supplier roster"
          body="Hotels, drivers, guides, DMCs — anyone you book on behalf of travelers. Add them one by one, or bring your supplier list over from Excel or Google Sheets. Mark your favourites preferred and they'll surface first when assigning."
          action={
            canEdit ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <VendorFormDialog />
                <ImportVendorsDialog />
              </div>
            ) : undefined
          }
          hint="You can also add a vendor mid-trip from the Operations tab"
        />
      ) : (
        <VendorList vendors={vendors} />
      )}
    </PageShell>
  );
}

export const metadata: Metadata = { title: "Vendors" };
