// Section 12. The close: one promise, one action, and what happens after the
// click, so signing up feels small.

import { ArrowRight, Play } from "lucide-react";
import { TrackedLink } from "@/components/tracked-link";
import { FilmButton } from "./film-dialog";

const NEXT = [
  ["Sign up", "Agency name, your name, email, WhatsApp number and a password. No card."],
  ["Add the enquiry", "Paste the customer's message or upload the supplier PDF."],
  ["Check, price, send", "Change anything, add your markup and send it on WhatsApp."],
];

export function FinalCta({ isAuthed }: { isAuthed: boolean }) {
  return (
    <section id="start" aria-labelledby="final-title" className="relative isolate overflow-hidden bg-[#0a131c] py-20 text-white md:py-28">
      <div aria-hidden className="marketing-hero-grid absolute inset-0 -z-10 opacity-60" />
      <div className="mx-auto max-w-4xl px-5 text-center md:px-10">
        <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-[#e3c98f]">Start today</p>
        <h2 id="final-title" className="mt-4 text-balance font-display text-[2.3rem] leading-[1.05] tracking-tight sm:text-5xl md:text-6xl">
          Try it on your <span className="italic text-[#e3c98f]">next enquiry.</span>
        </h2>
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {isAuthed ? (
            <TrackedLink
              href="/trips/new"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#c8a96a] px-7 py-4 text-[16px] font-semibold text-[#1a1205] transition hover:bg-[#d6b97f] sm:w-auto"
            >
              Create a quotation <ArrowRight className="h-5 w-5" />
            </TrackedLink>
          ) : (
            <TrackedLink
              href="/signup"
              event={{ cta: "final_cta" }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#c8a96a] px-7 py-4 text-[16px] font-semibold text-[#1a1205] transition hover:bg-[#d6b97f] sm:w-auto"
            >
              Create my first quotation free <ArrowRight className="h-5 w-5" />
            </TrackedLink>
          )}
          <FilmButton
            cta="final_watch"
            className="inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-4 text-[15px] font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/[0.06] sm:w-auto"
          >
            <Play className="h-4 w-4 fill-current" /> Watch how it works
          </FilmButton>
        </div>
        {!isAuthed && <p className="mt-4 text-[14px] text-white/60">No card needed for your first quotation.</p>}

        <ol className="mx-auto mt-12 grid max-w-3xl gap-3 text-left sm:grid-cols-3">
          {NEXT.map(([t, b], i) => (
            <li key={t} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#e3c98f] text-[12px] font-bold text-[#1a1205]">{i + 1}</span>
              <p className="mt-3 text-[15px] font-semibold">{t}</p>
              <p className="mt-1 text-[13.5px] leading-relaxed text-white/65">{b}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
