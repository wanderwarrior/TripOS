// Customer-safety for text that came from a supplier's document.
//
// A supplier quote is written to the agency, not the traveller: it carries
// the supplier's name, phone, email, website, "net rates", commission and
// B2B wording. scrubCustomerText() removes that from any string that will
// reach the customer; findLeaks() double-checks a finished proposal and
// lists anything that still looks like it, so the agent can fix it before
// sharing. Fulfilment details (hotel names, timings, meal plans) and
// contractual terms (cancellation, payment schedule) are kept.

import type { SupplierInfo } from "./model";
import { internalPhrase } from "@/lib/internal-remarks";

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s)]+/gi;
// Phone numbers: +91 98xxx xxxxx, 098xxxxxxxx, (022) 2xxx xxxx, +971-4-xxx...
const PHONE = /(?:\+\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,6}\b/g;
const B2B_WORDS =
  /\b(?:nett?|net\s+rates?|b2b|agent\s+(?:rates?|price|commission)|commission(?:able)?|markup|mark-up|our\s+margin|confidential(?:\s+rates?)?|not\s+for\s+(?:direct\s+)?(?:client|customer)s?|dmc\s+rates?|wholesale)\b/gi;
// Lines that are purely a supplier sign-off / greeting.
const SIGN_OFF = /^(?:greetings\s+from|warm\s+regards|regards|thanks\s*(?:&|and)\s*regards|best\s+regards|dear\s+(?:partner|agent|sir|madam|team))\b/i;

/** Distinctive words of the supplier's name ("Island Trails DMC" → island trails dmc, island trails). */
function supplierPatterns(supplier: Partial<SupplierInfo> | null | undefined): RegExp[] {
  const out: RegExp[] = [];
  const names = [supplier?.name, supplier?.contactPerson].filter((n): n is string => !!n && n.trim().length >= 3);
  for (const n of names) {
    const full = n.trim();
    out.push(new RegExp(`\\b${escape(full)}\\b`, "gi"));
    // Without legal / trade suffixes.
    const core = full
      .replace(/\b(?:pvt\.?|private|ltd\.?|limited|llp|inc\.?|dmc|holidays?|tours?(?:\s*&\s*travels?)?|travels?|destination\s+management(?:\s+company)?|company|co\.?)\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    if (core.length >= 4 && core.toLowerCase() !== full.toLowerCase()) out.push(new RegExp(`\\b${escape(core)}\\b`, "gi"));
  }
  if (supplier?.website) {
    const host = supplier.website.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0];
    if (host.length >= 4) out.push(new RegExp(escape(host), "gi"));
  }
  if (supplier?.gstin && supplier.gstin.length >= 10) out.push(new RegExp(escape(supplier.gstin), "gi"));
  if (supplier?.reference && supplier.reference.length >= 4) out.push(new RegExp(escape(supplier.reference), "gi"));
  return out;
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** True when a digit run looks like a phone number rather than a time, date or price. */
function looksLikePhone(m: string): boolean {
  const digits = m.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 14) return false;
  // Years and dates (2027-02-14), prices with separators (1,25,000) aren't phones.
  if (/^\d{4}-\d{2}-\d{2}$/.test(m.trim())) return false;
  return true;
}

// Sentences that only make sense between supplier and agent: payment to the
// supplier's bank, the supplier's quote reference / rate validity.
const AGENT_ONLY =
  /\b(?:ifsc|a\/c\s*(?:no|number)?|account\s*(?:no|number|name)|swift|beneficiary|bank\s+details|upi\s+id|quot(?:e|ation)\s*(?:ref(?:erence)?|no\.?|number|id)|rates?\s+(?:are\s+)?valid|subject\s+to\s+(?:our\s+)?(?:final\s+)?confirmation\s+from\s+(?:our|the)\s+end)\b/i;

function stripTail(t: string): string {
  return t
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, "")
    .trim();
}

function scrubSentence(sentence: string, patterns: RegExp[]): string {
  const raw = sentence.trim();
  if (!raw) return "";
  if (SIGN_OFF.test(raw) && raw.length < 120 && !/\b(?:arriv|day|hotel|transfer|check)/i.test(raw)) return "";
  // A sentence carrying contact details, trade wording or agent-only
  // business is dropped whole: what's left of it would read badly.
  if (new RegExp(EMAIL.source, "i").test(raw) || new RegExp(URL_RE.source, "i").test(raw)) return "";
  if ((raw.match(PHONE) ?? []).some(looksLikePhone)) return "";
  if (new RegExp(B2B_WORDS.source, "i").test(raw) || AGENT_ONLY.test(raw)) return "";
  // The supplier doing something becomes "we" (the agency is the one the
  // traveller deals with).
  let t = raw;
  for (const re of patterns) {
    t = t.replace(new RegExp(`(?:\\b(?:the|our|your)\\s+)?(?:${re.source})(?:'s)?`, "gi"), (_m, offset: number) =>
      offset === 0 || /[.!?]\s*$/.test(t.slice(0, offset)) ? "We" : "we"
    );
  }
  t = t.replace(/\b(?:We|we) (is|has|does|was) /g, (_m, v: string) => `we ${({ is: "are", has: "have", does: "do", was: "were" } as Record<string, string>)[v]} `);
  t = t.replace(/^we\b/, "We");
  // A greeting fragment in front of real content ("Greetings from X! Day 1...").
  t = t.replace(/^(?:greetings|warm\s+greetings)\s+from\s+we[!.,]?\s*/i, "");
  return stripTail(t);
}

/**
 * Remove supplier identity and trade wording from one customer-facing
 * string. Works sentence by sentence; returns the cleaned text (empty if
 * nothing customer-worthy is left).
 */
export function scrubCustomerText(text: string | null | undefined, supplier?: Partial<SupplierInfo> | null): string {
  if (!text) return "";
  const patterns = supplierPatterns(supplier);
  const lines = text.split(/\n/).map((line) =>
    line
      .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(])/)
      .map((sen) => scrubSentence(sen, patterns))
      .filter((sen) => sen && /[a-z0-9]/i.test(sen))
      .join(" ")
  );
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** scrubCustomerText over a list, dropping lines that end up empty or trivial. */
export function scrubList(items: string[], supplier?: Partial<SupplierInfo> | null): string[] {
  const out: string[] = [];
  for (const i of items) {
    const s = scrubCustomerText(i, supplier);
    if (s.length >= 2 && /[a-z0-9]/i.test(s) && !out.includes(s)) out.push(s);
  }
  return out;
}

export type Leak = { kind: "supplier" | "email" | "phone" | "website" | "trade" | "cost" | "internal"; text: string; where: string };

/**
 * Look for anything supplier-only in customer-facing text: the supplier's
 * name or contacts, trade wording, a supplier cost figure, or a note meant
 * for the agency ("TEST", "do not book"). `costs` are
 * the supplier's amounts (INR and source currency) to look for verbatim.
 */
export function findLeaks(
  fields: { where: string; text: string | null | undefined }[],
  supplier?: Partial<SupplierInfo> | null,
  costs: number[] = []
): Leak[] {
  const leaks: Leak[] = [];
  const costStrings = [...new Set(costs.filter((c) => c >= 1000).flatMap((c) => moneyForms(c)))];
  for (const f of fields) {
    const text = f.text ?? "";
    if (!text) continue;
    for (const m of text.match(EMAIL) ?? []) leaks.push({ kind: "email", text: m, where: f.where });
    for (const m of text.match(URL_RE) ?? []) leaks.push({ kind: "website", text: m, where: f.where });
    for (const m of text.match(PHONE) ?? []) if (looksLikePhone(m)) leaks.push({ kind: "phone", text: m.trim(), where: f.where });
    for (const re of supplierPatterns(supplier)) for (const m of text.match(re) ?? []) leaks.push({ kind: "supplier", text: m, where: f.where });
    for (const m of text.match(B2B_WORDS) ?? []) leaks.push({ kind: "trade", text: m, where: f.where });
    for (const c of costStrings) if (text.includes(c)) leaks.push({ kind: "cost", text: c, where: f.where });
    // "TEST", "do not book", "internal only": the agency's own notes.
    const note = internalPhrase(text, { trade: false });
    if (note) leaks.push({ kind: "internal", text: note, where: f.where });
  }
  return leaks;
}

/** How a cost might be written: 85000, 85,000 and 85,000 (Indian grouping 1,02,000). */
export function moneyForms(n: number): string[] {
  const r = Math.round(n);
  return [...new Set([String(r), r.toLocaleString("en-US"), r.toLocaleString("en-IN")])];
}
