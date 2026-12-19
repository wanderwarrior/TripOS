// CSV → contact rows, for the Contacts "Import CSV" dialog. Pure functions,
// safe on client and server, so the preview the agency sees is exactly what
// the server imports.

export const MAX_IMPORT_ROWS = 2000;

export type ImportContactRow = {
  name: string;
  phone: string | null;
  email: string | null;
  destination: string | null;
  notes: string | null;
};

export type ParsedContacts = {
  rows: ImportContactRow[];
  skipped: { line: number; reason: string }[];
  /** Which CSV header fed each field — shown so the agency can sanity-check. */
  columns: Partial<Record<keyof ImportContactRow | "firstName" | "lastName", string>>;
  error?: string;
};

/** RFC 4180-style parser: quoted fields, "" escapes, CRLF/LF, leading BOM. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Drop fully blank lines (common at the end of spreadsheet exports).
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

const ALIASES: Record<string, string[]> = {
  name: ["name", "full name", "fullname", "customer name", "client name", "contact name", "lead name", "guest name", "traveller name", "traveler name", "customer", "client"],
  firstName: ["first name", "firstname", "given name"],
  lastName: ["last name", "lastname", "surname", "family name"],
  phone: ["phone", "phone number", "mobile", "mobile number", "mobile no", "mobile no.", "contact number", "contact no", "contact no.", "whatsapp", "whatsapp number", "cell", "telephone", "tel"],
  email: ["email", "e-mail", "email address", "email id", "mail"],
  destination: ["destination", "trip", "trip destination", "travel destination", "place"],
  notes: ["notes", "note", "remarks", "remark", "comments", "comment", "requirement", "requirements"],
};

function norm(h: string) {
  return h.trim().toLowerCase().replace(/[_\s]+/g, " ");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Digits used to spot duplicates: last 10 digits (drops +91 / leading 0). */
export function phoneKey(phone: string | null | undefined): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  return d.length >= 6 ? d.slice(-10) : null;
}

export function parseContactsCsv(text: string): ParsedContacts {
  const table = parseCsv(text);
  if (table.length < 2) {
    return { rows: [], skipped: [], columns: {}, error: "The file needs a header row and at least one contact." };
  }
  const header = table[0].map(norm);
  const index: Partial<Record<string, number>> = {};
  const columns: ParsedContacts["columns"] = {};
  for (const [field, aliases] of Object.entries(ALIASES)) {
    const i = header.findIndex((h) => aliases.includes(h));
    if (i >= 0) {
      index[field] = i;
      (columns as Record<string, string>)[field] = table[0][i].trim();
    }
  }
  const hasName = index.name !== undefined || index.firstName !== undefined;
  if (!hasName) {
    return { rows: [], skipped: [], columns, error: 'Add a "Name" column (or "First name" / "Last name") to the header row.' };
  }

  const cell = (r: string[], f: string) => {
    const i = index[f];
    const v = i === undefined ? "" : (r[i] ?? "").trim();
    return v;
  };

  const rows: ImportContactRow[] = [];
  const skipped: ParsedContacts["skipped"] = [];
  const seen = new Set<string>();

  table.slice(1).forEach((r, k) => {
    const line = k + 2; // 1-based, after the header
    const name =
      cell(r, "name") ||
      [cell(r, "firstName"), cell(r, "lastName")].filter(Boolean).join(" ");
    if (!name) {
      skipped.push({ line, reason: "No name" });
      return;
    }
    const rawEmail = cell(r, "email");
    const email = rawEmail && EMAIL_RE.test(rawEmail) ? rawEmail.toLowerCase() : null;
    const phone = cell(r, "phone") || null;
    const pk = phoneKey(phone);
    const dupKey = pk ? `p:${pk}` : email ? `e:${email}` : null;
    if (dupKey && seen.has(dupKey)) {
      skipped.push({ line, reason: "Repeated in this file" });
      return;
    }
    if (dupKey) seen.add(dupKey);
    if (rows.length >= MAX_IMPORT_ROWS) {
      skipped.push({ line, reason: `Over the ${MAX_IMPORT_ROWS}-row limit` });
      return;
    }
    rows.push({
      name: name.slice(0, 80),
      phone: phone ? phone.slice(0, 40) : null,
      email,
      destination: cell(r, "destination").slice(0, 120) || null,
      notes: cell(r, "notes").slice(0, 2000) || null,
    });
  });

  return { rows, skipped, columns };
}

export const CONTACTS_CSV_TEMPLATE =
  "Name,Phone,Email,Destination,Notes\n" +
  'Asha Mehta,+91 98765 43210,asha@example.com,Bali,"Honeymoon, June"\n';
