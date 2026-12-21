"use client";

// Free package costing calculator. Uses the same pricing maths as tripOS
// quotes (computePricing), runs in the browser and stores nothing.

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { computePricing, type LineItemCategory } from "@/types";
import { formatPlanPrice } from "@/lib/plans";
import { track } from "@/lib/track";

const CATS: LineItemCategory[] = ["Hotel", "Transport", "Activities", "Flights", "Package", "Other"];
const money = (n: number) => formatPlanPrice(Math.round(n));
const field = "h-10 w-full rounded-[9px] border border-line bg-paper px-3 text-sm focus:border-[var(--gold-line)] focus:outline-none";

type Row = { id: string; category: LineItemCategory; label: string; cost: string };

export function PackageCostCalculator() {
  const [rows, setRows] = useState<Row[]>([
    { id: "1", category: "Hotel", label: "Hotels, 5 nights", cost: "38000" },
    { id: "2", category: "Transport", label: "Airport transfers and cab", cost: "9000" },
    { id: "3", category: "Activities", label: "Sightseeing", cost: "6000" },
  ]);
  const [travellers, setTravellers] = useState("2");
  const [markup, setMarkup] = useState("15");
  const [fixed, setFixed] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [roundTo, setRoundTo] = useState("500");
  const [gst, setGst] = useState<"none" | "5" | "18fee">("5");
  const used = useRef(false);

  const r = useMemo(
    () =>
      computePricing({
        items: rows.map((x) => ({ id: x.id, category: x.category, label: x.label, cost: Number(x.cost) || 0 })),
        markupPct: Number(markup) || 0,
        markupFixed: Number(fixed) || 0,
        discountPct: Number(discount) || 0,
        roundTo: Number(roundTo) || 0,
      }),
    [rows, markup, fixed, discount, roundTo],
  );
  const pax = Math.max(1, Number(travellers) || 1);
  const tax = gst === "5" ? r.sellingPrice * 0.05 : gst === "18fee" ? r.profit * 0.18 : 0;
  const total = r.sellingPrice + tax;
  const margin = r.sellingPrice > 0 ? (r.profit / r.sellingPrice) * 100 : 0;

  useEffect(() => {
    if (used.current) return;
    if (rows.some((x) => x.cost !== "" && !["38000", "9000", "6000"].includes(x.cost))) {
      used.current = true;
      track("tool_used", { tool: "package_cost_calculator" });
    }
  }, [rows]);

  const set = (id: string, patch: Partial<Row>) => setRows((rs) => rs.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="rounded-2xl border border-line bg-paper p-5">
        <p className="text-sm font-medium text-ink">Your costs (what suppliers charge you)</p>
        <div className="mt-3 space-y-2">
          {rows.map((x) => (
            <div key={x.id} className="grid grid-cols-[110px_1fr_120px_36px] gap-2">
              <select aria-label="Category" value={x.category} onChange={(e) => set(x.id, { category: e.target.value as LineItemCategory })} className={field}>
                {CATS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <input aria-label="Description" value={x.label} onChange={(e) => set(x.id, { label: e.target.value })} className={field} />
              <input aria-label="Cost in rupees" inputMode="numeric" value={x.cost} onChange={(e) => set(x.id, { cost: e.target.value.replace(/[^\d.]/g, "") })} className={`${field} text-right font-mono`} />
              <button type="button" aria-label="Remove line" onClick={() => setRows((rs) => rs.filter((y) => y.id !== x.id))} className="flex items-center justify-center text-muted hover:text-ink">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setRows((rs) => [...rs, { id: String(Date.now()), category: "Other", label: "", cost: "" }])}
          className="mt-3 inline-flex items-center gap-1.5 text-sm text-ink underline underline-offset-4"
        >
          <Plus className="h-4 w-4" /> Add a cost
        </button>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <label className="text-xs text-muted">Travellers<input inputMode="numeric" value={travellers} onChange={(e) => setTravellers(e.target.value.replace(/\D/g, ""))} className={`${field} mt-1`} /></label>
          <label className="text-xs text-muted">Markup %<input inputMode="decimal" value={markup} onChange={(e) => setMarkup(e.target.value.replace(/[^\d.]/g, ""))} className={`${field} mt-1`} /></label>
          <label className="text-xs text-muted">Fixed markup ₹<input inputMode="numeric" value={fixed} onChange={(e) => setFixed(e.target.value.replace(/\D/g, ""))} className={`${field} mt-1`} /></label>
          <label className="text-xs text-muted">Discount %<input inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value.replace(/[^\d.]/g, ""))} className={`${field} mt-1`} /></label>
          <label className="text-xs text-muted">
            Round up to
            <select value={roundTo} onChange={(e) => setRoundTo(e.target.value)} className={`${field} mt-1`}>
              <option value="0">Exact</option>
              <option value="100">₹100</option>
              <option value="500">₹500</option>
              <option value="1000">₹1,000</option>
            </select>
          </label>
          <label className="text-xs text-muted">
            GST (illustrative)
            <select value={gst} onChange={(e) => setGst(e.target.value as typeof gst)} className={`${field} mt-1`}>
              <option value="5">5% on package value</option>
              <option value="18fee">18% on your margin</option>
              <option value="none">Leave out</option>
            </select>
          </label>
        </div>
      </div>

      <aside className="h-fit rounded-2xl border border-[var(--gold-line)] bg-paper p-5" aria-live="polite">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Your quote</p>
        <dl className="mt-3 space-y-1.5 text-sm">
          {[
            ["Total cost", money(r.totalCost)],
            ["Markup", money(r.markupAmount)],
            ...(r.discountAmount ? [["Discount", `− ${money(r.discountAmount)}`]] : []),
            ...(r.roundingAmount ? [["Rounding", money(r.roundingAmount)]] : []),
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="font-mono">{v}</dd></div>
          ))}
          <div className="flex justify-between border-t border-line pt-2 font-medium"><dt>Selling price</dt><dd className="font-mono">{money(r.sellingPrice)}</dd></div>
          {tax > 0 && <div className="flex justify-between"><dt className="text-muted">GST</dt><dd className="font-mono">{money(tax)}</dd></div>}
          <div className="flex justify-between text-base font-semibold"><dt>Client pays</dt><dd className="font-mono">{money(total)}</dd></div>
          <div className="flex justify-between text-muted"><dt>Per traveller</dt><dd className="font-mono">{money(total / pax)}</dd></div>
        </dl>
        <div className="mt-4 rounded-lg bg-ok-soft p-3 text-sm text-ok-ink">
          Your profit {money(r.profit)} · margin {margin.toFixed(1)}% of the selling price
        </div>
        <p className="mt-3 text-[11px] text-muted">
          GST here is an illustration; how you charge it depends on your registration. Check with your accountant.
          Nothing you type leaves this page.
        </p>
      </aside>
    </div>
  );
}
