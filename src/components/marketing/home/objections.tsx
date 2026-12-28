// Section 11. Trust and objections: four facts that answer the biggest
// worries, what agency owners say (approved quotes only, lib/reviews), the
// questions agents ask (the same list feeds the FAQ JSON-LD, so every answer
// is in the HTML, open or closed) and how tripOS compares with other tools.

import { EyeOff, Lock, MessageCircle, Plus, UserCheck } from "lucide-react";
import { MARKETING_FAQS, TOP_FAQ_COUNT, type FaqItem } from "@/lib/faq-content";
import { Testimonials } from "@/components/marketing/testimonials";
import { REVIEWS } from "@/lib/reviews";
import { CompetitorTable } from "./competitor-table";

const FACTS = [
  { icon: EyeOff, title: "Your rates stay private", body: "Customers see only your selling price. Never your cost, markup or supplier." },
  { icon: Lock, title: "Nothing is deleted", body: "If your trial or plan ends, your trips, customers and invoices stay." },
  { icon: MessageCircle, title: "Your own WhatsApp", body: "Send in one tap from your own number. Nothing to set up." },
  { icon: UserCheck, title: "No sales call", body: "Sign up yourself. No setup fee. Cancel any time in Billing." },
];

function Qa({ f, open = false }: { f: FaqItem; open?: boolean }) {
  return (
    <details className="tc-faq group border-b border-line last:border-0" open={open}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left md:px-6 [&::-webkit-details-marker]:hidden">
        <span className="text-[16px] font-semibold leading-snug text-ink md:text-[17px]">{f.q}</span>
        <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line text-gold-deep transition-transform duration-200 group-open:rotate-45">
          <Plus className="h-4 w-4" />
        </span>
      </summary>
      <p className="px-5 pb-5 text-[15px] leading-relaxed text-ink-2 md:px-6">{f.a}</p>
    </details>
  );
}

export function Objections() {
  const top = MARKETING_FAQS.slice(0, TOP_FAQ_COUNT);
  const more = MARKETING_FAQS.slice(TOP_FAQ_COUNT);
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-16 bg-canvas py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">Questions and answers</p>
          <h2 id="faq-title" className="mt-3 text-balance font-display text-[2rem] leading-[1.08] tracking-tight text-ink sm:text-[2.6rem] md:text-5xl">
            What agents ask before they start
          </h2>
        </div>

        <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FACTS.map((f) => (
            <li key={f.title} className="rounded-2xl border border-line bg-paper p-5">
              <f.icon className="h-5 w-5 text-gold-deep" />
              <p className="mt-3 text-[15px] font-semibold text-ink">{f.title}</p>
              <p className="mt-1 text-[14px] leading-relaxed text-ink-2">{f.body}</p>
            </li>
          ))}
        </ul>

        {REVIEWS.length > 0 ? (
          <div className="mt-16">
            <p className="text-center text-[12px] font-semibold uppercase tracking-[0.2em] text-muted">From agencies using tripOS, in their words</p>
            <div className="mt-6">
              <Testimonials />
            </div>
          </div>
        ) : null}

        <div className="mx-auto mt-16 max-w-3xl">
          <div className="overflow-hidden rounded-2xl border border-line bg-paper">
            {top.map((f, i) => (
              <Qa key={f.q} f={f} open={i === 0} />
            ))}
          </div>
          {more.length ? (
            <details className="group/more mt-4">
              <summary className="mx-auto flex w-max cursor-pointer list-none items-center gap-2 rounded-full px-4 py-2 text-[14px] font-medium text-ink ring-1 ring-line transition hover:ring-line-2 [&::-webkit-details-marker]:hidden">
                <Plus className="h-4 w-4 transition-transform group-open/more:rotate-45" /> {more.length} more questions about plans and switching
              </summary>
              <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-paper">
                {more.map((f) => (
                  <Qa key={f.q} f={f} />
                ))}
              </div>
            </details>
          ) : null}
        </div>

        <div className="mx-auto mt-16 max-w-5xl">
          <p className="text-center font-display text-2xl text-ink md:text-3xl">Comparing with other software?</p>
          <p className="mx-auto mt-2 max-w-xl text-center text-[15px] text-ink-2">What each one says on its own website, side by side.</p>
          <div className="mt-6">
            <CompetitorTable />
          </div>
        </div>
      </div>
    </section>
  );
}
