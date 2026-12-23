import type { Metadata } from "next";

// Per-page metadata for public pages. The root layout no longer carries a
// canonical or Open Graph title/description/url, because every page that
// didn't set its own inherited the homepage's: Google saw /legal/* and
// /signup as copies of "/", and a /pricing or /help link shared on WhatsApp
// showed the homepage card. This fills canonical, Open Graph and Twitter from
// the page's own title, description and path.

export const HOME_TITLE = "tripOS — Run your travel agency on one platform";
export { SITE_DESCRIPTION as HOME_DESCRIPTION } from "@/lib/structured-data";

export const DEFAULT_OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: "tripOS" };

type PageMetaInput = Omit<Metadata, "title" | "description" | "alternates"> & {
  /** Short title; the layout template adds " · tripOS" to the tab title. */
  title: string;
  description: string;
  /** Path of this page, e.g. "/pricing". */
  path: string;
};

export function pageMeta({ title, description, path, ...rest }: PageMetaInput): Metadata {
  const social = /tripos/i.test(title) ? title : `${title} · tripOS`;
  return {
    ...rest,
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: "tripOS",
      locale: "en_IN",
      title: social,
      description,
      url: path,
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: { card: "summary_large_image", title: social, description, images: [DEFAULT_OG_IMAGE.url] },
  };
}
