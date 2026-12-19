"use client";

import Link from "next/link";
import { useState } from "react";
import { computePricing } from "@/types";
import { TRIP_STYLES } from "@/lib/proposal-branding";
import { standardStarterPrice } from "@/lib/plans";

const lessons = ["Enquiry", "Design", "Price", "Share"];
const money = (n:number) => "₹" + n.toLocaleString("en-IN");

export function ProposalLesson({signedIn = false}:{signedIn?:boolean}) {
  const [step, next] = useState(0);
  const [theme, change] = useState(0);
  const [cost, edit] = useState("60000");
  const [markup, adjust] = useState(15);
  const style = TRIP_STYLES[theme];
  const price = computePricing({items:[{id:"package",category:"Other",label:"Package",cost:Number(cost)}],markupPct:markup});
  return <section id="practice" className="mx-auto my-12 max-w-5xl px-4 scroll-mt-24 text-ink">
    <p className="tc-eyebrow gold">Interactive guide · Sample trip</p>
    <h2 className="mt-3 font-display text-3xl md:text-4xl">Practise your first proposal</h2>
    <p className="mt-2 text-sm text-muted">Try each step here. Nothing is sent or saved, and your free itinerary stays available.</p>
    <div className="mt-6 rounded-2xl border bg-paper overflow-hidden shadow-sm">
      <div className="grid grid-cols-4 border-b">{lessons.map((label,i) =>
        <button key={label} type="button" aria-current={step===i?"step":undefined} onClick={()=>next(i)}
          className={`py-4 text-xs sm:text-sm font-medium ${step===i?"bg-ink text-white":"hover:bg-paper"}`}>
          <span className="hidden sm:inline">{i+1} · </span>{label}
        </button>)}</div>
      <div className="grid md:grid-cols-2">
        <div className="p-5 md:p-8 flex flex-col justify-between gap-5">
          {step===0 && <div><h3 className="font-display text-2xl">Start with the request</h3>
            <blockquote className="my-4 rounded-xl bg-ok-soft p-4 text-sm leading-relaxed">“We’re two people looking for three nights in Udaipur. Include breakfast, airport transfers and a sunset boat ride. Budget ₹75,000.”</blockquote>
            <p className="text-sm text-muted">Paste a similar message into your dashboard. Check the generated day plan against the request before sending.</p></div>}
          {step===1 && <div><h3 className="font-display text-2xl">Match the occasion</h3>
            <p className="text-sm text-muted my-3">Pick a style to change the sample cover. Your real trip saves this choice automatically.</p>
            <div className="flex flex-wrap gap-2">{TRIP_STYLES.map((s,i)=><button type="button" aria-pressed={i===theme} className="rounded-lg border px-3 py-2 text-sm aria-pressed:border-ink" key={s.id} onClick={()=>change(i)}>{s.name}</button>)}</div></div>}
          {step===2 && <div><h3 className="font-display text-2xl">Set your selling price</h3>
            <label className="block mt-4 text-sm">Total supplier cost (₹)<input inputMode="numeric" className="block border rounded-lg p-2 mt-1 w-full" value={cost} onChange={e=>edit(e.target.value.replace(/\D/g,"").slice(0,8))}/></label>
            <label className="block my-3 text-sm">Markup · {markup}%<input className="block w-full my-2" type="range" min="0" max="50" value={markup} onChange={e=>adjust(Number(e.target.value))}/></label>
            <p className="text-sm">Your gross margin in rupees is {money(price.profit)}. Only the selling price appears on the sample.</p></div>}
          {step===3 && <div><h3 className="font-display text-2xl">Review before sending</h3>
            <ol className="my-4 space-y-2 list-decimal pl-5 text-sm leading-relaxed">
              <li>Choose a monthly plan in Billing and approve recurring payments on Razorpay.</li>
              <li>Reopen the saved trip. In Plan &amp; Quote, enter your real costs and markup, then press Save.</li>
              <li>Check the proposal preview. Use Share link to copy the URL into WhatsApp or download the PDF.</li>
            </ol><p className="text-sm text-muted">A copied link works without a WhatsApp integration.</p></div>}
          {step<3 ? <button className="self-start rounded-lg bg-ink px-5 py-3 text-white text-sm" type="button" onClick={()=>next(step+1)}>Next · {lessons[step+1]} →</button> :
            <Link className="self-start rounded-lg bg-ink px-5 py-3 text-white text-sm" href={signedIn?"/dashboard":"/signup"}>{signedIn?"Open my dashboard":"Build my free itinerary"} →</Link>}
        </div>
        <div className="m-4 rounded-xl overflow-hidden self-center" style={{background:style.tintColor}}>
          <div className={`p-6 ${style.theme==="editorial"?"text-center":""}`} style={{background:style.surfaceColor,color:style.accentColor}}>
            <p className="text-xs uppercase tracking-widest">Your agency · Sample</p>
            <p className={`mt-6 text-white text-4xl ${style.theme==="minimal"?"font-medium":"font-display"}`}>Udaipur</p>
            <p className="mt-2 text-sm">3 nights · 2 travellers</p>
          </div>
          <div className="p-5 text-sm">
            <p className="font-semibold">Day 1 · Sunset on Lake Pichola</p>
            <p className="text-muted mt-2">Airport pick-up, hotel check-in and an evening boat ride.</p>
            <p className="border-t mt-4 pt-4 flex justify-between gap-2 flex-wrap" aria-live="polite">{step<2 ? "Breakfast and transfers included" : <><span>Client total</span><strong>{money(price.sellingPrice)}</strong></>}</p>
          </div>
        </div>
      </div>
    </div>
    <p className="text-center mt-4 text-sm text-muted">Your first itinerary is free, then a 7-day free trial. Plans from {standardStarterPrice}/month per agency.</p>
  </section>;
}
