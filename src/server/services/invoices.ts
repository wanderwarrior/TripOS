import "server-only";
import { sellingWeights } from "@/types";
import type {
  Invoice,
  InvoiceTaxScheme,
  Prisma,
  TaxableBasis,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { allocateNextInvoiceNumber } from "@/server/services/invoice-numbering";
import {
  computeInvoiceTaxes,
  type TaxComputationLineInput,
} from "@/server/services/invoice-tax";
import { STATE_NAME_BY_CODE, amountInWordsINR, gstinStateCode } from "@/lib/gst";
import { isOverseasDestination } from "@/lib/destination-region";
import { OVERSEAS_TCS_PCT } from "@/lib/proposal-taxes";

export type DraftInvoiceLine = {
  description: string;
  sacCode?: string;
  quantity?: number;
  unitPrice: number;
  cost?: number | null;
  position?: number;
};

/**
 * Distribute a booking's selling total across its quote line items, pro-rata
 * to each item's cost — so the marked-up price is spread invisibly across the
 * lines (no separate "markup" figure) and the lines sum *exactly* to the
 * selling total. Each line keeps its true `cost` for the operator margin view.
 */
function sellingLinesFromQuote(
  items: { category: string; label: string; cost: number; markupPct?: number | null }[],
  sellingTotal: number,
  defaultSacCode: string,
  quoteMarkupPct = 0
): DraftInvoiceLine[] {
  const selling = Math.round(sellingTotal);
  // Same weights as the proposal (cost grossed up by each line's markup), so
  // an item-wise markup lands on the line that carries it.
  const weights = sellingWeights(
    items.map((it, i) => ({ id: String(i), category: "Other" as const, label: it.label, cost: it.cost, markupPct: it.markupPct })),
    quoteMarkupPct
  );
  const totalWeight = weights.reduce((s, w) => s + w, 0);
  const shares = items.map((_, i) =>
    totalWeight > 0
      ? Math.round((weights[i] / totalWeight) * selling)
      : Math.round(selling / items.length)
  );
  // Absorb the rounding residual into the largest line so the lines tie out
  // to the selling total to the rupee.
  const summed = shares.reduce((a, b) => a + b, 0);
  const residual = selling - summed;
  if (residual !== 0 && shares.length > 0) {
    let maxIdx = 0;
    for (let i = 1; i < shares.length; i++) {
      if (shares[i] > shares[maxIdx]) maxIdx = i;
    }
    shares[maxIdx] += residual;
  }
  return items.map((it, i) => ({
    description: `${it.category} — ${it.label}`,
    sacCode: defaultSacCode,
    quantity: 1,
    unitPrice: shares[i],
    cost: it.cost,
    position: i,
  }));
}

export type CreateDraftInvoiceInput = {
  bookingId: string;
  lines?: DraftInvoiceLine[]; // if omitted, derived from the booking's quote
  scheme?: InvoiceTaxScheme;
  basis?: TaxableBasis;
  placeOfSupplyState?: string | null;
  placeOfSupplyStateCode?: string | null;
  invoiceDate?: Date;
};

/**
 * Builds (or rebuilds) a DRAFT invoice for a booking, snapshotting the
 * supplier and recipient, deriving line items from the booking's accepted
 * quote when none are supplied, and computing taxes.
 *
 * Idempotent: if a DRAFT already exists, it's updated in place. ISSUED /
 * CANCELLED invoices are left alone — recreate via Phase B's "create new"
 * flow if needed.
 */
export async function createOrRefreshDraftInvoice(
  input: CreateDraftInvoiceInput
): Promise<Invoice> {
  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    include: {
      trip: {
        include: {
          contact: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              gstin: true,
              billingName: true,
              billingAddress: true,
              billingCity: true,
              billingState: true,
              billingStateCode: true,
              billingPincode: true,
            },
          },
        },
      },
      quote: { include: { items: true } },
    },
  });
  if (!booking) throw new Error("Booking not found");

  const settings = await prisma.agencySettings.findUnique({
    where: { agencyId: booking.trip.agencyId },
  });
  if (!settings) {
    throw new Error(
      "Agency settings not configured. Open Settings → Agency to add your GSTIN before issuing invoices."
    );
  }

  // Resolve config with sensible fallbacks. Without a GSTIN the agency can't
  // charge GST: the invoice carries none, exactly like the proposal did.
  const scheme = settings.gstin?.trim()
    ? input.scheme ?? settings.defaultTaxScheme
    : "EXEMPT";
  const basis = input.basis ?? settings.defaultTaxableBasis;
  // Place of supply (IGST Act s.12(2)): a GST-registered client's state, else
  // the client's billing state when on record, else the agency's default /
  // own state. It decides CGST+SGST vs IGST.
  const contact = booking.trip.contact;
  const clientStateCode =
    contact?.billingStateCode?.trim() || gstinStateCode(contact?.gstin) || null;
  const clientState = clientStateCode
    ? contact?.billingStateCode?.trim() === clientStateCode && contact?.billingState?.trim()
      ? contact.billingState.trim()
      : STATE_NAME_BY_CODE[clientStateCode] ?? null
    : null;
  const placeOfSupplyStateCode =
    input.placeOfSupplyStateCode ??
    clientStateCode ??
    settings.defaultPlaceOfSupplyStateCode ??
    settings.stateCode ??
    null;
  const placeOfSupplyState =
    input.placeOfSupplyState ??
    (clientStateCode ? clientState : null) ??
    (settings.defaultPlaceOfSupplyStateCode
      ? settings.defaultPlaceOfSupplyState ?? STATE_NAME_BY_CODE[settings.defaultPlaceOfSupplyStateCode] ?? null
      : null) ??
    settings.defaultPlaceOfSupplyState ??
    settings.state ??
    null;

  // TCS (income tax, s.206C(1G)) on an overseas tour package: collected from
  // the client on top of the invoice value, at the rate the proposal showed.
  // Frozen on the invoice so a later edit to the trip can't change it.
  const packageLike =
    booking.quote.items.length === 0 || booking.quote.items.some((i) => i.category !== "Flights");
  const tcsPct = isOverseasDestination(booking.trip.destination) && packageLike ? OVERSEAS_TCS_PCT : null;

  // Derive lines: explicit override → quote items → single-line fallback.
  //
  // The CLIENT invoice must bill the *selling* price (cost + markup). The
  // booking total already carries the quote's markup + discount, so we
  // distribute it across the quote's line items pro-rata to each item's
  // cost. The markup is thereby baked into every unitPrice and never appears
  // as its own figure — invisible to the client. Each line still records its
  // true `cost`, which powers the operator-only margin view (and the
  // margin-scheme tax). This mirrors buildProposalPricing's pro-rata so the
  // invoice total matches the proposal the client accepted.
  const lines: DraftInvoiceLine[] =
    input.lines && input.lines.length > 0
      ? input.lines
      : booking.quote.items.length > 0
        ? sellingLinesFromQuote(
            [...booking.quote.items].sort((x, y) => x.position - y.position),
            booking.totalAmount,
            settings.defaultSacCode,
            booking.quote.markupPct
          )
        : [
            {
              description: `Travel package — ${booking.trip.destination}`,
              sacCode: settings.defaultSacCode,
              quantity: 1,
              unitPrice: booking.totalAmount,
              cost: null,
              position: 0,
            },
          ];

  // Compute taxes with the dedicated service
  const taxInput: TaxComputationLineInput[] = lines.map((l) => ({
    description: l.description,
    sacCode: l.sacCode ?? settings.defaultSacCode,
    quantity: l.quantity ?? 1,
    unitPrice: l.unitPrice,
    cost: l.cost ?? null,
  }));
  const computed = computeInvoiceTaxes({
    scheme,
    basis,
    supplierStateCode: settings.stateCode,
    placeOfSupplyStateCode,
    lines: taxInput,
  });

  // Snapshots — frozen onto the invoice so historical reads remain correct
  const supplierSnapshot = {
    legalName: settings.legalName,
    tradeName: settings.tradeName,
    gstin: settings.gstin,
    pan: settings.pan,
    address: {
      line1: settings.addressLine1,
      line2: settings.addressLine2,
      city: settings.city,
      state: settings.state,
      stateCode: settings.stateCode,
      pincode: settings.pincode,
      country: settings.country,
    },
    contact: {
      phone: settings.phone,
      email: settings.email,
      website: settings.website,
    },
    signatory: {
      name: settings.authorizedSignatory,
      designation: settings.signatoryDesignation,
    },
    bank: {
      name: settings.bankName,
      accountNumber: settings.bankAccountNumber,
      ifsc: settings.bankIfscCode,
      holder: settings.bankAccountHolder,
    },
    invoiceTerms: settings.invoiceTerms,
    invoiceNotes: settings.invoiceNotes,
  };

  const recipientSnapshot = {
    contactId: contact?.id ?? null,
    name: contact?.billingName?.trim() || contact?.name || "Walk-in customer",
    gstin: contact?.gstin ?? null,
    email: contact?.email ?? null,
    phone: contact?.phone ?? null,
    address: {
      line1: contact?.billingAddress ?? null,
      city: contact?.billingCity ?? null,
      state: contact?.billingState ?? placeOfSupplyState,
      stateCode: contact?.billingStateCode ?? placeOfSupplyStateCode,
      pincode: contact?.billingPincode ?? null,
    },
    tcsPct,
  };

  const data: Prisma.InvoiceUncheckedCreateInput = {
    agencyId: booking.trip.agencyId,
    bookingId: booking.id,
    status: "DRAFT",
    invoiceDate: input.invoiceDate ?? new Date(),
    taxScheme: scheme,
    taxRatePct: computed.taxRatePct,
    taxableBasis: basis,
    placeOfSupplyState: placeOfSupplyState,
    placeOfSupplyStateCode: placeOfSupplyStateCode,
    supplierSnapshot: supplierSnapshot as never,
    recipientSnapshot: recipientSnapshot as never,
    subtotal: computed.subtotal,
    cgstAmount: computed.cgstAmount,
    sgstAmount: computed.sgstAmount,
    igstAmount: computed.igstAmount,
    taxTotal: computed.taxTotal,
    roundOff: computed.roundOff,
    grandTotal: computed.grandTotal,
    amountInWords: amountInWordsINR(computed.grandTotal),
    items: {
      create: computed.lines.map((l, i) => ({
        position: lines[i]?.position ?? i,
        description: l.description,
        sacCode: l.sacCode,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        cost: l.cost ?? null,
        taxableValue: l.taxableValue,
        taxRatePct: l.taxRatePct,
        cgstAmount: l.cgstAmount,
        sgstAmount: l.sgstAmount,
        igstAmount: l.igstAmount,
      })),
    },
  };

  // Upsert keyed by bookingId (1:1)
  const existing = await prisma.invoice.findUnique({
    where: { bookingId: booking.id },
  });

  if (!existing) {
    return prisma.invoice.create({ data });
  }
  if (existing.status === "CANCELLED" && !existing.invoiceNumber) {
    // A discarded draft never had a number: replace it with a fresh draft.
    return prisma.$transaction(async (tx) => {
      await tx.invoice.delete({ where: { id: existing.id } });
      return tx.invoice.create({ data });
    });
  }
  if (existing.status === "ISSUED") {
    throw new Error(
      `Invoice ${existing.invoiceNumber} is already issued for this booking. Open it from the booking.`
    );
  }
  if (existing.status === "CANCELLED") {
    throw new Error(
      `Invoice ${existing.invoiceNumber} for this booking was cancelled. A replacement invoice for the same booking isn't supported yet: please contact support.`
    );
  }

  // Replace items + reset totals
  return prisma.$transaction(async (tx) => {
    await lockDraft(tx, existing.id);
    await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
    return tx.invoice.update({
      where: { id: existing.id },
      data: {
        invoiceDate: data.invoiceDate,
        taxScheme: data.taxScheme,
        taxRatePct: data.taxRatePct,
        taxableBasis: data.taxableBasis,
        placeOfSupplyState: data.placeOfSupplyState,
        placeOfSupplyStateCode: data.placeOfSupplyStateCode,
        supplierSnapshot: data.supplierSnapshot,
        recipientSnapshot: data.recipientSnapshot,
        subtotal: data.subtotal,
        cgstAmount: data.cgstAmount,
        sgstAmount: data.sgstAmount,
        igstAmount: data.igstAmount,
        taxTotal: data.taxTotal,
        roundOff: data.roundOff,
        grandTotal: data.grandTotal,
        amountInWords: data.amountInWords,
        items: data.items,
      },
    });
  });
}

/** Lock the invoice row and make sure it is still a draft before editing it. */
async function lockDraft(tx: Prisma.TransactionClient, invoiceId: string) {
  const rows = await tx.$queryRaw<{ status: string }[]>`
    SELECT "status"::text AS status FROM "Invoice" WHERE "id" = ${invoiceId} FOR UPDATE`;
  if (rows[0]?.status !== "DRAFT") {
    throw new Error("This invoice is no longer a draft. Reload to see it.");
  }
}

export type UpdateDraftInvoiceInput = {
  invoiceId: string;
  scheme?: InvoiceTaxScheme;
  basis?: TaxableBasis;
  placeOfSupplyState?: string | null;
  placeOfSupplyStateCode?: string | null;
  invoiceDate?: Date;
  /** Provide to replace all line items. Omit to keep existing items but recompute taxes. */
  lines?: DraftInvoiceLine[];
};

/**
 * Edit a DRAFT invoice. Recomputes taxes via the dedicated tax service and
 * refreshes denormalized totals. Throws if invoice is not DRAFT — once
 * ISSUED the document is immutable per GST law.
 */
export async function updateDraftInvoice(
  input: UpdateDraftInvoiceInput
): Promise<Invoice> {
  const existing = await prisma.invoice.findUnique({
    where: { id: input.invoiceId },
    include: { items: { orderBy: { position: "asc" } } },
  });
  if (!existing) throw new Error("Invoice not found");
  if (existing.status !== "DRAFT") {
    throw new Error(
      `Invoice is ${existing.status} and cannot be edited. Cancel it and create a new draft.`
    );
  }

  const settings = await prisma.agencySettings.findUnique({
    where: { agencyId: existing.agencyId },
  });
  if (!settings) throw new Error("Agency settings missing");

  const scheme = input.scheme ?? existing.taxScheme;
  const basis = input.basis ?? existing.taxableBasis;
  if (scheme !== "EXEMPT" && !settings.gstin?.trim()) {
    throw new Error(NO_GSTIN_MESSAGE);
  }
  const placeOfSupplyState =
    input.placeOfSupplyState !== undefined
      ? input.placeOfSupplyState
      : existing.placeOfSupplyState;
  const placeOfSupplyStateCode =
    input.placeOfSupplyStateCode !== undefined
      ? input.placeOfSupplyStateCode
      : existing.placeOfSupplyStateCode;

  // Reuse provided lines, otherwise mirror existing items (preserves manual edits)
  const baseLines: DraftInvoiceLine[] =
    input.lines && input.lines.length > 0
      ? input.lines
      : existing.items.map((it) => ({
          description: it.description,
          sacCode: it.sacCode,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          cost: it.cost,
          position: it.position,
        }));

  const taxInput: TaxComputationLineInput[] = baseLines.map((l) => ({
    description: l.description,
    sacCode: l.sacCode ?? settings.defaultSacCode,
    quantity: l.quantity ?? 1,
    unitPrice: l.unitPrice,
    cost: l.cost ?? null,
  }));
  const computed = computeInvoiceTaxes({
    scheme,
    basis,
    supplierStateCode: settings.stateCode,
    placeOfSupplyStateCode,
    lines: taxInput,
  });

  return prisma.$transaction(async (tx) => {
    await lockDraft(tx, existing.id);
    await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
    return tx.invoice.update({
      where: { id: existing.id },
      data: {
        invoiceDate: input.invoiceDate ?? existing.invoiceDate,
        taxScheme: scheme,
        taxRatePct: computed.taxRatePct,
        taxableBasis: basis,
        placeOfSupplyState,
        placeOfSupplyStateCode,
        subtotal: computed.subtotal,
        cgstAmount: computed.cgstAmount,
        sgstAmount: computed.sgstAmount,
        igstAmount: computed.igstAmount,
        taxTotal: computed.taxTotal,
        roundOff: computed.roundOff,
        grandTotal: computed.grandTotal,
        amountInWords: amountInWordsINR(computed.grandTotal),
        items: {
          create: computed.lines.map((l, i) => ({
            position: baseLines[i]?.position ?? i,
            description: l.description,
            sacCode: l.sacCode,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            cost: l.cost ?? null,
            taxableValue: l.taxableValue,
            taxRatePct: l.taxRatePct,
            cgstAmount: l.cgstAmount,
            sgstAmount: l.sgstAmount,
            igstAmount: l.igstAmount,
          })),
        },
      },
    });
  });
}

export const NO_GSTIN_MESSAGE =
  "Add your GSTIN in Settings → Agency before charging GST. Without one, invoice as Exempt (no GST).";

/**
 * Locks an invoice with the next sequential number for its FY. Becomes
 * immutable thereafter — `updateDraftInvoice` will throw on ISSUED docs.
 */
export async function issueInvoice(invoiceId: string): Promise<Invoice> {
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id: invoiceId },
    });
    if (!invoice) throw new Error("Invoice not found");
    if (invoice.status !== "DRAFT") {
      throw new Error(`Invoice is ${invoice.status} — only DRAFT can be issued`);
    }

    const settings = await tx.agencySettings.findUnique({
      where: { agencyId: invoice.agencyId },
      select: { invoicePrefix: true, gstin: true },
    });
    if (!settings) {
      throw new Error("Agency settings missing — cannot allocate a number");
    }
    if (invoice.taxRatePct > 0 && !settings.gstin?.trim()) {
      throw new Error(NO_GSTIN_MESSAGE);
    }

    // Claim the draft first. A second click (or tab) issuing the same draft
    // waits on this row lock and then finds it no longer DRAFT, so it can't
    // take a second number and leave a gap in the series.
    const claimed = await tx.invoice.updateMany({
      where: { id: invoiceId, status: "DRAFT" },
      data: { status: "ISSUED" },
    });
    if (claimed.count !== 1) {
      throw new Error("This invoice was already issued.");
    }

    const issueDate = new Date();
    const allocated = await allocateNextInvoiceNumber(tx, {
      agencyId: invoice.agencyId,
      prefix: settings.invoicePrefix,
      issueDate,
    });

    return tx.invoice.update({
      where: { id: invoiceId },
      data: {
        status: "ISSUED",
        issuedAt: issueDate,
        // The invoice is dated the day it's issued, so dates follow the
        // number series and the date's FY matches the number's.
        invoiceDate: issueDate,
        invoiceNumber: allocated.invoiceNumber,
        invoiceFy: allocated.fiscalYear,
        invoiceSequence: allocated.sequence,
      },
    });
  });
}

/**
 * Cancel an issued invoice (it keeps its number, as GST requires), or discard
 * a draft. A draft has no number, so it is deleted: the booking can then get
 * a fresh draft. Returns null when a draft was discarded.
 */
export async function cancelInvoice(
  invoiceId: string,
  reason: string
): Promise<Invoice | null> {
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.status === "CANCELLED") return invoice;
  if (invoice.status === "DRAFT") {
    // Only a draft that is still a draft: never delete one being issued.
    const removed = await prisma.invoice.deleteMany({
      where: { id: invoiceId, status: "DRAFT" },
    });
    if (removed.count === 1) return null;
    throw new Error("This invoice was issued meanwhile. Reload and try again.");
  }
  return prisma.invoice.update({
    where: { id: invoiceId },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancelReason: reason.trim(),
    },
  });
}

export async function getInvoiceById(id: string) {
  return prisma.invoice.findUnique({
    where: { id },
    include: {
      items: { orderBy: { position: "asc" } },
      booking: {
        include: {
          trip: {
            select: {
              id: true,
              destination: true,
              days: true,
              startDate: true,
              contact: { select: { id: true, name: true, phone: true } },
            },
          },
        },
      },
    },
  });
}
