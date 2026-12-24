// Text that reads as the agency's own working note, never the customer's:
// test markers ("TEST", "QA-…"), "do not book", "internal only", and trade
// terms (net rates, commission, markup). Flagged when a proposal is made from
// a supplier quote and again before one is sent. Nothing is removed silently:
// the agent decides.

// Test entries and instructions meant for the agency's own staff.
const HOLD: RegExp[] = [
  /(?:^|\n)\s*(?:test|testing|dummy)\b/i,
  /\b(?:test|dummy)\s+(?:only|booking|quote|quotation|proposal|data|entry|lead|trip|enquiry|inquiry|customer|client)\b/i,
  /\b(?:testing|demo)\s+only\b/i,
  /\bfor\s+testing\b/i,
  /\b(?:qa|uat)\b/i,
  /\bdo\s+not\s+(?:book|share|send|forward|quote|show|confirm)\b/i,
  /\bdon['’]?t\s+(?:book|share|send|forward|quote|show)\b/i,
  /\bnot\s+(?:for|to\s+be\s+(?:shared|sent|shown)\s+(?:with|to))\s+(?:the\s+)?(?:client|customer|guest|traveller|traveler)s?\b/i,
  /\b(?:internal|agent|staff|office)(?:\s+use)?\s+only\b/i,
  /\binternal\s+(?:note|remark|comment)s?\b/i,
];

// What the agency pays and earns.
const TRADE: RegExp[] = [
  /\bnett?\s+(?:rate|cost|price|fare|amount)s?\b/i,
  /\bb2b\b/i,
  /\bcommission(?:able)?\b/i,
  /\bmark-?ups?\b/i,
  /\bmargins?\b/i,
  /\bour\s+(?:cost|profit)s?\b/i,
  /\bconfidential\b/i,
];

/**
 * The first phrase in `text` that reads as an internal note, or null.
 * `trade: false` skips the trade terms (the supplier-import check has its own).
 */
export function internalPhrase(text: string | null | undefined, opts: { trade?: boolean } = {}): string | null {
  if (!text) return null;
  for (const re of opts.trade === false ? HOLD : [...HOLD, ...TRADE]) {
    const m = text.match(re);
    if (m) return m[0].trim();
  }
  return null;
}

export type InternalRemark = { where: string; text: string };

/** Fields whose text reads as an internal note, with the phrase found. */
export function internalRemarks(fields: { where: string; text: string | null | undefined }[]): InternalRemark[] {
  const out: InternalRemark[] = [];
  for (const f of fields) {
    const phrase = internalPhrase(f.text);
    if (phrase) out.push({ where: f.where, text: phrase });
  }
  return out;
}
