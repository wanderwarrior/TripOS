"use client";

// Section 7. Budget / Standard / Premium from both sides. The customer side is
// the real option comparison customers get on a proposal link (clicks are
// kept on this page); the agent side shows cost, price and profit per option.

import { useMemo, useState, type MouseEvent } from "react";
import { ChevronDown, Eye, Lock } from "lucide-react";
import { OptionComparison } from "@/components/proposals/option-comparison";
import { DEMO_TRIPS, demoCustomerOptions, demoPrice, type DemoTrip } from "@/lib/home-demo";
import { trackOncePerSession } from "@/lib/track";
import { BrowserFrame, SampleTag, inr } from "./home-ui";

type View = "customer" | "agent";

export function PackageCompare() {
  const [view, setView] = useState<View>("customer");
  const [tripId, setTripId] = useState<DemoTrip["id"]>("kerala");
  const [selected, setSelected] = useState("standard");
  // Phones: the full comparison is long, so it opens on request.
  const [expanded, setExpanded] = useState(false);
  const trip = DEMO_TRIPS.find((t) => t.id === tripId)!;
  const options = useMemo(() => demoCustomerOptions(trip), [trip]);
  const priced = trip.options.map((o) => ({ ...o, p: demoPrice(o.cost, trip.markupPct, trip.roundTo, trip.overseas) }));
  const std = priced.find((o) => o.id === "standard")!;
  const prem = priced.find((o) => o.id === "premium")!;
  const used = () => trackOncePerSession("tool_used", "home_packages", { tool: "home_packages" });

  // The customer view is the real component, whose options are links. Keep
  // the visitor here: a click selects the option instead of navigating.
  const keepHere = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest("a");
    const href = a?.getAttribute("href") ?? "";
    if (!href.startsWith("#pkg-")) return;
    e.preventDefault();
    setSelected(href.slice(5));
    used();
  };

  return (
    <section id="packages" aria-labelledby="packages-title" className="scroll-mt-16 bg-paper py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">Package options</p>
          <h2 id="packages-title" className="mt-3 text-balance font-display text-[2rem] leading-[1.08] tracking-tight text-ink sm:text-[2.6rem] md:text-5xl">
            Give three choices. Let your customer pick.
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-2 md:text-lg">
            Budget, Standard and Premium in one quotation. The customer picks one. You see your profit on each.
          </p>
        </div>

        <div className="mt-10 flex flex-col items-center gap-4">
          <div role="tablist" aria-label="Whose view" className="inline-flex rounded-full bg-ink/[0.06] p-1">
            {(
              [
                ["customer", "What your customer sees", Eye],
                ["agent", "What you see", Lock],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={view === id}
                aria-controls="packages-panel"
                onClick={() => { setView(id); used(); }}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold ${view === id ? "bg-ink text-[var(--on-dark)] shadow" : "text-ink hover:bg-ink/5"}`}
              >
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Sample trip">
            {DEMO_TRIPS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={t.id === tripId}
                onClick={() => { setTripId(t.id); setSelected("standard"); used(); }}
                className={`rounded-full px-3 py-1 text-[12.5px] font-medium ring-1 transition ${t.id === tripId ? "bg-gold-soft text-ink ring-[var(--gold-line)]" : "text-muted ring-line hover:text-ink"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div id="packages-panel" role="tabpanel" className="mt-8">
          <div key={view} className="tc-swap">
            {view === "customer" ? (
              <BrowserFrame url="thetripos.com/share/…">
                <div className={`relative ${expanded ? "" : "max-h-[740px] overflow-hidden md:max-h-none"}`}>
                  <div className="p-4 sm:p-6 md:p-8" onClickCapture={keepHere}>
                    <OptionComparison options={options} selectedId={selected} acceptedId={null} hrefFor={(id) => `#pkg-${id}`} travelers={trip.trip.travelers} />
                  </div>
                  {!expanded && (
                    <div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-b from-transparent via-white/90 to-white pb-5 pt-16 md:hidden">
                      <button
                        type="button"
                        onClick={() => { setExpanded(true); used(); }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2.5 text-[14px] font-semibold text-[var(--on-dark)]"
                      >
                        Show the full comparison <ChevronDown className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </BrowserFrame>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-lift">
                <div className="flex items-center justify-between gap-3 border-b border-line bg-paper-2 px-4 py-3">
                  <p className="text-[14px] font-semibold text-ink">{trip.label} · {trip.markupPct}% markup</p>
                  <span className="inline-flex items-center gap-1.5 text-[12px] text-muted"><Lock className="h-3.5 w-3.5" /> Only you see this</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-[14px]">
                    <thead>
                      <tr className="text-[12px] uppercase tracking-[0.1em] text-muted">
                        <th scope="col" className="px-4 py-3 font-semibold"><span className="sr-only">Row</span></th>
                        {priced.map((o) => (
                          <th key={o.id} scope="col" className={`px-4 py-3 font-semibold ${o.id === "standard" ? "bg-ink/[0.03] text-ink" : ""}`}>{o.name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      <tr>
                        <th scope="row" className="px-4 py-3 font-medium text-muted">Stay</th>
                        {priced.map((o) => <td key={o.id} className={`px-4 py-3 text-ink-2 ${o.id === "standard" ? "bg-ink/[0.03]" : ""}`}>{o.stay}</td>)}
                      </tr>
                      <tr>
                        <th scope="row" className="px-4 py-3 font-medium text-muted">Supplier cost</th>
                        {priced.map((o) => <td key={o.id} className={`px-4 py-3 font-mono tabular-nums text-ink ${o.id === "standard" ? "bg-ink/[0.03]" : ""}`}>{inr(o.cost)}</td>)}
                      </tr>
                      <tr>
                        <th scope="row" className="px-4 py-3 font-medium text-muted">Selling price</th>
                        {priced.map((o) => <td key={o.id} className={`px-4 py-3 font-mono font-semibold tabular-nums text-ink ${o.id === "standard" ? "bg-ink/[0.03]" : ""}`}>{inr(o.p.sellingPrice)}</td>)}
                      </tr>
                      <tr>
                        <th scope="row" className="px-4 py-3 font-medium text-muted">Your profit</th>
                        {priced.map((o) => <td key={o.id} className={`px-4 py-3 font-mono font-semibold tabular-nums text-ok-ink ${o.id === "standard" ? "bg-ink/[0.03]" : ""}`}>{inr(o.p.profit)}</td>)}
                      </tr>
                      <tr>
                        <th scope="row" className="px-4 py-3 font-medium text-muted">Margin</th>
                        {priced.map((o) => <td key={o.id} className={`px-4 py-3 font-mono tabular-nums text-ink-2 ${o.id === "standard" ? "bg-ink/[0.03]" : ""}`}>{((o.p.profit / o.p.sellingPrice) * 100).toFixed(1)}%</td>)}
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="border-t border-line bg-paper-2 px-4 py-3 text-[14px] text-ink-2">
                  If {trip.recipient.split(" ")[0]} moves up from Standard to Premium, your profit goes from <b className="font-mono text-ink">{inr(std.p.profit)}</b> to <b className="font-mono text-ok-ink">{inr(prem.p.profit)}</b>.
                </p>
              </div>
            )}
          </div>
          <div className="mt-3 flex justify-center">
            <SampleTag>{view === "customer" ? "Real tripOS customer view · sample data" : "Sample data"}</SampleTag>
          </div>
        </div>
      </div>
    </section>
  );
}
