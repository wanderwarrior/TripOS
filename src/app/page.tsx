import { getSessionUser } from "@/lib/session";
import { DEFAULT_OG_IMAGE, HOME_DESCRIPTION, HOME_TITLE } from "@/lib/seo-meta";
import type { Metadata } from "next";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { Landing } from "@/components/marketing/landing";
import { JsonLd } from "@/components/seo/json-ld";
import { faqSchema } from "@/lib/structured-data";
import { MARKETING_FAQS } from "@/lib/faq-content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
    types: { "application/rss+xml": "/blog/feed.xml" },
  },
  openGraph: {
    type: "website",
    siteName: "tripOS",
    locale: "en_IN",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    url: "/",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: { card: "summary_large_image", title: HOME_TITLE, description: HOME_DESCRIPTION, images: [DEFAULT_OG_IMAGE.url] },
};

// Public marketing home. Signed-in users can still browse it (no forced
// redirect) — the landing surfaces "Go to dashboard" CTAs instead of signup
// ones when there's a session. The app itself lives at /dashboard.
//
// The hero no longer reads the owner console's hero video or the
// hero_headline / primary_cta experiments: its film is the product footage in
// public/media/home, and its copy is fixed.
export default async function HomePage() {
  const sessionUser = await getSessionUser();
  return (
    <MarketingShell isAuthed={!!sessionUser}>
      <JsonLd data={faqSchema(MARKETING_FAQS)} />
      <Landing isAuthed={!!sessionUser} />
    </MarketingShell>
  );
}
