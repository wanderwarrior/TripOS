// URL helpers for images rendered server-side by @react-pdf.

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// @react-pdf must *fetch* every <Image src>. Uploaded images can be stored
// relative (`/uploads/x.jpg` in local dev), which has no origin to resolve
// against on the server — so the image would silently drop. Promote relative
// paths to absolute using the app's public origin. Already-absolute
// (http/https) or data: URLs pass through untouched.
function appBase(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export function toAbsoluteUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^(https?:|data:)/i.test(url)) return url;
  const base = appBase();
  return url.startsWith("/") ? `${base}${url}` : `${base}/${url}`;
}

/** Loopback, private, link-local (cloud metadata) and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  const m = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(v4);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6);
}

/**
 * Whether the server may fetch this image URL. The URLs come from agency
 * settings and itineraries, so refuse anything that points inside our own
 * network (SSRF); our own origin and storage are always fine.
 */
export async function isFetchableImageUrl(raw: string): Promise<boolean> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  const own = [appBase(), process.env.R2_PUBLIC_BASE_URL ?? ""].filter(Boolean).map((b) => {
    try { return new URL(b).origin; } catch { return ""; }
  });
  if (own.includes(url.origin)) return true;
  if (url.protocol !== "https:") return false;
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || /\.(localhost|local|internal)$/.test(host)) return false;
  if (isIP(host)) return !isPrivateAddress(host);
  try {
    const addrs = await lookup(host, { all: true });
    return addrs.every((a) => !isPrivateAddress(a.address));
  } catch {
    return true; // unresolvable: the fetch fails on its own
  }
}

/** PNG or JPEG by magic bytes — the only formats @react-pdf can decode. */
export function sniffPdfImage(bytes: Uint8Array): "png" | "jpeg" | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }
  return null;
}

const PDF_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const PDF_IMAGE_TIMEOUT_MS = 5000;

/**
 * An image source @react-pdf is guaranteed to draw, or null. Fetches the
 * image once and checks its actual bytes (URLs often lack an extension, and
 * uploads may be WEBP/GIF/AVIF), returning a PNG/JPEG data: URL. Anything
 * unreadable — wrong format, too big, slow, 404 — returns null so the caller
 * draws its monogram instead of an empty box.
 */
export async function pdfImageSrc(
  url: string | null | undefined
): Promise<string | null> {
  const abs = toAbsoluteUrl(url);
  if (!abs) return null;
  try {
    let bytes: Uint8Array;
    if (abs.startsWith("data:")) {
      const m = /^data:[^,]*?(;base64)?,(.*)$/is.exec(abs);
      if (!m) return null;
      bytes = m[1]
        ? Buffer.from(m[2], "base64")
        : Buffer.from(decodeURIComponent(m[2]), "latin1");
    } else {
      // Follow redirects by hand so every hop passes the same address check.
      let target = abs;
      let res: Response | null = null;
      for (let hop = 0; hop < 3; hop++) {
        if (!(await isFetchableImageUrl(target))) return null;
        res = await fetch(target, {
          signal: AbortSignal.timeout(PDF_IMAGE_TIMEOUT_MS),
          redirect: "manual",
          // Content-negotiating CDNs (imgix, Cloudinary…) serve WEBP/AVIF when
          // asked; ask for formats the PDF renderer can decode.
          headers: { Accept: "image/png,image/jpeg;q=0.9,*/*;q=0.1" },
        });
        const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
        if (!next) break;
        target = new URL(next, target).toString();
        res = null;
      }
      if (!res || !res.ok) return null;
      if (Number(res.headers.get("content-length") || 0) > PDF_IMAGE_MAX_BYTES) {
        return null;
      }
      bytes = new Uint8Array(await res.arrayBuffer());
    }
    if (bytes.length > PDF_IMAGE_MAX_BYTES) return null;
    const kind = sniffPdfImage(bytes);
    if (!kind) return null;
    return `data:image/${kind};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}
