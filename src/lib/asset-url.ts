// URL helpers for images rendered server-side by @react-pdf.

// @react-pdf must *fetch* every <Image src>. Uploaded images can be stored
// relative (`/uploads/x.jpg` in local dev), which has no origin to resolve
// against on the server — so the image would silently drop. Promote relative
// paths to absolute using the app's public origin. Already-absolute
// (http/https) or data: URLs pass through untouched.
export function toAbsoluteUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^(https?:|data:)/i.test(url)) return url;
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
  return url.startsWith("/") ? `${base}${url}` : `${base}/${url}`;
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
      const res = await fetch(abs, {
        signal: AbortSignal.timeout(PDF_IMAGE_TIMEOUT_MS),
        // Content-negotiating CDNs (imgix, Cloudinary…) serve WEBP/AVIF when
        // asked; ask for formats the PDF renderer can decode.
        headers: { Accept: "image/png,image/jpeg;q=0.9,*/*;q=0.1" },
      });
      if (!res.ok) return null;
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
