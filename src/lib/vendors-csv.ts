// CSV → vendor rows, for the Vendors "Import CSV" dialog. Pure functions,
// safe on client and server, so the preview matches what the server imports.

import { parseCsv, phoneKey } from "@/lib/contacts-csv";

export const MAX_VENDOR_IMPORT_ROWS = 1000;

export const VENDOR_TYPES = ["HOTEL", "TRANSPORT", "DRIVER", "GUIDE", "ACTIVITY", "DMC", "OTHER"] as const;
export type VendorTypeValue = (typeof VENDOR_TYPES)[number];

export type ImportVendorRow = {
  name: string;
  type: VendorTypeValue;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  address: string | null;
  gstNumber: string | null;
  paymentTerms: string | null;
  notes: string | null;
};

export type ParsedVendors = {
  rows: ImportVendorRow[];
  skipped: { line: number; reason: string }[];
  columns: Partial<Record<keyof ImportVendorRow, string>>;
  error?: string;
};

const ALIASES: Record<keyof ImportVendorRow, string[]> = {
  name: ["name", "vendor", "vendor name", "supplier", "supplier name", "company", "company name", "business name", "hotel name", "property", "property name"],
  type: ["type", "category", "vendor type", "supplier type", "service", "service type"],
  phone: ["phone", "phone number", "mobile", "mobile number", "mobile no", "mobile no.", "contact number", "contact no", "contact no.", "telephone", "tel", "cell"],
  whatsapp: ["whatsapp", "whatsapp number", "whatsapp no", "whatsapp no."],
  email: ["email", "e-mail", "email address", "email id", "mail"],
  city: ["city", "town", "location"],
  state: ["state", "region", "province"],
  country: ["country"],
  address: ["address", "full address", "street address"],
  gstNumber: ["gst", "gstin", "gst number", "gst no", "gst no.", "gstin number"],
  paymentTerms: ["payment terms", "terms", "credit terms", "payment"],
  notes: ["notes", "note", "remarks", "remark", "comments", "comment"],
};

// Words that identify a vendor type, checked in order (first match wins).
// Plurals match too ("Cabs", "Tours").
const words = (...w: string[]) => new RegExp(`\\b(${w.join("|")})s?\\b`, "i");
const TYPE_WORDS: [VendorTypeValue, RegExp][] = [
  ["DMC", words("dmc", "destination management", "ground handler", "ground agent", "b2b agent", "wholesaler")],
  ["HOTEL", words("hotel", "resort", "homestay", "home stay", "villa", "stay", "lodge", "hostel", "guest ?house", "accommodation", "property", "houseboat", "camp")],
  ["DRIVER", words("driver", "chauffeur")],
  ["TRANSPORT", words("transport", "transfer", "cab", "taxi", "car rental", "car", "coach", "bus", "tempo traveller", "fleet", "flight", "airline", "train", "rail", "ferry", "cruise")],
  ["GUIDE", words("guide", "escort", "tour leader")],
  ["ACTIVITY", words("activity", "activities", "sightseeing", "tour", "excursion", "experience", "adventure", "safari", "trek", "water sport", "ticket")],
];

/** Map free text ("Resort", "cab operator", "DMC") to a vendor type. */
export function vendorTypeFrom(text: string | null | undefined): VendorTypeValue {
  const t = (text ?? "").trim();
  if (!t) return "OTHER";
  const exact = t.toUpperCase();
  if ((VENDOR_TYPES as readonly string[]).includes(exact)) return exact as VendorTypeValue;
  for (const [type, re] of TYPE_WORDS) if (re.test(t)) return type;
  return "OTHER";
}

function norm(h: string) {
  return h.trim().toLowerCase().replace(/[_\s]+/g, " ");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Key used to spot duplicates when a vendor has no phone or email. */
export function vendorNameKey(name: string, city: string | null | undefined): string {
  const n = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  return `${n(name)}|${n(city ?? "")}`;
}

export function parseVendorsCsv(text: string): ParsedVendors {
  const table = parseCsv(text);
  if (table.length < 2) {
    return { rows: [], skipped: [], columns: {}, error: "The file needs a header row and at least one vendor." };
  }
  const header = table[0].map(norm);
  const index: Partial<Record<keyof ImportVendorRow, number>> = {};
  const columns: ParsedVendors["columns"] = {};
  const used = new Set<number>();
  for (const [field, aliases] of Object.entries(ALIASES) as [keyof ImportVendorRow, string[]][]) {
    const i = header.findIndex((h, k) => !used.has(k) && aliases.includes(h));
    if (i >= 0) {
      index[field] = i;
      used.add(i);
      columns[field] = table[0][i].trim();
    }
  }
  if (index.name === undefined) {
    return { rows: [], skipped: [], columns, error: 'Add a "Name" column (or "Vendor" / "Supplier") to the header row.' };
  }

  const cell = (r: string[], f: keyof ImportVendorRow, max: number) => {
    const i = index[f];
    const v = i === undefined ? "" : (r[i] ?? "").trim();
    return v ? v.slice(0, max) : null;
  };

  const rows: ImportVendorRow[] = [];
  const skipped: ParsedVendors["skipped"] = [];
  const seen = new Set<string>();

  table.slice(1).forEach((r, k) => {
    const line = k + 2; // 1-based, after the header
    const name = cell(r, "name", 120);
    if (!name) {
      skipped.push({ line, reason: "No name" });
      return;
    }
    const rawEmail = cell(r, "email", 120);
    const email = rawEmail && EMAIL_RE.test(rawEmail) ? rawEmail.toLowerCase() : null;
    const phone = cell(r, "phone", 40);
    const whatsapp = cell(r, "whatsapp", 40);
    const city = cell(r, "city", 80);
    const keys = [
      phoneKey(phone) && `p:${phoneKey(phone)}`,
      email && `e:${email}`,
      `n:${vendorNameKey(name, city)}`,
    ].filter(Boolean) as string[];
    if (keys.some((key) => seen.has(key))) {
      skipped.push({ line, reason: "Repeated in this file" });
      return;
    }
    if (rows.length >= MAX_VENDOR_IMPORT_ROWS) {
      skipped.push({ line, reason: `Over the ${MAX_VENDOR_IMPORT_ROWS}-row limit` });
      return;
    }
    keys.forEach((key) => seen.add(key));
    rows.push({
      name,
      type: vendorTypeFrom(cell(r, "type", 80) ?? name),
      phone,
      whatsapp,
      email,
      city,
      state: cell(r, "state", 80),
      country: cell(r, "country", 80),
      address: cell(r, "address", 400),
      gstNumber: cell(r, "gstNumber", 40),
      paymentTerms: cell(r, "paymentTerms", 200),
      notes: cell(r, "notes", 2000),
    });
  });

  return { rows, skipped, columns };
}

export const VENDOR_TYPE_LABEL: Record<VendorTypeValue, string> = {
  HOTEL: "Hotel",
  TRANSPORT: "Transport",
  DRIVER: "Driver",
  GUIDE: "Guide",
  ACTIVITY: "Activity",
  DMC: "DMC",
  OTHER: "Other",
};

export const VENDORS_CSV_TEMPLATE =
  "Name,Type,Phone,Email,City,GSTIN,Payment terms,Notes\n" +
  'Seaview Resort,Hotel,+91 98765 43210,stay@seaview.example,Goa,30ABCDE1234F1Z5,50% advance,"Sea-facing rooms, pool"\n' +
  "Coastal Cabs,Transport,+91 91234 56789,,Goa,,Pay on completion,Innova + Tempo Traveller\n";
