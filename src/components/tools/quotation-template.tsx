"use client";

// Free quotation template: fill the form, print or save as PDF from the
// browser. Nothing is uploaded or stored.

import { useRef, useState } from "react";
import { Printer } from "lucide-react";
import { formatPlanPrice } from "@/lib/plans";
import { track } from "@/lib/track";

const field = "mt-1 w-full rounded-[9px] border border-line bg-paper px-3 py-2 text-sm focus:border-[var(--gold-line)] focus:outline-none";

export function QuotationTemplate() {
  const [f, setF] = useState({
    agency: "Your Agency Name",
    contact: "+91 98xxx xxxxx · hello@youragency.in",
    client: "Mr & Mrs Sharma",
    trip: "Kerala, 5 nights",
    dates: "12–17 Feb",
    travellers: "2 adults",
    days: "Day 1: Arrive Kochi, Fort Kochi walk\nDay 2: Drive to Munnar, tea gardens\nDay 3: Munnar sightseeing\nDay 4: Alleppey houseboat\nDay 5: Kumarakom backwaters\nDay 6: Depart Kochi",
    inclusions: "5 nights' stay with breakfast\nPrivate cab for all transfers and sightseeing\nHouseboat with all meals",
    exclusions: "Flights\nEntry tickets\nAnything not listed under inclusions",
    price: "62000",
    validity: "7 days",
  });
  const printed = useRef(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
  const price = Number(f.price.replace(/\D/g, "")) || 0;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form className="space-y-3 rounded-2xl border border-line bg-paper p-5 print:hidden" onSubmit={(e) => e.preventDefault()}>
        {(
          [
            ["agency", "Agency name"],
            ["contact", "Phone and email"],
            ["client", "Client"],
            ["trip", "Trip"],
            ["dates", "Dates"],
            ["travellers", "Travellers"],
            ["price", "Total price ₹"],
            ["validity", "Quote valid for"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="block text-xs text-muted">
            {label}
            <input value={f[k]} onChange={set(k)} className={field} />
          </label>
        ))}
        {(
          [
            ["days", "Day by day (one per line)"],
            ["inclusions", "Inclusions (one per line)"],
            ["exclusions", "Exclusions (one per line)"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="block text-xs text-muted">
            {label}
            <textarea rows={4} value={f[k]} onChange={set(k)} className={field} />
          </label>
        ))}
        <button
          type="button"
          onClick={() => {
            if (!printed.current) {
              printed.current = true;
              track("tool_used", { tool: "quotation_template" });
            }
            window.print();
          }}
          className="inline-flex items-center gap-2 rounded-full bg-inkwash px-5 py-2.5 text-sm font-semibold text-[var(--on-dark)]"
        >
          <Printer className="h-4 w-4" /> Print or save as PDF
        </button>
      </form>

      <article id="quote-sheet" className="rounded-2xl border border-line bg-white p-8 text-[#1a1a1a] shadow-soft print:border-0 print:p-0 print:shadow-none">
        <header className="flex items-start justify-between border-b border-[#e6e1d7] pb-4">
          <div>
            <p className="text-xl font-semibold">{f.agency}</p>
            <p className="text-xs text-[#6b6458]">{f.contact}</p>
          </div>
          <p className="text-right text-xs uppercase tracking-[0.18em] text-[#6b6458]">Quotation</p>
        </header>
        <section className="mt-5 grid grid-cols-2 gap-2 text-sm">
          <p><span className="text-[#6b6458]">For:</span> {f.client}</p>
          <p><span className="text-[#6b6458]">Trip:</span> {f.trip}</p>
          <p><span className="text-[#6b6458]">Dates:</span> {f.dates}</p>
          <p><span className="text-[#6b6458]">Travellers:</span> {f.travellers}</p>
        </section>
        <h3 className="mt-6 text-sm font-semibold uppercase tracking-wider">Itinerary</h3>
        <ol className="mt-2 space-y-1 text-sm">{lines(f.days).map((d) => <li key={d}>{d}</li>)}</ol>
        <div className="mt-6 grid grid-cols-2 gap-6 text-sm">
          <div>
            <h3 className="font-semibold uppercase tracking-wider">Includes</h3>
            <ul className="mt-2 list-disc space-y-1 pl-4">{lines(f.inclusions).map((d) => <li key={d}>{d}</li>)}</ul>
          </div>
          <div>
            <h3 className="font-semibold uppercase tracking-wider">Excludes</h3>
            <ul className="mt-2 list-disc space-y-1 pl-4">{lines(f.exclusions).map((d) => <li key={d}>{d}</li>)}</ul>
          </div>
        </div>
        <div className="mt-6 flex items-baseline justify-between border-t border-[#e6e1d7] pt-4">
          <p className="text-sm text-[#6b6458]">Total package price</p>
          <p className="text-2xl font-semibold">{formatPlanPrice(price)}</p>
        </div>
        <p className="mt-2 text-xs text-[#6b6458]">Valid for {f.validity}. Prices subject to availability at the time of booking.</p>
      </article>
    </div>
  );
}
