"use client";

import { useState } from "react";
import { formatPlanPrice } from "@/lib/plans";

const field = "mt-1 h-10 w-full rounded-[9px] border border-line bg-paper px-3 text-sm focus:border-[var(--gold-line)] focus:outline-none";

/** Markup ↔ margin, both ways, on a real cost. Browser-only. */
export function MarkupMarginCalculator() {
  const [cost, setCost] = useState("50000");
  const [mode, setMode] = useState<"markup" | "margin">("markup");
  const [pct, setPct] = useState("20");
  const c = Number(cost) || 0;
  const p = Math.min(Number(pct) || 0, mode === "margin" ? 95 : 1000);
  const price = mode === "markup" ? c * (1 + p / 100) : c / (1 - p / 100);
  const profit = price - c;
  const markup = c > 0 ? (profit / c) * 100 : 0;
  const margin = price > 0 ? (profit / price) * 100 : 0;
  return (
    <div className="rounded-2xl border border-line bg-paper p-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-muted">Your cost ₹<input inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value.replace(/\D/g, ""))} className={field} /></label>
        <label className="text-xs text-muted">
          I want a
          <select value={mode} onChange={(e) => setMode(e.target.value as "markup" | "margin")} className={field}>
            <option value="markup">markup of</option>
            <option value="margin">margin of</option>
          </select>
        </label>
        <label className="text-xs text-muted">Percent<input inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value.replace(/[^\d.]/g, ""))} className={field} /></label>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 text-center sm:grid-cols-4" aria-live="polite">
        {[
          ["Selling price", formatPlanPrice(Math.round(price))],
          ["Profit", formatPlanPrice(Math.round(profit))],
          ["Markup on cost", `${markup.toFixed(1)}%`],
          ["Margin on price", `${margin.toFixed(1)}%`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-paper-2 p-3">
            <dt className="text-[11px] text-muted">{k}</dt>
            <dd className="mt-1 font-mono text-lg text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
