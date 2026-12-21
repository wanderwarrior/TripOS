// Private storage for supplier quotations. Supplier documents carry net rates
// and the supplier's identity, so they never go to a public URL: the bytes
// are encrypted (AES-256-GCM) before they leave the server and are only ever
// served back, decrypted, to a signed-in member of the same agency
// (app/api/supplier-imports/[id]/file).

import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import { deletePrivateObject, putPrivateObject, readPrivateObject } from "@/lib/r2";

const MAGIC = Buffer.from("TOSD1"); // format marker + version

let key: Buffer | null = null;
function docKey(): Buffer {
  if (key) return key;
  const material = process.env.SUPPLIER_DOCS_KEY || process.env.CREDENTIALS_KEY || process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (!material) throw new Error("Can't store documents securely: set SUPPLIER_DOCS_KEY (or AUTH_SECRET).");
  // Separate salt from the credentials key: a different key for a different purpose.
  key = scryptSync(material, "tripos:supplier-docs:v1", 32);
  return key;
}

export function encryptDoc(plain: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", docKey(), iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]);
}

export function decryptDoc(blob: Buffer): Buffer {
  if (blob.length < MAGIC.length + 28 || !blob.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Not a supplier document");
  const iv = blob.subarray(MAGIC.length, MAGIC.length + 12);
  const tag = blob.subarray(MAGIC.length + 12, MAGIC.length + 28);
  const decipher = createDecipheriv("aes-256-gcm", docKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(blob.subarray(MAGIC.length + 28)), decipher.final()]);
}

/** Store an uploaded document for an agency; returns its storage key. */
export async function storeSupplierDoc(agencyId: string, bytes: Buffer): Promise<string> {
  const key = `private/supplier-docs/${agencyId}/${randomBytes(16).toString("hex")}.bin`;
  await putPrivateObject(key, encryptDoc(bytes));
  return key;
}

export async function readSupplierDoc(storageKey: string): Promise<Buffer | null> {
  const blob = await readPrivateObject(storageKey);
  if (!blob) return null;
  try {
    return decryptDoc(blob);
  } catch {
    return null;
  }
}

export async function deleteSupplierDoc(storageKey: string | null | undefined) {
  if (storageKey) await deletePrivateObject(storageKey);
}

// --- what we accept ------------------------------------------------------------------

/** 4 MB: under the serverless request limit with room for the form wrapper. */
export const MAX_DOC_BYTES = 4 * 1024 * 1024;
export const MAX_TEXT_CHARS = 60_000;

export type DocKind = { kind: "PDF" | "IMAGE"; mime: string };

/**
 * Identify a file by its first bytes, never by the name or the browser's
 * claimed type. Only PDF and common photo formats pass; SVG, HTML, Office
 * files and anything else are refused.
 */
export function sniffDoc(bytes: Buffer): DocKind | null {
  const head = bytes.subarray(0, 16);
  if (head.subarray(0, 5).toString("latin1") === "%PDF-") return { kind: "PDF", mime: "application/pdf" };
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return { kind: "IMAGE", mime: "image/jpeg" };
  if (head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { kind: "IMAGE", mime: "image/png" };
  if (head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP") return { kind: "IMAGE", mime: "image/webp" };
  const brand = head.subarray(4, 12).toString("latin1");
  if (/^ftyp(heic|heix|hevc|mif1|msf1|heif)/.test(brand)) return { kind: "IMAGE", mime: "image/heic" };
  return null;
}

/** File names are shown back to the agent: keep them plain and short. */
export function safeFileName(name: string | null | undefined): string | null {
  if (!name) return null;
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[^\w .()+-]/g, "_").replace(/_{2,}/g, "_").trim().slice(0, 120);
  return clean || null;
}
