import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import { ToolPage } from "@/components/tools/tool-page";
import { MarkupMarginCalculator } from "@/components/tools/markup-margin-calculator";

export const metadata: Metadata = pageMeta({
  title: "Markup vs margin calculator for travel agents (free)",
  description: "Convert markup to margin and margin to markup on a real package cost. Free, browser-only calculator for travel agents.",
  path: "/tools/markup-margin-calculator",
});

export default function Page() {
  return (
    <ToolPage
      slug="markup-margin-calculator"
      guide={
        <>
          <h2>The difference in one line</h2>
          <p>Markup is profit as a share of your cost; margin is profit as a share of the selling price. A 20% markup on ₹50,000 gives a ₹60,000 price and ₹10,000 profit, which is a 16.7% margin.</p>
          <h2>When it matters</h2>
          <p>If you aim for a 20% margin but apply a 20% markup, you earn less than you planned on every booking. Pick the number you&rsquo;re targeting, then let the calculator give you the other one.</p>
        </>
      }
    >
      <MarkupMarginCalculator />
    </ToolPage>
  );
}
