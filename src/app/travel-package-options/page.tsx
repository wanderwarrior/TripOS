import { MarketingShell } from "@/components/marketing/marketing-shell";
import { SeoLanding } from "@/components/marketing/seo-landing";
import { seoLandingMetadata } from "@/lib/seo-landings";

// The one SEO landing with server-side interaction: its Budget / Standard /
// Premium sample switches option through ?option= links, so it renders per
// request. Every other landing is prerendered by app/[slug].
export const dynamic = "force-dynamic";
export const metadata = seoLandingMetadata("travel-package-options");

export default async function Page(props: { searchParams: Promise<{ option?: string | string[] }> }) {
  const searchParams = await props.searchParams;
  const option = typeof searchParams.option === "string" ? searchParams.option : undefined;
  return (
    <MarketingShell>
      <SeoLanding slug="travel-package-options" option={option} />
    </MarketingShell>
  );
}
