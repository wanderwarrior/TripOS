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

/**
 * @react-pdf only decodes PNG and JPEG. Anything else (WEBP, GIF, AVIF…)
 * renders as an empty box, so callers fall back to a monogram instead.
 */
export function isPdfRenderableImage(url: string | null | undefined): boolean {
  if (!url) return false;
  if (/^data:image\/(png|jpe?g)[;,]/i.test(url)) return true;
  const path = url.split(/[?#]/)[0];
  return /\.(png|jpe?g)$/i.test(path);
}
