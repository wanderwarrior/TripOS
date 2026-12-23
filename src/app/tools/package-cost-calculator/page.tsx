import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import Link from "next/link";
import { ToolPage } from "@/components/tools/tool-page";
import { PackageCostCalculator } from "@/components/tools/package-cost-calculator";

export const metadata: Metadata = pageMeta({
  title: "Tour package cost calculator (free)",
  description: "Free tour package costing calculator for travel agents: supplier costs, markup, discount, rounding, GST, per-traveller price and real margin.",
  path: "/tools/package-cost-calculator",
});

export default function Page() {
  return (
    <ToolPage
      slug="package-cost-calculator"
      guide={
        <>
          <h2>How to use it</h2>
          <p>Enter what each supplier charges you, as one line per hotel, transfer or activity, or a single line for a DMC&rsquo;s all-in land package. Set your markup as a percentage, add a fixed amount if you charge a service fee, and choose how to round the final price.</p>
          <p>The panel shows the selling price, what the client pays with GST, the price per traveller, and your profit as a margin of the selling price, which is the number to compare with other agents.</p>
          <h2>Why round up</h2>
          <p>Rounding up to the nearest ₹500 keeps prices clean and adds a little to your profit; rounding down quietly takes it away. The rounding line shows exactly how much it adds.</p>
          <p>Want the reasoning behind markup, margin and GST? Read <Link className="underline" href="/tour-package-costing">tour package costing</Link>.</p>
        </>
      }
    >
      <PackageCostCalculator />
    </ToolPage>
  );
}
