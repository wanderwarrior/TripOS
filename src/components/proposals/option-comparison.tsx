// Customer-facing comparison of package options (Budget / Standard / Premium).
// Selling prices only. Server component: choosing an option is a link
// (?option=<id>), so it works without JavaScript and in every template.

import { taxRows } from "@/lib/proposal-taxes";
import Link from "next/link";
import { Check, Star, Tag } from "lucide-react";
import { comparisonRows, upgradeDelta, OPTION_BADGES, type CustomerOption } from "@/lib/package-options";
import { formatINR } from "@/lib/utils";
import { hasYoungTravellers, partyLabel, type TravelParty } from "@/lib/travel-party";

export function OptionComparison({
  options,
  selectedId,
  acceptedId,
  hrefFor,
  travelers,
  party = null,
}: {
  options: CustomerOption[];
  selectedId: string;
  acceptedId: string | null;
  hrefFor: (id: string) => string;
  travelers: number;
  /** Who is travelling (see lib/travel-party). With children, totals replace per-person prices. */
  party?: TravelParty | null;
}) {
  const rows = comparisonRows(options);
  // Children's prices differ: a total divided by heads would mislead.
  const perHead = !hasYoungTravellers(party);
  const forWhom = party ? partyLabel(party) : `${travelers} ${travelers === 1 ? "traveller" : "travellers"}`;
  const cols = options.length;
  if (acceptedId) {
    const o = options.find((x) => x.id === acceptedId) ?? options[0];
    return (
      <section aria-label="Your package" className="rounded-xl border border-ok/30 bg-ok-soft p-5 md:p-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ok">Your package</p>
        <p className="mt-1 font-display text-2xl text-ink">{o.name}</p>
        {o.pricing ? (
          <p className="mt-1 text-sm text-muted">
            {formatINR(o.pricing.total)} total{perHead ? ` · ${formatINR(o.pricing.perPerson)} per person` : ""} ({forWhom})
            {taxRows(o.pricing.taxes).tag ? ` ${taxRows(o.pricing.taxes).tag}` : ""}
          </p>
        ) : null}
      </section>
    );
  }
  return (
    <section aria-labelledby="options-title" className="space-y-5">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">Choose your package</p>
        <h2 id="options-title" className="mt-1 font-display text-2xl text-ink md:text-3xl">
          {cols} ways to take this trip
        </h2>
        <p className="mt-1 text-sm text-muted">Same journey, different stays and extras. Pick one to see its day-by-day and accept it.</p>
      </div>

      <div className={`grid gap-3 ${cols >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"} ${cols === 4 ? "lg:grid-cols-4" : ""}`}>
        {options.map((o, i) => {
          const selected = o.id === selectedId;
          const delta = upgradeDelta(options, i);
          return (
            <Link
              key={o.id}
              href={hrefFor(o.id)}
              scroll={false}
              aria-current={selected ? "true" : undefined}
              className={`relative flex flex-col rounded-xl border bg-white p-4 text-left transition-shadow hover:shadow-lift md:p-5 ${
                selected ? "border-ink ring-2 ring-ink" : "border-line"
              }`}
            >
              {o.badge ? (
                <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-semibold text-[var(--on-dark)]">
                  {o.badge === "RECOMMENDED" ? <Star className="h-3 w-3" /> : <Tag className="h-3 w-3" />}
                  {OPTION_BADGES[o.badge]}
                </span>
              ) : null}
              <span className="font-display text-xl text-ink">{o.name}</span>
              {o.pricing ? (
                <>
                  <span className="mt-2 text-2xl font-semibold tabular-nums text-ink">{formatINR(perHead ? o.pricing.perPerson : o.pricing.total)}</span>
                  <span className="text-xs text-muted">{perHead ? `per person · ${formatINR(o.pricing.total)} total` : `total for ${forWhom}`}{taxRows(o.pricing.taxes).tag ? ` ${taxRows(o.pricing.taxes).tag}` : ""}</span>
                </>
              ) : (
                <span className="mt-2 text-sm text-muted">Price on request</span>
              )}
              {delta ? <span className="mt-1 text-xs text-muted">+{formatINR(perHead ? delta.perPerson : delta.total)}{perHead ? " per person" : ""} vs the lowest option</span> : null}
              {o.highlights.length ? (
                <ul className="mt-3 space-y-1 text-sm text-ink-2">
                  {o.highlights.map((h) => (
                    <li key={h} className="flex gap-1.5"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ok" />{h}</li>
                  ))}
                </ul>
              ) : null}
              <span className={`mt-4 inline-flex items-center justify-center rounded-full px-3 py-1.5 text-xs font-semibold ${selected ? "bg-ink text-[var(--on-dark)]" : "border border-line text-ink"}`}>
                {selected ? "Showing this option" : "View this option"}
              </span>
            </Link>
          );
        })}
      </div>

      {rows.length ? (
        <>
        {/* Phones: one block per row, so a third or fourth option isn't cut off
            behind a sideways scroll. Prices are on the cards above. */}
        <div className="sm:hidden rounded-xl border border-line bg-white divide-y divide-line/70">
          {rows.map((r) => (
            <div key={r.label} className="px-4 py-3">
              <p className="text-xs font-medium text-muted">
                {r.label}
                {r.differs ? null : <span className="font-normal"> · same in every option</span>}
              </p>
              {r.differs ? (
                <dl className="mt-1.5 space-y-1">
                  {r.values.map((v, i) => (
                    <div key={i} className={`flex gap-3 text-sm ${options[i].id === selectedId ? "text-ink" : "text-ink-2"}`}>
                      <dt className="w-[34%] shrink-0 break-words font-semibold">{options[i].name}</dt>
                      <dd className="min-w-0 break-words">{v ?? "—"}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-1 text-sm text-ink-2">{r.values[0] ?? "—"}</p>
              )}
            </div>
          ))}
        </div>
        <div className="hidden sm:block overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full min-w-[520px] text-sm">
            <caption className="sr-only">What changes between the options</caption>
            <thead>
              <tr className="border-b border-line bg-canvas/60 text-left">
                <th scope="col" className="px-4 py-2.5 font-medium text-muted">Compare</th>
                {options.map((o) => (
                  <th key={o.id} scope="col" className={`px-4 py-2.5 font-semibold text-ink ${o.id === selectedId ? "bg-ink/[0.04]" : ""}`}>{o.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b border-line/70 last:border-0 align-top">
                  <th scope="row" className="px-4 py-2.5 text-left font-medium text-muted">{r.label}</th>
                  {r.values.map((v, i) => (
                    <td key={i} className={`px-4 py-2.5 ${r.differs ? "font-medium text-ink" : "text-ink-2"} ${options[i].id === selectedId ? "bg-ink/[0.04]" : ""}`}>
                      {v ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="align-top">
                <th scope="row" className="px-4 py-2.5 text-left font-medium text-muted">Price</th>
                {options.map((o) => (
                  <td key={o.id} className={`px-4 py-2.5 font-semibold tabular-nums text-ink ${o.id === selectedId ? "bg-ink/[0.04]" : ""}`}>
                    {o.pricing ? (
                      <>
                        {formatINR(o.pricing.total)}
                        {perHead ? <span className="block text-xs font-normal text-muted">{formatINR(o.pricing.perPerson)} / person</span> : null}
                        {taxRows(o.pricing.taxes).tag ? <span className="block text-xs font-normal text-muted">{taxRows(o.pricing.taxes).tag}</span> : null}
                      </>
                    ) : "On request"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <p className="border-t border-line/70 px-4 py-2 text-[11px] text-muted">Bold rows are what differs between the options.</p>
        </div>
        </>
      ) : null}
    </section>
  );
}
