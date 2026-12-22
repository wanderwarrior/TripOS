// Problem-aware section: the agent's evening, told the way they'd tell it.
// A dramatised, typical scenario, not a statistic, so it makes no claim
// about tripOS or anyone's results. It hands over to Quote Flip below.

import Link from "next/link";
import { ArrowDown } from "lucide-react";
import { Reveal, Stagger, StaggerItem } from "@/components/marketing/motion-primitives";

const NIGHT = [
  { at: "11:02 pm", text: "The DMC’s PDF lands on WhatsApp. Six pages, their logo on every one, their net rates on every line." },
  { at: "11:20 pm", text: "You retype the hotels into Word, fight the formatting, and search Google for photos that aren’t blurry." },
  { at: "12:10 am", text: "Markup on the calculator. GST? TCS? “We’ll sort that out at payment.”" },
  { at: "12:40 am", text: "You send the PDF. The reply comes back: “Bhaiya, final kitna hoga with everything?”" },
  { at: "Two days later", text: "“We’ve booked with someone else. They sent theirs first.”" },
];

export function QuoteNight({ fixHref = "#supplier-quotes", fixLabel = "See how Quote Flip fixes it" }: { fixHref?: string; fixLabel?: string }) {
  return (
    <section aria-labelledby="quote-night-title" className="bg-canvas">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-24 md:px-10 md:py-28 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
        <Reveal className="lg:sticky lg:top-28 lg:self-start">
          <p className="tc-eyebrow gold">Sound familiar?</p>
          <h2 id="quote-night-title" className="mt-3 text-balance font-display text-4xl leading-[1.08] text-ink md:text-5xl">
            It’s 11 pm. A client wants a Bali quote by morning.
          </h2>
          <p className="mt-5 max-w-md text-base leading-relaxed text-muted md:text-lg">
            The trip was never the hard part. The quote was.
          </p>
          <Link
            href={fixHref}
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-ink underline decoration-[var(--gold-line)] underline-offset-4 hover:decoration-ink"
          >
            {fixLabel} <ArrowDown className="h-4 w-4" />
          </Link>
        </Reveal>
        <Stagger className="relative">
          <div aria-hidden className="absolute bottom-3 left-[7px] top-3 w-px bg-line" />
          <div className="space-y-7">
            {NIGHT.map((m, i) => (
              <StaggerItem key={m.at} className="relative pl-9">
                <span
                  aria-hidden
                  className={
                    "absolute left-0 top-1.5 h-[15px] w-[15px] rounded-full border-2 " +
                    (i === NIGHT.length - 1 ? "border-bad bg-bad" : "border-gold bg-canvas")
                  }
                />
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-muted">{m.at}</p>
                <p className={"mt-1.5 text-lg leading-relaxed md:text-xl " + (i === NIGHT.length - 1 ? "font-semibold text-ink" : "text-ink/85")}>
                  {m.text}
                </p>
              </StaggerItem>
            ))}
          </div>
        </Stagger>
      </div>
    </section>
  );
}
