"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertCan } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { siteUrl } from "@/lib/structured-data";
import { actionError } from "@/lib/action-error";
import {
  createOrRefreshDraftInvoice,
  issueInvoice,
  cancelInvoice,
  updateDraftInvoice,
} from "@/server/services/invoices";
import { invoiceTcs, snapshotTcsPct } from "@/lib/proposal-taxes";

/**
 * Tenancy fence: the invoice must belong to the caller's active agency. The
 * services below take bare ids, so every action checks this first.
 */
async function ownInvoice(invoiceId: string, agencyId: string) {
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, agencyId },
    select: { id: true, booking: { select: { tripId: true } } },
  });
  if (!invoice) throw new Error("Invoice not found");
  return invoice;
}

const TAX_SCHEMES = ["GST_5_NO_ITC", "GST_18_REGULAR", "EXEMPT"] as const;
const BASES = ["FULL_AMOUNT", "SERVICE_FEE_ONLY", "MARGIN_ONLY"] as const;

const createSchema = z.object({
  bookingId: z.string(),
  scheme: z.enum(TAX_SCHEMES).optional(),
  basis: z.enum(BASES).optional(),
  placeOfSupplyState: z.string().optional().nullable(),
  placeOfSupplyStateCode: z.string().optional().nullable(),
});

export async function createDraftInvoiceAction(
  input: z.infer<typeof createSchema>
) {
  try {
    return { ...(await _createDraftInvoiceAction(input)), ok: true as const };
  } catch (e) {
    return actionError(e, "Couldn't create the invoice.");
  }
}

async function _createDraftInvoiceAction(
  input: z.infer<typeof createSchema>
) {
  const user = await assertCan("invoice:create");
  const data = createSchema.parse(input);
  const booking = await prisma.booking.findFirst({
    where: { id: data.bookingId, trip: { agencyId: user.activeAgencyId } },
    select: { id: true },
  });
  if (!booking) throw new Error("Booking not found");
  const invoice = await createOrRefreshDraftInvoice({
    bookingId: data.bookingId,
    scheme: data.scheme,
    basis: data.basis,
    placeOfSupplyState: data.placeOfSupplyState,
    placeOfSupplyStateCode: data.placeOfSupplyStateCode,
  });
  revalidatePath("/invoices");
  return { id: invoice.id, status: invoice.status };
}

export async function issueInvoiceAction(invoiceId: string) {
  try {
    return { ...(await _issueInvoiceAction(invoiceId)), ok: true as const };
  } catch (e) {
    return actionError(e, "Couldn't issue the invoice.");
  }
}

async function _issueInvoiceAction(invoiceId: string) {
  const user = await assertCan("invoice:issue");
  const own = await ownInvoice(invoiceId, user.activeAgencyId);
  const invoice = await issueInvoice(invoiceId);
  revalidatePath("/invoices");
  revalidatePath(`/invoices/${invoiceId}`);
  if (own.booking?.tripId) revalidatePath(`/trips/${own.booking.tripId}`);
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    fiscalYear: invoice.invoiceFy,
  };
}

const cancelSchema = z.object({
  invoiceId: z.string(),
  reason: z.string().min(1, "Cancellation reason is required").max(2000),
});

export async function cancelInvoiceAction(input: z.infer<typeof cancelSchema>) {
  try {
    return { ...(await _cancelInvoiceAction(input)), ok: true as const };
  } catch (e) {
    return actionError(e, "Couldn't cancel the invoice.");
  }
}

async function _cancelInvoiceAction(input: z.infer<typeof cancelSchema>) {
  const user = await assertCan("invoice:cancel");
  const data = cancelSchema.parse(input);
  const own = await ownInvoice(data.invoiceId, user.activeAgencyId);
  const result = await cancelInvoice(data.invoiceId, data.reason);
  revalidatePath("/invoices");
  const tripId = own.booking?.tripId ?? null;
  if (tripId) revalidatePath(`/trips/${tripId}`);
  // A discarded draft is deleted, so the client goes back to the trip.
  return { ok: true as const, discarded: result === null, tripId };
}

const lineSchema = z.object({
  description: z.string().min(1).max(400),
  sacCode: z.string().min(2).max(10),
  quantity: z.coerce.number<number>().min(0),
  unitPrice: z.coerce.number<number>().min(0),
  cost: z.coerce.number<number>().min(0).optional().nullable(),
  position: z.coerce.number<number>().int().min(0).optional(),
});

const updateSchema = z.object({
  invoiceId: z.string(),
  scheme: z.enum(TAX_SCHEMES).optional(),
  basis: z.enum(BASES).optional(),
  placeOfSupplyState: z.string().optional().nullable(),
  placeOfSupplyStateCode: z.string().optional().nullable(),
  invoiceDate: z.string().optional(),
  lines: z.array(lineSchema).min(1).optional(),
});

export async function updateDraftInvoiceAction(
  input: z.infer<typeof updateSchema>
) {
  try {
    return { ...(await _updateDraftInvoiceAction(input)), ok: true as const };
  } catch (e) {
    return actionError(e, "Couldn't save the draft.");
  }
}

async function _updateDraftInvoiceAction(
  input: z.infer<typeof updateSchema>
) {
  const user = await assertCan("invoice:update");
  const data = updateSchema.parse(input);
  await ownInvoice(data.invoiceId, user.activeAgencyId);
  const invoice = await updateDraftInvoice({
    invoiceId: data.invoiceId,
    scheme: data.scheme,
    basis: data.basis,
    placeOfSupplyState: data.placeOfSupplyState,
    placeOfSupplyStateCode: data.placeOfSupplyStateCode,
    invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : undefined,
    lines: data.lines?.map((l) => ({
      description: l.description,
      sacCode: l.sacCode,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      cost: l.cost ?? null,
      position: l.position,
    })),
  });
  revalidatePath(`/invoices/${invoice.id}`);
  revalidatePath("/invoices");
  return { ok: true as const, grandTotal: invoice.grandTotal };
}

/**
 * Click-to-chat share for an issued invoice: makes sure the invoice has a
 * public link and returns the recipient phone plus a ready-to-send message.
 * Doesn't send anything — the agent sends it from their own WhatsApp.
 */
export async function getInvoiceShareMessageAction(invoiceId: string) {
  const user = await assertCan("invoice:share");
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, agencyId: user.activeAgencyId },
    select: {
      id: true,
      status: true,
      shareToken: true,
      invoiceNumber: true,
      grandTotal: true,
      recipientSnapshot: true,
      booking: {
        select: { trip: { select: { contact: { select: { name: true, phone: true } } } } },
      },
      agency: {
        select: { name: true, settings: { select: { tradeName: true, legalName: true } } },
      },
    },
  });
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.status !== "ISSUED") throw new Error("Issue the invoice before sharing it");

  let token = invoice.shareToken;
  if (!token) {
    token = randomBytes(18).toString("base64url");
    await prisma.invoice.update({ where: { id: invoice.id }, data: { shareToken: token } });
  }

  const url = `${siteUrl()}/api/invoices/${invoice.id}/pdf?token=${token}`;
  const contact = invoice.booking?.trip?.contact;
  const first = contact?.name?.trim().split(/\s+/)[0] || "there";
  const agency =
    invoice.agency.settings?.tradeName ||
    invoice.agency.settings?.legalName ||
    invoice.agency.name;
  const amount = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(invoiceTcs(invoice.grandTotal, snapshotTcsPct(invoice.recipientSnapshot))?.payable ?? invoice.grandTotal);
  const message =
    `Hi ${first}, here is your invoice ${invoice.invoiceNumber ?? ""} from ${agency} for ${amount}.`.replace(/\s+\./, ".") +
    `\n\nView or download: ${url}`;

  return { phone: contact?.phone ?? null, message };
}
