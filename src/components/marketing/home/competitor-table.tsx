// tripOS next to other travel tools, as each vendor describes itself on its
// own website. Moved unchanged from the old landing page.

import Link from "next/link";
import { Check, Minus, X } from "lucide-react";
import { PLANS, formatPlanPrice } from "@/lib/plans";

const COMPARE_COLS = ["tripOS", "Sembark", "helloGTX", "Travefy", "Zoho / HubSpot"] as const;

type Mark = "y" | "p" | "n";

// Every cell is checked against the vendor's own public pages (December 2026):
// sembark.com/travel-software/pricing, hellogtx.com/pricing, travefy.com/pricing,
// zoho.com/crm and hubspot.com. Text cells quote what the vendor publishes.
// Keep the "checked" date in the footnote current when you edit this.
const COMPETITOR_ROWS: { label: string; marks: (Mark | string)[] }[] = [
  { label: "AI makes the itinerary", marks: ["y", "Add-on", "y", "n", "n"] },
  { label: "Supplier PDF → your own quotation", marks: ["y", "Add-on", "n", "p", "n"] },
  { label: "GST invoices and prices in ₹", marks: ["y", "p", "y", "n", "p"] },
  { label: "Free trial without a sales call", marks: ["y", "n", "n", "y", "y"] },
  { label: "Starting price (from their website)", marks: [`${formatPlanPrice(PLANS.STARTER.priceMonthly)}/mo`, "On request + setup fee", "From ₹32,500/yr (2 users)", "From US$39/mo, billed yearly", "Free tier, then per user"] },
];

function MarkCell({ m, highlight }: { m: Mark | string; highlight?: boolean }) {
  return (
    <td className={"px-3 py-3.5 text-center " + (highlight ? "bg-gold-soft/50" : "")}>
      {m !== "y" && m !== "p" && m !== "n" ? (
        <span className={"text-xs leading-snug " + (highlight ? "font-semibold text-ink" : "text-ink/70")}>{m}</span>
      ) : m === "y" ? (
        <Check aria-label="Yes" className="mx-auto h-5 w-5 text-ok" />
      ) : m === "p" ? (
        <Minus aria-label="Partly" className="mx-auto h-4 w-4 text-muted/70" />
      ) : (
        <X aria-label="Not listed" className="mx-auto h-4 w-4 text-muted/40" />
      )}
    </td>
  );
}

export function CompetitorTable() {
  return (
    <div>
      <p className="mb-2 text-center text-[12.5px] text-muted md:hidden">Swipe to see all five →</p>
      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        {/* Focusable so keyboard users can scroll it sideways on phones. */}
        <div className="overflow-x-auto" role="region" aria-label="Comparison of travel agency tools" tabIndex={0}>
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-line bg-paper-2">
                <th scope="col" className="px-4 py-3.5 text-left font-medium text-muted">Capability</th>
                {COMPARE_COLS.map((c) => (
                  <th key={c} scope="col" className={`px-3 py-3.5 text-center font-semibold ${c === "tripOS" ? "bg-gold-soft text-gold-deep" : "font-medium text-ink/60"}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPETITOR_ROWS.map((r) => (
                <tr key={r.label} className="border-b border-line last:border-0">
                  <th scope="row" className="px-4 py-3.5 text-left font-normal text-ink/85">{r.label}</th>
                  {r.marks.map((m, i) => (
                    <MarkCell key={i} m={m} highlight={i === 0} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1"><Check className="h-3.5 w-3.5 text-ok" /> Included</span>
        <span className="inline-flex items-center gap-1"><Minus className="h-3 w-3" /> Partly</span>
        <span className="inline-flex items-center gap-1"><X className="h-3 w-3 text-muted/40" /> Not listed on their website</span>
        <Link href="/compare" className="font-medium text-ink underline underline-offset-4 hover:text-gold-deep">Compare each tool in detail</Link>
      </div>
      <p className="mx-auto mt-3 max-w-2xl text-center text-[11px] leading-relaxed text-muted">
        Checked against each vendor&apos;s public pricing and feature pages in December 2026. &ldquo;Partly&rdquo;: Sembark issues proforma invoices;
        Travefy imports bookings from PDFs; Zoho&apos;s GST invoicing is in a separate product, Zoho Books. Products change, so please check current
        details on their websites. All product names are trademarks of their respective owners.
      </p>
    </div>
  );
}
