// Taxes shown on a proposal, so the price the client accepts matches the
// invoice they later get. Pure and client-safe.
//
// - GST: only when the agency has a GSTIN. With its default scheme on the
//   full amount, the proposal shows the exact GST the invoice will add. On a
//   service-fee (margin) basis it shows the rate only: the amount would let a
//   client work out the agency's margin.
// - TCS: on overseas tour packages, a flat 2% since 1 April 2026 (Finance Act
//   2026). Shown as an estimate on the amount the client pays, with a plain
//   note that it can be claimed back. Flights-only quotes are not packages.

export const OVERSEAS_TCS_PCT = 2;

export type TaxScheme = "GST_5_NO_ITC" | "GST_18_REGULAR" | "EXEMPT";
// SERVICE_FEE_ONLY is taxed on the full amount by the invoice today (no
// separate fee field yet), so the proposal does the same.
export type TaxBasis = "FULL_AMOUNT" | "SERVICE_FEE_ONLY" | "MARGIN_ONLY";

export type ProposalTaxContext = {
  gstin?: string | null;
  scheme?: TaxScheme | null;
  basis?: TaxBasis | null;
  /** Destination is outside India (see lib/destination-region). */
  overseas?: boolean;
};

export type ProposalTaxes = {
  /** amount is null on a service-fee basis (rate only). */
  gst: { ratePct: number; amount: number | null } | null;
  tcs: { ratePct: number; amount: number } | null;
  /** Total plus GST, when the GST amount is known; else the total. */
  totalWithGst: number;
  /** What the client pays: total, GST (when known) and TCS. */
  payable: number;
};

export function proposalTaxes(
  total: number,
  ctx: ProposalTaxContext & { packageLike?: boolean },
): ProposalTaxes | null {
  if (!(total > 0)) return null;
  let gst: ProposalTaxes["gst"] = null;
  const scheme = ctx.scheme ?? "GST_5_NO_ITC";
  if (ctx.gstin?.trim() && scheme !== "EXEMPT") {
    const ratePct = scheme === "GST_18_REGULAR" ? 18 : 5;
    gst = { ratePct, amount: ctx.basis === "MARGIN_ONLY" ? null : Math.round((total * ratePct) / 100) };
  }
  const totalWithGst = total + (gst?.amount ?? 0);
  const tcs =
    ctx.overseas && ctx.packageLike !== false
      ? { ratePct: OVERSEAS_TCS_PCT, amount: Math.round((totalWithGst * OVERSEAS_TCS_PCT) / 100) }
      : null;
  if (!gst && !tcs) return null;
  return { gst, tcs, totalWithGst, payable: totalWithGst + (tcs?.amount ?? 0) };
}

export type AmountDue = {
  /** Everything the customer pays: package, GST and TCS. */
  payable: number;
  /** payable minus what's been paid, never negative. */
  pending: number;
  /** "incl. 5% GST + 2% TCS", or null when nothing is added. */
  note: string | null;
};

/**
 * What the customer owes on a booking, so "collect payment" asks for the
 * amount the proposal and invoice show, not the pre-tax package price. The
 * invoice total is used when there is one (it is the legal figure); else the
 * package total plus GST as the proposal showed it. TCS is added on overseas
 * packages. GST on a service-fee basis isn't known until the invoice exists.
 */
export function amountDue(
  total: number,
  paid: number,
  taxes: ProposalTaxes | null,
  invoiceTotal?: number | null,
): AmountDue {
  const invoiced = invoiceTotal != null && invoiceTotal > 0 ? invoiceTotal : null;
  const base = invoiced ?? taxes?.totalWithGst ?? total;
  const tcs = taxes?.tcs ? Math.round((base * taxes.tcs.ratePct) / 100) : 0;
  const payable = base + tcs;
  const gstPart =
    invoiced != null
      ? invoiced > total ? "GST as invoiced" : null
      : taxes?.gst?.amount != null ? `${taxes.gst.ratePct}% GST` : null;
  const parts = [gstPart, tcs ? `${taxes!.tcs!.ratePct}% TCS` : null].filter(Boolean);
  return {
    payable,
    pending: Math.max(0, Math.round(payable - paid)),
    note: parts.length ? `incl. ${parts.join(" + ")}` : null,
  };
}

/**
 * What the customer owes on one booking, from what's stored: the booking
 * total, the agency's GST setup and destination (ctx), the quote's line
 * categories (a flights-only quote isn't a tour package) and the live
 * invoice, if any. When the invoice froze its own TCS rate (tcsPct, null =
 * no TCS) that wins over the live destination check, so an issued invoice and
 * the balance never disagree. Used by the booking panel, the payment webhook
 * and the reports, so every screen shows the same balance.
 */
export function bookingDue(
  b: {
    totalAmount: number;
    paidAmount: number;
    categories: string[];
    invoice?: { status: string; grandTotal: number; tcsPct?: number | null } | null;
  },
  ctx: ProposalTaxContext,
): AmountDue {
  const packageLike = b.categories.length ? b.categories.some((c) => c !== "Flights") : true;
  const live = b.invoice && b.invoice.status !== "CANCELLED" ? b.invoice : null;
  const overseas = live && live.tcsPct !== undefined ? live.tcsPct != null && live.tcsPct > 0 : ctx.overseas;
  const taxes = proposalTaxes(b.totalAmount, { ...ctx, overseas, packageLike });
  const due = amountDue(b.totalAmount, b.paidAmount, taxes, live?.grandTotal ?? null);
  return due;
}

/** "FINAL" once the payable (with GST and TCS) is covered, else ADVANCE / PARTIAL. */
export function paymentTypeFor(priorPaid: number, amount: number, payable: number): "ADVANCE" | "PARTIAL" | "FINAL" {
  if (payable > 0 && priorPaid + amount >= payable) return "FINAL";
  return priorPaid > 0 ? "PARTIAL" : "ADVANCE";
}

/**
 * TCS on an invoice: collected from the client on top of the invoice value
 * (it isn't part of the GST value), at the rate frozen on the invoice.
 */
export function invoiceTcs(grandTotal: number, tcsPct: number | null | undefined): { ratePct: number; amount: number; payable: number } | null {
  if (!tcsPct || !(grandTotal > 0)) return null;
  const amount = Math.round((grandTotal * tcsPct) / 100);
  return { ratePct: tcsPct, amount, payable: grandTotal + amount };
}

/**
 * The TCS rate an invoice froze in its recipient snapshot: a number, null
 * (no TCS), or undefined for invoices made before TCS was recorded.
 */
export function snapshotTcsPct(snapshot: unknown): number | null | undefined {
  if (!snapshot || typeof snapshot !== "object" || !("tcsPct" in snapshot)) return undefined;
  const v = (snapshot as { tcsPct?: unknown }).tcsPct;
  return typeof v === "number" && v > 0 ? v : null;
}

export type TaxRow = { key: string; label: string; amount: number | null; strong?: boolean };

export const TCS_NOTE =
  "TCS is collected on overseas tour packages under Indian income-tax rules. You can claim it back when you file your income-tax return.";

/**
 * Rows to show under a proposal's "Total", in order, plus a footnote.
 * Empty when the proposal has no taxes to show.
 */
export function taxRows(
  taxes: ProposalTaxes | null | undefined,
  money: (n: number) => string = formatRs,
): { rows: TaxRow[]; footnote: string | null; short: string | null; tag: string | null } {
  if (!taxes) return { rows: [], footnote: null, short: null, tag: null };
  const rows: TaxRow[] = [];
  const { gst, tcs } = taxes;
  if (gst?.amount != null) {
    rows.push({ key: "gst", label: `GST (${gst.ratePct}%)`, amount: gst.amount });
    if (!tcs) rows.push({ key: "payable", label: "Total with GST", amount: taxes.totalWithGst, strong: true });
  } else if (gst) {
    rows.push({ key: "gst", label: `GST (${gst.ratePct}%) on our service fee`, amount: null });
  }
  if (tcs) {
    rows.push({ key: "tcs", label: `TCS (${tcs.ratePct}%)*`, amount: tcs.amount });
    if (gst?.amount != null || !gst) rows.push({ key: "payable", label: "Total payable", amount: taxes.payable, strong: true });
  }
  // A one-line summary for under the headline price.
  const short =
    gst?.amount != null
      ? `+ ${gst.ratePct}% GST${tcs ? ` + ${tcs.ratePct}% TCS` : ""} · ${money(tcs ? taxes.payable : taxes.totalWithGst)} payable`
      : gst
        ? `+ ${gst.ratePct}% GST on our service fee${tcs ? `, + ${tcs.ratePct}% TCS` : ""}`
        : tcs
          ? `+ ${tcs.ratePct}% TCS · ${money(taxes.payable)} payable`
          : null;
  // Shortest form, for option cards: "+ 5% GST + 2% TCS".
  const tag = [gst && `${gst.ratePct}% GST`, tcs && `${tcs.ratePct}% TCS`].filter(Boolean).join(" + ");
  return { rows, footnote: tcs ? `*${TCS_NOTE}` : null, short, tag: tag ? `+ ${tag}` : null };
}

function formatRs(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}
