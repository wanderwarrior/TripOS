"use client";

// Section 6. Profit calculator: supplier cost, markup and a discount in, the
// selling price, profit and real margin out. It runs on computePricing, the
// same function that prices every tripOS quote (markup, then discount, then
// rounding up), so it never disagrees with the product.

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, TrendingDown } from "lucide-react";
import { computePricing } from "@/types";
import { track, trackOncePerSession } from "@/lib/track";
import { inr, rangeFill } from "./home-ui";

const ROUNDS = [0, 100, 500, 1000];

function Field({ id, label, value, children, className }: { id: string; label: string; value: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="flex items-baseline justify-between gap-3 text-[15px] font-medium text-ink">
        {label} <span className="font-mono text-[16px] font-semibold tabular-nums">{value}</span>
      </label>
      {children}
    </div>
  );
}

export function ProfitCalculator({ isAuthed }: { isAuthed: boolean }) {
  const [cost, setCost] = useState(52000);
  const [markup, setMarkup] = useState(15);
  const [discount, setDiscount] = useState(0);
  const [roundTo, setRoundTo] = useState(0);
  const [travellers, setTravellers] = useState(2);
  const [gst, setGst] = useState(false);
  const used = () => trackOncePerSession("tool_used", "home_profit_calculator", { tool: "home_profit_calculator" });

  const items = [{ id: "c", category: "Package" as const, label: "Package", cost }];
  const before = computePricing({ items, markupPct: markup, roundTo });
  const gross = before.totalCost + before.markupAmount;
  const d = Math.min(discount, gross);
  const discountPct = gross > 0 ? (d / gross) * 100 : 0;
  const p = computePricing({ items, markupPct: markup, discountPct, roundTo });
  const margin = p.sellingPrice > 0 ? (p.profit / p.sellingPrice) * 100 : 0;
  const lost = before.profit - p.profit;
  const gstAmt = Math.round(p.sellingPrice * 0.05);

  // the bar: cost | profit | the part of the profit the discount took
  const scale = Math.max(before.sellingPrice, cost, 1);
  const w = (n: number) => `${Math.max(0, (n / scale) * 100)}%`;

  return (
    <section id="profit" aria-labelledby="profit-title" className="scroll-mt-16 bg-canvas py-20 md:py-28">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 md:px-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">Profit calculator</p>
          <h2 id="profit-title" className="mt-3 text-balance font-display text-[2rem] leading-[1.08] tracking-tight text-ink sm:text-[2.6rem] md:text-5xl">
            Know your profit before you send the price.
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-2 md:text-lg">
            Enter your cost and your markup. See your profit. Then see how much a discount takes away.
          </p>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-2 md:text-lg">tripOS does this on every quotation. Your customer sees only the final price.</p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href={isAuthed ? "/trips/new" : "/signup"}
              onClick={() => !isAuthed && track("cta_clicked", { cta: "profit_calc" })}
              className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3.5 text-[15px] font-semibold text-[var(--on-dark)] transition hover:bg-ink/90"
            >
              Price my next quotation <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/tools/markup-margin-calculator" className="text-[14px] font-medium text-ink underline decoration-[var(--gold-line)] underline-offset-4 hover:decoration-ink">
              Full markup calculator
            </Link>
          </div>
        </div>

        <div className="rounded-3xl border border-line bg-paper p-5 shadow-lift sm:p-7">
          <div className="grid gap-6 sm:grid-cols-2">
            <Field id="pc-cost" label="Supplier cost" value={inr(cost)}>
              <input
                id="pc-cost"
                type="range"
                min={5000}
                max={300000}
                step={500}
                value={cost}
                onChange={(e) => { setCost(Number(e.target.value)); used(); }}
                className="tc-range mt-3 w-full"
                style={rangeFill(cost, 5000, 300000)}
              />
            </Field>
            <Field id="pc-markup" label="Your markup" value={`${markup}%`}>
              <input
                id="pc-markup"
                type="range"
                min={0}
                max={40}
                step={0.5}
                value={markup}
                onChange={(e) => { setMarkup(Number(e.target.value)); used(); }}
                className="tc-range mt-3 w-full"
                style={rangeFill(markup, 0, 40)}
              />
            </Field>
            <Field id="pc-discount" label="Discount you give" value={inr(d)} className="sm:col-span-2">
              <input
                id="pc-discount"
                type="range"
                min={0}
                max={15000}
                step={500}
                value={discount}
                onChange={(e) => { setDiscount(Number(e.target.value)); used(); }}
                className="tc-range tc-range-bad mt-3 w-full"
                style={rangeFill(discount, 0, 15000)}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="self-center text-[12px] text-muted">Your customer says:</span>
                {[1000, 2000, 5000].map((n) => (
                  <button key={n} type="button" onClick={() => { setDiscount(n); used(); }} className="rounded-full px-2.5 py-1 text-[12px] font-medium text-ink ring-1 ring-line transition hover:ring-line-2">
                    “{inr(n)} kam karo”
                  </button>
                ))}
              </div>
            </Field>
            <div>
              <p className="text-[15px] font-medium text-ink">Round off to</p>
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Round off to">
                {ROUNDS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={roundTo === r}
                    onClick={() => { setRoundTo(r); used(); }}
                    className={`rounded-full px-2.5 py-1 text-[12.5px] font-medium ring-1 transition ${roundTo === r ? "bg-ink text-[var(--on-dark)] ring-ink" : "text-ink ring-line hover:ring-line-2"}`}
                  >
                    {r ? inr(r) : "Exact"}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 text-[15px] font-medium text-ink sm:items-end">
              <span id="pc-trav">Travellers</span>
              <span role="group" aria-labelledby="pc-trav" className="inline-flex items-center rounded-full ring-1 ring-line">
                <button type="button" aria-label="Fewer travellers" onClick={() => setTravellers((t) => Math.max(1, t - 1))} className="h-10 w-10 rounded-full text-lg leading-none hover:bg-ink/5">−</button>
                <span className="w-7 text-center font-mono tabular-nums" aria-live="polite">{travellers}</span>
                <button type="button" aria-label="More travellers" onClick={() => setTravellers((t) => Math.min(40, t + 1))} className="h-10 w-10 rounded-full text-lg leading-none hover:bg-ink/5">+</button>
              </span>
            </div>
          </div>

          <div className="mt-7 rounded-2xl bg-[#0c1620] p-5 text-white sm:p-6" aria-live="polite">
            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
              <div>
                <p className="whitespace-nowrap text-[11.5px] font-semibold uppercase tracking-[0.14em] text-white/55">Selling price</p>
                <p className="mt-1 font-display text-[2rem] leading-tight tabular-nums sm:text-4xl">{inr(p.sellingPrice)}</p>
              </div>
              <div>
                <p className="whitespace-nowrap text-[11.5px] font-semibold uppercase tracking-[0.14em] text-white/55">Your profit</p>
                <p className={`mt-1 font-display text-[2rem] leading-tight tabular-nums sm:text-4xl ${p.profit > 0 ? "text-[#9fe0bd]" : "text-[#f2a596]"}`}>{inr(p.profit)}</p>
              </div>
              <div className="flex items-baseline gap-2 border-t border-white/10 pt-3">
                <p className="text-[12.5px] text-white/55">Margin</p>
                <p className="font-mono text-[15px] font-semibold tabular-nums">{margin.toFixed(1)}%</p>
              </div>
              <div className="flex items-baseline gap-2 border-t border-white/10 pt-3">
                <p className="text-[12.5px] text-white/55">Per person</p>
                <p className="font-mono text-[15px] font-semibold tabular-nums">{inr(p.sellingPrice / travellers)}</p>
              </div>
            </div>

            <div className="mt-5" aria-hidden>
              <div className="flex h-3 overflow-hidden rounded-full bg-white/10">
                <span className="h-full bg-white/35" style={{ width: w(cost) }} />
                <span className="h-full bg-[#9fe0bd]" style={{ width: w(Math.max(0, p.profit)) }} />
                <span className="h-full bg-[repeating-linear-gradient(135deg,#f2a596_0_4px,#c8705f_4px_8px)]" style={{ width: w(Math.max(0, lost)) }} />
              </div>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-white/55">
                <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-white/35" /> Cost</span>
                <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#9fe0bd]" /> Profit</span>
                {lost > 0 ? <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-[#f2a596]" /> Given away as discount</span> : null}
              </p>
            </div>

            <p className="mt-4 flex items-start gap-2 border-t border-white/10 pt-4 text-[14.5px] leading-snug text-white/85">
              {p.profit <= 0 ? (
                <><TrendingDown className="mt-0.5 h-4 w-4 shrink-0 text-[#f2a596]" /> At this price you lose money on the trip.</>
              ) : lost > 0 ? (
                <><TrendingDown className="mt-0.5 h-4 w-4 shrink-0 text-[#f2a596]" /> A {inr(d)} discount cuts your profit from {inr(before.profit)} to {inr(p.profit)}.</>
              ) : (
                <>You keep {inr(p.profit)} on a {inr(p.sellingPrice)} price.</>
              )}
            </p>

            <label className="mt-4 flex items-center justify-between gap-3 text-[13px] text-white/70">
              <span className="inline-flex items-center gap-2">
                <input type="checkbox" checked={gst} onChange={(e) => setGst(e.target.checked)} className="h-4 w-4 accent-[#e3c98f]" />
                Add 5% GST
              </span>
              {gst ? <span className="font-mono tabular-nums text-white">Customer pays {inr(p.sellingPrice + gstAmt)}</span> : null}
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
