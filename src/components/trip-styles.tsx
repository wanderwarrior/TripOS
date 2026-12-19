"use client";

import { useState, useTransition } from "react";
import { Check, ArrowRight } from "lucide-react";
import { TRIP_STYLES } from "@/lib/proposal-branding";
import type { ItineraryContent } from "@/lib/ai";
import { setTripStyle, openPlans } from "@/server/actions/trips";
import { standardStarterPrice } from "@/lib/plans";

type Preview = {
  agency: string; destination: string; days: number; travelers: number;
  itinerary: ItineraryContent | null;
};

export function TripStyles({tripId, initial, preview, editable = true, locked = false}: {
  tripId:string; initial:string | null; preview?:Preview; editable?:boolean;
  /** Paywall: day 1 stays readable, the rest is blurred until a trial starts. */
  locked?:boolean;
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
    <legend className="text-sm font-medium mb-3">{preview ? "02 / 03 · Choose a proposal style" : "Proposal style for this trip"}</legend>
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
    <summary className="cursor-pointer text-sm font-medium">Proposal design · {selection ? style.name : "Agency default"}</summary>
    <div className="mt-4">{picker}</div>
  </details>;

  const simple = style.theme === "minimal";
  const editorial = style.theme === "editorial";
  return <article className="mx-auto max-w-3xl print:hidden">
    {editable && picker}
    <div className="mt-5 rounded-2xl border overflow-hidden break-words" style={{background:style.tintColor,color:style.surfaceColor}}>
      <header className={`relative isolate overflow-hidden p-6 md:p-10 ${editorial ? "text-center" : ""}`}
        style={{background:style.surfaceColor,color:"white"}}>
        {!simple && <svg aria-hidden viewBox="0 0 300 220" className="absolute right-0 top-0 h-full opacity-20 -z-10" fill="none" stroke={style.accentColor}>
          {Array.from({length:16},(_,i)=><path key={i} d={`M${20+i*7} 240 Q40 ${110+i*4} 150 ${120-i*4} T${295+i*4} -30`}/>)}
        </svg>}
        <p className="text-xs uppercase tracking-[0.18em]" style={{color:style.accentColor}}>{preview.agency} · Private preview</p>
        <h1 className={`my-5 text-4xl md:text-6xl ${simple ? "font-semibold tracking-tight" : editorial ? "font-display italic" : "font-display"}`}>{preview.destination}</h1>
        <p className="text-sm">{preview.days} {preview.days===1?"day":"days"} · {preview.travelers} {preview.travelers===1?"traveller":"travellers"}</p>
        <p className="mt-5 text-white/85 leading-relaxed">{preview.itinerary?.summary}</p>
      </header>
      <ol className="divide-y px-6 md:px-10">
        {preview.itinerary?.days.map((day,i) => <li key={i} aria-hidden={locked && i > 0 ? true : undefined}
          className={`py-6 ${editorial ? "md:grid md:grid-cols-[100px_1fr]" : ""} ${locked && i > 0 ? "pointer-events-none select-none blur-[6px]" : ""}`}>
          <p className="text-xs uppercase tracking-widest pt-1">Day {String(i+1).padStart(2,"0")}</p>
          <div><h2 className={`my-2 text-2xl ${simple ? "font-medium":"font-display"}`}>{day.title}</h2>
          {day.city && <p className="text-sm mb-2 font-medium">{day.city}</p>}
          <p className="leading-relaxed">{day.summary}</p>
          {day.activities?.length ? <p className="mt-3 text-sm">{day.activities.join(" · ")}</p> : null}</div>
        </li>)}
      </ol>
    </div>
    {locked && (preview.itinerary?.days.length ?? 0) > 1 && <p className="mt-3 text-center text-sm text-muted">
      Days 2 to {preview.itinerary!.days.length} open when your free trial starts.</p>}
    {!locked && <form action={openPlans} className="sticky bottom-2 mt-4 rounded-xl border bg-white p-4 shadow-lg flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs text-muted">03 / 03 · Itinerary saved</p><h2 className="font-medium">Ready to share a link or PDF?</h2></div>
      <button disabled={pending} className="inline-flex gap-2 items-center text-sm rounded-lg bg-ink text-white px-4 py-3 disabled:opacity-50">
        See plans from {standardStarterPrice}/month <ArrowRight size={16}/>
      </button>
    </form>}
  </article>;
}
