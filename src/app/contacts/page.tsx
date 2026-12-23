import type { Metadata } from "next";
import Link from "next/link";
import { dueContacts } from "@/lib/due-contacts";
import { Sparkles, Users } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { LeadKanban, type KanbanLead } from "@/components/crm/contact-kanban";
import { LeadsTable, type LeadRow } from "@/components/crm/contacts-table";
import { NewLeadDialog } from "@/components/crm/contact-form-dialog";
import { ImportContactsDialog } from "@/components/crm/import-contacts-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { PageGuide } from "@/components/ui/page-guide";
import { ViewToggle } from "@/components/ui/view-toggle";
import { getWhatsappStatsForEntities } from "@/server/services/whatsapp";
import { prisma } from "@/lib/prisma";
import { listAgencyMembers, requireAgency } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LeadsPage(
  props: {
    searchParams: Promise<{ view?: string; due?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const { agencyId, user } = await requireAgency();
  const view = searchParams.view === "table" ? "table" : "board";
  const canEdit = user.activeAgencyRole !== "VIEWER";

  const [leads, members] = await Promise.all([
    prisma.contact.findMany({
      where: searchParams.due === "1" ? dueContacts(agencyId) : { agencyId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        destination: true,
        source: true,
        budget: true,
        adults: true,
        travelStartDate: true,
        nextFollowUpAt: true,
        status: true,
        createdAt: true,
        ownerId: true,
        owner: { select: { name: true } },
      },
    }),
    listAgencyMembers(agencyId),
  ]);

  const waStats = await getWhatsappStatsForEntities({
    agencyId,
    scope: "contactId",
    ids: leads.map((l) => l.id),
  });

  const waFor = (id: string) => {
    const w = waStats.get(id);
    return w
      ? {
          count: w.count,
          unreadInbound: w.unreadInbound,
          lastDirection: w.lastDirection,
        }
      : null;
  };

  const kanbanLeads: KanbanLead[] = leads.map((l) => ({
    id: l.id,
    name: l.name,
    destination: l.destination,
    source: l.source,
    budget: l.budget,
    adults: l.adults,
    travelStartDate: l.travelStartDate,
    nextFollowUpAt: l.nextFollowUpAt,
    status: l.status,
    wa: waFor(l.id),
  }));

  const tableLeads: LeadRow[] = leads.map((l) => ({
    id: l.id,
    name: l.name,
    destination: l.destination,
    source: l.source,
    status: l.status,
    budget: l.budget,
    adults: l.adults,
    travelStartDate: l.travelStartDate,
    nextFollowUpAt: l.nextFollowUpAt,
    ownerId: l.ownerId,
    ownerName: l.owner?.name ?? null,
    createdAt: l.createdAt,
    wa: waFor(l.id),
  }));

  return (
    <PageShell>
      <header className="flex flex-wrap items-end justify-between gap-4 mb-7">
        <div>
          <p className="tc-eyebrow gold">
            <Users className="h-[13px] w-[13px]" />
            Pipeline
          </p>
          <h1 className="tc-page-title mt-2.5">{searchParams.due === "1" ? "Contact reminders due" : "Contacts"}</h1>
          {searchParams.due === "1" && <Link href="/contacts" className="underline">Show all contacts</Link>}
          <p className="tc-page-sub">
            {!canEdit ? "Read-only access. Open a contact to see its details." : view === "board"
              ? "Drag a card across columns to move it through your pipeline."
              : "Sort and scan your whole pipeline — click a row to open."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {leads.length > 0 ? (
            <ViewToggle
              defaultValue="board"
              options={[
                { value: "board", label: "Board", icon: "grid" },
                { value: "table", label: "Table", icon: "table" },
              ]}
            />
          ) : null}
          {canEdit && leads.length > 0 && <ImportContactsDialog />}
          {canEdit && <NewLeadDialog />}
        </div>
      </header>

      {canEdit && <PageGuide
        id="contacts"
        eyebrow="Start here"
        body={
          <>
            This is step one of the funnel. Capture every inquiry as a{" "}
            <strong>contact</strong>, then move it across the pipeline:{" "}
            New → Contacted → Quoted → Won. Start a trip from the contact to
            quote them; once they book they move to Won and appear under
            Customers.
          </>
        }
      />}

      {leads.length === 0 && !canEdit ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title={searchParams.due === "1" ? "No contact reminders due" : "No contacts yet"}
          body="Contacts shared by your agency will appear here."
        />
      ) : leads.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title={searchParams.due === "1" ? "No contact reminders due" : "Your pipeline starts here"}
          body={searchParams.due === "1" ? "No open contacts have reminders due through today." : "Capture your first inquiry — Instagram DM, walk-in, referral, anywhere — or bring your existing client list over from Excel or Google Sheets."}
          action={
            searchParams.due === "1" ? undefined : (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <NewLeadDialog />
                <ImportContactsDialog />
              </div>
            )
          }
          hint={
            searchParams.due === "1" ? undefined : (
              <Link href="/help/add-and-manage-contacts" className="underline underline-offset-2 hover:text-ink">
                How contacts work
              </Link>
            )
          }
        />
      ) : view === "table" ? (
        <LeadsTable
          leads={tableLeads}
          members={members.map((m) => ({ id: m.id, name: m.name }))}
          canEdit={canEdit}
        />
      ) : (
        <LeadKanban leads={kanbanLeads} canEdit={canEdit} />
      )}
    </PageShell>
  );
}

export const metadata: Metadata = { title: "Contacts" };
