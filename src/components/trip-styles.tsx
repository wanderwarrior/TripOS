"use client";

import { useState, useTransition } from "react";
import { Check, ArrowRight } from "lucide-react";
import { TRIP_STYLES } from "@/lib/proposal-branding";
import { setTripStyle, openPlans } from "@/server/actions/trips";
import { standardStarterPrice } from "@/lib/plans";
import { ProposalTeaser, type TeaserPreview } from "@/components/billing/proposal-teaser";

export function TripStyles({tripId, initial, preview, editable = true, locked = false, unlock}: {
  tripId:string; initial:string | null; preview?:TeaserPreview; editable?:boolean;
  /** Paywall: day 1 stays readable, the rest is blurred until a trial starts. */
  locked?:boolean;
  /** Paywall call to action shown after day 1 (and the lock hint on later days). */
  unlock?:{ label:string; note:string; when:string };
}) {
  const [selection, select] = useState(initial);
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  const style = TRIP_STYLES.find(s => s.id === selection) ?? TRIP_STYLES[0];
  function choose(id:string | null) {
    const previous = selection;
    select(id);
    setError(false);
    start(async () => {
      try { await setTripStyle(tripId, id); }
      catch { select(previous); setError(true); }
    });
  }
  const picker = <fieldset disabled={pending} className="min-w-0">
    <legend className="text-sm font-medium mb-3">{preview ? "02 / 03 · Choose a proposal style" : "Colours for this trip"}</legend>
    <div className="flex flex-wrap gap-2">
      {!preview && <button type="button" className="rounded-full px-3 py-2 text-sm border aria-pressed:bg-ink aria-pressed:text-white"
        aria-pressed={!selection} onClick={() => choose(null)}>Agency default</button>}
      {TRIP_STYLES.map(s => <button type="button" key={s.id} aria-pressed={selection === s.id}
        onClick={() => choose(s.id)} className="inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm bg-white aria-pressed:border-current">
        <span aria-hidden className="rounded-full w-4 h-4 grid place-items-center" style={{background:s.surfaceColor,color:s.accentColor}}>
          {selection === s.id && <Check size={12}/>}
        </span>{s.name}
      </button>)}
    </div>
    <p className="mt-2 text-xs text-muted" role="status">{error ? "Style could not be saved. Try again." : pending ? "Saving…" :
      selection ? "Saved for this trip. Applies to client links and PDFs." : preview ? "Select a style to save it with your itinerary." : "Using your agency’s branding."}</p>
  </fieldset>;
  if (!preview) return <details className="mb-5 rounded-xl border bg-white p-4">
    <summary className="cursor-pointer text-sm font-medium">Proposal colours · {selection ? style.name : "Agency default"}</summary>
    <div className="mt-4">{picker}</div>
  </details>;

  return <article className="mx-auto max-w-3xl print:hidden">
    {editable && picker}
    <ProposalTeaser preview={preview} style={style} locked={locked} unlock={unlock} />
    {locked && (preview.itinerary?.days.length ?? 0) > 1 && <p className="mt-3 text-center text-sm text-muted">
      Days 2 to {preview.itinerary!.days.length} open {unlock?.when ?? "with your free trial"}.</p>}
    {!locked && <form action={openPlans} className="sticky bottom-2 mt-4 rounded-xl border bg-white p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs text-muted">03 / 03 · Itinerary saved</p><h2 className="font-medium">Ready to share a link or PDF?</h2></div>
      <button disabled={pending} className="inline-flex gap-2 items-center text-sm rounded-lg bg-ink text-white px-4 py-3 disabled:opacity-50">
        See plans from {standardStarterPrice}/month <ArrowRight size={16}/>
      </button>
    </form>}
  </article>;
}
