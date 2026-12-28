// Section 2. The agent's working day, drawn as the things on their screen.
// Typical scenes, not statistics: no claim about anyone's results.

import type { ReactNode } from "react";
import { ArrowDown, FileText, Lock } from "lucide-react";
import { SectionHead } from "./home-ui";
import { Reveal, RevealList } from "./reveal-list";

function Tile({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-soft">
      <div aria-hidden className="relative h-[132px] overflow-hidden border-b border-line bg-paper-2 p-3 sm:h-[150px]">{children}</div>
      <div className="p-3.5 sm:p-4">
        <h3 className="text-[15px] font-semibold leading-snug text-ink sm:text-base">{title}</h3>
        <p className="mt-1 text-[14px] leading-snug text-ink-2 sm:text-[15px]">{line}</p>
      </div>
    </li>
  );
}

function Chat({ name, text, n }: { name: string; text: string; n: number }) {
  return (
    <p className="flex items-center gap-2 border-b border-line/70 py-1.5 last:border-0">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#dff5e7] text-[9px] font-semibold text-[#1f7a4c]">{name.slice(0, 2).toUpperCase()}</span>
      <span className="min-w-0 flex-1 leading-tight">
        <b className="block truncate text-[11px] font-semibold text-ink">{name}</b>
        <span className="block truncate text-[10.5px] text-muted">{text}</span>
      </span>
      <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#25d366] px-1 text-[9px] font-bold text-white">{n}</span>
    </p>
  );
}

export function DayProblems() {
  return (
    <section aria-labelledby="day-title" className="bg-canvas py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-10">
        <Reveal>
          <SectionHead id="day-title" eyebrow="Your day today" title="Is this your day?" />
        </Reveal>

        <RevealList className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Tile title="Price requests all day" line="Every chat wants a price, right now.">
            <div className="rounded-xl bg-white px-2.5 py-1 shadow-soft">
              <Chat name="Priya S." text="Goa ka rate kya hai?" n={3} />
              <Chat name="Mr Iyer" text="Kerala package bhejo" n={1} />
              <Chat name="Neha" text="Final price kab tak?" n={5} />
            </div>
          </Tile>

          <Tile title="Supplier PDFs you can't forward" line="Their name and net rates are on every page.">
            <div className="relative mx-auto h-full w-[78%] rotate-[-2deg] rounded-md bg-white p-2.5 shadow-soft">
              <p className="text-[9px] font-bold tracking-wide text-[#1f6b5c]">ISLAND TRAILS DMC</p>
              <div className="mt-1.5 space-y-1">
                {[90, 70, 84, 60, 76].map((w, i) => <i key={i} className="block h-1.5 rounded bg-line" style={{ width: `${w}%` }} />)}
              </div>
              <p className="mt-2 flex justify-between text-[9px] text-ink"><span>Net, per adult</span><b>₹42,500</b></p>
              <span className="absolute right-2 top-[42%] rotate-[-8deg] rounded border-2 border-bad bg-white/80 px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-bad">Net rates · agents only</span>
            </div>
          </Tile>

          <Tile title="Profit on a calculator" line="One mistake and your profit is gone.">
            <div className="overflow-hidden rounded-md border border-line bg-white font-mono text-[10px] shadow-soft">
              {[
                ["", "A", "B"],
                ["2", "Cost", "44,000"],
                ["3", "Sell", "=B2*1.18"],
                ["4", "Profit", "#REF!"],
              ].map((r, i) => (
                <div key={i} className={`grid grid-cols-[18px_1fr_1.2fr] ${i === 0 ? "bg-paper-2 text-muted" : "border-t border-line/70"}`}>
                  {r.map((c, j) => (
                    <span key={j} className={`truncate px-1.5 py-[3px] ${j === 0 ? "bg-paper-2 text-center text-muted" : ""} ${c === "#REF!" ? "bg-bad-soft font-bold text-bad-ink" : ""}`}>{c}</span>
                  ))}
                </div>
              ))}
            </div>
          </Tile>

          <Tile title="“Hotel badal do, please”" line="And you make the whole itinerary again.">
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 rounded-md bg-white px-2 py-1.5 text-[10.5px] shadow-soft"><FileText className="h-3 w-3 text-[#2b5797]" /> Kerala_v4_final_FINAL.docx</p>
              <p className="rounded-md bg-white px-2 py-1.5 text-[10.5px] text-muted shadow-soft"><s>Day 2: Munnar, Tea Valley Resort</s></p>
              <p className="ml-auto w-[86%] rounded-xl rounded-tr-sm bg-[#d9fdd3] px-2 py-1.5 text-[10.5px] text-ink shadow-soft">Bhaiya pool wala hotel kar do, aur 1 din add karo 🙏</p>
            </div>
          </Tile>

          <Tile title="You forget to call back" line="The customer books with another agent.">
            <div className="mx-auto w-[80%] rotate-[2deg] rounded-sm bg-[#fff3b0] p-2.5 text-[11px] leading-snug text-[#5b4a12] shadow-soft">
              <p className="font-semibold">Call Sharma ji back</p>
              <p>Re: Kashmir, 4 people</p>
              <p className="mt-2 inline-block rounded bg-bad-ink px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-white">3 days late</p>
            </div>
          </Tile>

          <Tile title="Customers compare prices" line="Another agent quotes less, and you lose the booking.">
            <div className="space-y-1.5">
              <p className="w-[88%] rounded-xl rounded-tl-sm bg-white px-2 py-1.5 text-[10.5px] text-ink shadow-soft">Doosre agent ne ₹4,000 kam bola 🤔</p>
              <p className="w-[70%] rounded-xl rounded-tl-sm bg-white px-2 py-1.5 text-[10.5px] text-ink shadow-soft">Same hotel hai na?</p>
              <p className="ml-auto w-[54%] rounded-xl rounded-tr-sm bg-[#d9fdd3] px-2 py-1.5 text-[10.5px] text-ink shadow-soft">Ek minute…</p>
            </div>
          </Tile>

          <Tile title="Hours in Word and PDF" line="Copy, paste, fix the photos, make the PDF. Again.">
            <div className="mx-auto h-full w-[84%] rounded-md bg-white p-2.5 shadow-soft">
              <div className="flex gap-2">
                <i className="h-10 w-14 shrink-0 translate-y-1 rotate-[4deg] rounded bg-[#d7e3ea]" />
                <div className="flex-1 space-y-1 pt-0.5">
                  {[100, 80, 92].map((w, i) => <i key={i} className="block h-1.5 rounded bg-line" style={{ width: `${w}%` }} />)}
                </div>
              </div>
              <div className="mt-2.5 space-y-1">
                {[60, 96, 72].map((w, i) => <i key={i} className="ml-4 block h-1.5 rounded bg-line" style={{ width: `${w}%` }} />)}
              </div>
              <p className="mt-2 text-right font-mono text-[9px] text-muted">Page 3 of 7</p>
            </div>
          </Tile>

          <Tile title="Quotations at 11 pm" line="Because the customer wants it by morning.">
            <div className="flex h-full flex-col items-center justify-center rounded-xl bg-[#0f1b26] text-white">
              <p className="font-display text-[34px] leading-none">11:40<span className="text-lg"> pm</span></p>
              <p className="mt-2 flex items-center gap-1 text-[10.5px] text-white/60"><Lock className="h-3 w-3" /> Quotation 6 of today</p>
            </div>
          </Tile>
        </RevealList>

        <Reveal className="mt-12 text-center">
          <p className="font-display text-2xl text-ink md:text-3xl">tripOS makes this simple.</p>
          <a href="#how-it-works" className="mt-4 inline-flex items-center gap-2 text-[15px] font-semibold text-ink underline decoration-[var(--gold-line)] decoration-2 underline-offset-4 hover:decoration-ink">
            See how <ArrowDown className="h-4 w-4" />
          </a>
        </Reveal>
      </div>
    </section>
  );
}
