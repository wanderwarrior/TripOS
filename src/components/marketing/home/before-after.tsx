"use client";

// Section 3. Five everyday jobs, before and after tripOS. The "after" side is
// a real tripOS screen (sample data) wherever one exists. Tabs cycle on their
// own while the section is on screen, until the visitor picks one (never with
// reduced motion).

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowRight, BellRing, CalendarClock, Check, FileText, MessageCircle, Phone, Wallet, Layers } from "lucide-react";
import { BrowserFrame, SampleTag } from "./home-ui";

type Shot = { src: string; small: string; w: number; h: number; alt: string };

type Case = {
  id: string;
  tab: string;
  icon: typeof MessageCircle;
  from: string;
  to: string;
  line: string;
  does: string[];
  before: ReactNode;
  after: Shot | ReactNode;
};

const shot = (name: string, big: number, small: number, w: number, h: number, alt: string): Shot => ({
  src: `/media/home/shots/${name}-${big}.webp`,
  small: `/media/home/shots/${name}-${small}.webp`,
  w,
  h,
  alt,
});

function isShot(a: Shot | ReactNode): a is Shot {
  return !!a && typeof a === "object" && "src" in (a as Shot);
}

const CASES: Case[] = [
  {
    id: "enquiry",
    tab: "Enquiry → itinerary",
    icon: MessageCircle,
    from: "A WhatsApp enquiry",
    to: "A day-by-day itinerary",
    line: "Paste the customer's message. tripOS finds the place, days, people and budget. Then it writes each day for you to check.",
    does: ["Finds the trip details in the message", "Writes each day with hotel and meals", "You can change anything before sending"],
    before: (
      <div className="space-y-3">
        <div className="rounded-2xl bg-[#0b141a] p-3">
          <p className="max-w-[92%] rounded-xl rounded-tl-sm bg-[#202c33] px-3 py-2 text-[13px] leading-snug text-white/90">
            Bhaiya Kerala ka package chahiye. 2 adults, 1 child, 5 days. Budget 60k.
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white p-3">
          <p className="flex items-center gap-1.5 text-[11px] text-muted"><FileText className="h-3.5 w-3.5 text-[#2b5797]" /> Untitled document.docx</p>
          <p className="mt-3 h-4 w-px animate-pulse bg-ink" />
          <p className="mt-6 text-[12px] text-muted">You start from a blank page.</p>
        </div>
      </div>
    ),
    after: shot("days", 1200, 720, 1200, 800, "tripOS day-by-day itinerary for a 5-day Kerala trip, Day 1 Arrival Kochi to Munnar, with the hotel and meals"),
  },
  {
    id: "pdf",
    tab: "Supplier PDF → your quotation",
    icon: FileText,
    from: "The supplier's PDF",
    to: "Your own quotation",
    line: "Upload the PDF, scan or photo. tripOS finds the hotels, days and prices. It hides the supplier and puts your name on it.",
    does: ["Supplier name and net rates stay hidden", "Your logo and colours on the cover", "Send it as a link or PDF"],
    before: (
      <figure className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP with srcset; no paid image optimisation */}
        <img src="/media/home/shots/pdf-540.webp" width={540} height={643} alt="A supplier's quotation PDF with their company name, contacts and net prices" loading="lazy" decoding="async" className="w-full rounded-xl border border-line shadow-soft" />
        <figcaption className="absolute bottom-3 left-3 rounded-full bg-bad px-2.5 py-1 text-[11px] font-semibold text-white">Their logo. Their net rates.</figcaption>
      </figure>
    ),
    after: shot("cover", 1200, 720, 1200, 671, "The same Kerala trip as a branded proposal cover: a houseboat photo, 5 days, 2 adults and 1 child"),
  },
  {
    id: "price",
    tab: "Cost → price and profit",
    icon: Wallet,
    from: "Markup on a calculator",
    to: "Price, profit and per person",
    line: "Enter your costs and your markup. tripOS shows the selling price, your profit and the price per person.",
    does: ["Markup in %, a fixed amount or both", "Round off to ₹100, ₹500 or ₹1,000", "The customer sees only the final price"],
    before: (
      <div className="overflow-hidden rounded-xl border border-line bg-white font-mono text-[12px] shadow-soft">
        {[
          ["", "A", "B"],
          ["2", "Hotels", "31,200"],
          ["3", "Car", "12,800"],
          ["4", "Activities", "2,725"],
          ["5", "Total", "=SUM(B2:B4)"],
          ["6", "Sell", "=B5*1.18"],
          ["7", "Per person", "=B6/3 ??"],
        ].map((r, i) => (
          <div key={i} className={`grid grid-cols-[24px_1fr_1.15fr] ${i === 0 ? "bg-paper-2 text-muted" : "border-t border-line/70"}`}>
            {r.map((c, j) => (
              <span key={j} className={`truncate px-2 py-1.5 ${j === 0 ? "bg-paper-2 text-center text-muted" : ""} ${c.includes("??") ? "bg-bad-soft text-bad" : ""}`}>{c}</span>
            ))}
          </div>
        ))}
      </div>
    ),
    after: shot("pricing", 1138, 640, 1138, 400, "tripOS pricing panel: markup 18 percent, rounded up to 500 rupees, package price 55,500 rupees, cost 46,725, profit 8,775, 18,500 per person"),
  },
  {
    id: "options",
    tab: "One quote → 3 packages",
    icon: Layers,
    from: "Three separate files",
    to: "Budget, Standard, Premium on one link",
    line: "Give up to four choices in one quotation, each with its own hotels and price. The customer compares them and picks one.",
    does: ["Each choice has its own hotels and price", "Differences shown side by side", "The customer accepts one online"],
    before: (
      <div className="space-y-2">
        {["Kerala_budget.docx", "Kerala_standard_v2.docx", "Kerala_premium_FINAL.pdf"].map((f, i) => (
          <p key={f} className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-[13px] text-ink shadow-soft" style={{ marginLeft: i * 14 }}>
            <FileText className={`h-4 w-4 ${f.endsWith("pdf") ? "text-[#b4412c]" : "text-[#2b5797]"}`} /> {f}
          </p>
        ))}
        <p className="ml-auto mt-3 w-[82%] rounded-xl rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-[13px] text-ink">Teeno mein farak kya hai? 🤔</p>
      </div>
    ),
    after: shot("options", 1400, 800, 1400, 453, "Customer view with three options: Budget 43,500 rupees, Standard 55,500 rupees recommended, Premium 78,500 rupees"),
  },
  {
    id: "followups",
    tab: "Enquiries → follow-ups",
    icon: BellRing,
    from: "Chats and sticky notes",
    to: "Who to call today",
    line: "Give every enquiry a call-back date. tripOS shows who is late, who is due today and who is next.",
    does: ["Late, today and this week in one list", "Snooze or mark done in one tap", "Reminders on your dashboard"],
    before: (
      <div className="space-y-2">
        <div className="rounded-xl bg-white px-3 py-1 shadow-soft">
          {[["Kashmir · 4 people", "Seen 3 days ago"], ["Andaman honeymoon", "Seen yesterday"], ["Bali · family", "“Will confirm”"]].map(([a, b]) => (
            <p key={a} className="flex justify-between gap-3 border-b border-line/70 py-2 text-[12.5px] last:border-0">
              <span className="truncate font-medium text-ink">{a}</span>
              <span className="shrink-0 text-muted">{b}</span>
            </p>
          ))}
        </div>
        <p className="ml-6 w-[70%] rotate-[-2deg] rounded-sm bg-[#fff3b0] px-3 py-2 text-[12.5px] text-[#5b4a12] shadow-soft">Call Sharma ji?? Tuesday</p>
      </div>
    ),
    after: <FollowUpsMock />,
  },
];

function FollowUpsMock() {
  const groups: { title: string; tone: string; rows: [string, string, string][] }[] = [
    { title: "Overdue", tone: "text-bad", rows: [["Rakesh Sharma", "Call back about Kashmir quote", "Yesterday"]] },
    { title: "Today", tone: "text-ink", rows: [["Ananya Rao", "Send Andaman options", "11:00 am"], ["Vikram Shah", "Check if Bali dates work", "4:30 pm"]] },
    { title: "This week", tone: "text-muted", rows: [["Meera Iyer", "Remind about advance payment", "Fri"]] },
  ];
  return (
    <div className="bg-[#f7f5f0] p-4 sm:p-5">
      <p className="flex items-center gap-2 font-display text-xl text-ink"><CalendarClock className="h-5 w-5 text-gold-deep" /> Follow-ups</p>
      <div className="mt-3 space-y-3">
        {groups.map((g) => (
          <div key={g.title}>
            <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${g.tone}`}>{g.title} · {g.rows.length}</p>
            <div className="mt-1.5 divide-y divide-line/70 rounded-xl border border-line bg-white">
              {g.rows.map(([who, what, when]) => (
                <div key={who} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gold-soft text-[10px] font-semibold text-gold-deep">{who.split(" ").map((p) => p[0]).join("")}</span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[13px] font-semibold text-ink">{what}</b>
                    <span className="block truncate text-[11.5px] text-muted">{who} · {when}</span>
                  </span>
                  <span className="hidden items-center gap-1 rounded-full border border-line px-2 py-1 text-[11px] text-ink sm:inline-flex"><Phone className="h-3 w-3" /> Call</span>
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-line text-ok"><Check className="h-3.5 w-3.5" /></span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const CYCLE_MS = 6500;

export function BeforeAfter() {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  const [inView, setInView] = useState(false);
  const root = useRef<HTMLElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) setAuto(false);
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!auto || !inView) return;
    const t = setTimeout(() => setI((x) => (x + 1) % CASES.length), CYCLE_MS);
    return () => clearTimeout(t);
  }, [auto, inView, i]);

  const choose = (n: number) => {
    setAuto(false);
    setI(n);
  };

  const c = CASES[i];
  return (
    <section ref={root} id="how-it-works" aria-labelledby="ba-title" className="scroll-mt-20 bg-paper py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">Before and after</p>
          <h2 id="ba-title" className="mt-3 text-balance font-display text-[2rem] leading-[1.08] tracking-tight text-ink sm:text-[2.6rem] md:text-5xl">
            Your daily work, made simple
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-2 md:text-lg">Tap a job. See it before and after tripOS.</p>
        </div>

        <div
          role="tablist"
          aria-label="Everyday jobs"
          className="-mx-5 mt-10 flex snap-x gap-2 overflow-x-auto px-5 pb-2 md:mx-0 md:flex-wrap md:justify-center md:overflow-visible md:px-0"
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            const n = (i + (e.key === "ArrowRight" ? 1 : CASES.length - 1)) % CASES.length;
            choose(n);
            tabs.current[n]?.focus();
          }}
        >
          {CASES.map((x, n) => (
            <button
              key={x.id}
              ref={(el) => { tabs.current[n] = el; }}
              type="button"
              role="tab"
              id={`ba-tab-${x.id}`}
              aria-selected={n === i}
              aria-controls="ba-panel"
              tabIndex={n === i ? 0 : -1}
              onClick={() => choose(n)}
              className={`relative shrink-0 snap-start overflow-hidden rounded-full border px-4 py-2.5 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
                n === i ? "border-ink bg-ink text-[var(--on-dark)]" : "border-line bg-paper text-ink hover:border-line-2 hover:bg-paper-2"
              }`}
            >
              <span className="relative z-10 inline-flex items-center gap-2"><x.icon className="h-4 w-4" />{x.tab}</span>
              {n === i && auto && inView ? (
                <span aria-hidden key={`p-${i}`} className="tc-tab-progress absolute inset-x-0 bottom-0 h-[3px] origin-left bg-[#e3c98f]" style={{ animationDuration: `${CYCLE_MS}ms` }} />
              ) : null}
            </button>
          ))}
        </div>

        <div id="ba-panel" role="tabpanel" aria-labelledby={`ba-tab-${c.id}`} className="mt-8">
          <div key={c.id} className="tc-swap grid items-center gap-5 md:grid-cols-[0.82fr_auto_1.18fr] md:gap-6">
            <div className="rounded-3xl border border-dashed border-line-2 bg-canvas/70 p-4 sm:p-5">
              <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-ink/[0.06] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Before · {c.from}</p>
              {c.before}
            </div>

            <div aria-hidden className="flex items-center justify-center text-gold-deep">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gold-soft ring-1 ring-[var(--gold-line)]">
                <ArrowRight className="hidden h-5 w-5 md:block" />
                <ArrowDown className="h-5 w-5 md:hidden" />
              </span>
            </div>

            <div>
              <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-gold-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-deep">With tripOS · {c.to}</p>
              <BrowserFrame>
                {isShot(c.after) ? (
                  // eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP with srcset; no paid image optimisation
                  <img
                    src={c.after.src}
                    srcSet={`${c.after.small} ${c.after.small.match(/-(\d+)\.webp$/)?.[1]}w, ${c.after.src} ${c.after.w}w`}
                    sizes="(min-width: 1024px) 620px, 92vw"
                    width={c.after.w}
                    height={c.after.h}
                    alt={c.after.alt}
                    loading="lazy"
                    decoding="async"
                    className="block h-auto w-full"
                  />
                ) : (
                  c.after
                )}
              </BrowserFrame>
              <div className="mt-2.5 flex justify-end">
                <SampleTag>{isShot(c.after) ? "Real tripOS screen · sample data" : "Sample data"}</SampleTag>
              </div>
            </div>
          </div>

          <div className="mx-auto mt-8 grid max-w-4xl gap-5 md:grid-cols-[1.2fr_1fr] md:items-start">
            <p className="text-[17px] leading-relaxed text-ink">{c.line}</p>
            <ul className="space-y-2">
              {c.does.map((d) => (
                <li key={d} className="flex items-start gap-2 text-[15px] text-ink-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" /> {d}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
