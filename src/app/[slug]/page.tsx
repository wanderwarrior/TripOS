import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { SeoLanding } from "@/components/marketing/seo-landing";
import { SEO_LANDING_SLUGS, getSeoLanding, seoLandingMetadata } from "@/lib/seo-landings";

// Catch-all renderer for keyword-targeted SEO landing pages defined in
// src/lib/seo-landings.ts — so adding an entry there is all it takes to ship a
// new /<slug> page (sitemap + route both flow from the data). Explicit static
// folders that pre-date this (e.g. /travel-agency-crm) still take precedence for
// their own paths; this handles everything else and 404s unknown slugs.
//
// NOTE: also keep the public allowlist in src/lib/auth-edge.ts in sync, or
// logged-out visitors/crawlers get redirected to /login.

// Prerendered at build time (served from the CDN). Slugs with their own
// folder are served there instead: four older landings, and
// /travel-package-options, whose sample reads ?option= per request.
const OWN_FOLDER = new Set(["travel-agency-software-india", "travel-agency-crm", "gst-invoicing-for-travel-agents", "travel-proposal-software", "travel-package-options"]);
export const dynamicParams = false;
export function generateStaticParams() {
  return SEO_LANDING_SLUGS.filter((slug) => !OWN_FOLDER.has(slug)).map((slug) => ({ slug }));
}

export async function generateMetadata(
  props: {
    params: Promise<{ slug: string }>;
  }
): Promise<Metadata> {
  const params = await props.params;
  return seoLandingMetadata(params.slug);
}

export default async function Page(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  if (!getSeoLanding(params.slug)) notFound();
  return (
    <MarketingShell>
      <SeoLanding slug={params.slug} />
    </MarketingShell>
  );
}
