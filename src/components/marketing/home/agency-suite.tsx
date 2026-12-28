"use client";

// Section 8. Everything after the quote: one window with a tab per part of the
// agency (CRM, follow-ups, bookings, invoices, payments, vendors, operations,
// team, reports), each a small mock of the real screen with sample data.

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  BookOpenCheck,
  Building2,
  CalendarCheck2,
  Check,
  ClipboardList,
  CreditCard,
  FileText,
  Users,
} from "lucide-react";
import { BrowserFrame, SampleTag } from "./home-ui";

type Item = {
  id: string;
  name: string;
  icon: typeof Users;
  line: string;
  body: string;
  link: { href: string; label: string };
  url: string;
  mock: ReactNode;
  pro?: boolean;
};

const chip = "rounded-full px-2 py-0.5 text-[10.5px] font-semibold";

function Row({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5 text-[13px] ${className}`}>{children}</div>;
}

const ITEMS: Item[] = [
  {
    id: "crm",
    name: "Leads & customers",
    icon: Users,
    line: "All enquiries in one list",
    body: "Every enquiry gets a card. Move it from New to Quoted to Won. See the trip, the amount and who is handling it. Bring your old contacts from Excel as a CSV file.",
    link: { href: "/travel-agency-crm", label: "Travel agency CRM" },
    url: "thetripos.com/contacts",
    mock: (
      <div className="grid min-h-[280px] grid-cols-3 gap-2.5 p-3 sm:p-4">
        {[
          { col: "New", n: 3, cards: [["Sneha Kulkarni", "Dubai · honeymoon"], ["Rohit Nair", "Goa · 4 friends"], ["Farhan Shaikh", "Kashmir · family"]] },
          { col: "Quoted", n: 2, cards: [["Ankit Verma", "Kerala · ₹55,500"], ["Mahesh Agarwal", "Rajasthan · 12 pax"]] },
          { col: "Won", n: 1, cards: [["Neha Joshi", "Andaman · booked"]] },
        ].map((c) => (
          <div key={c.col} className="rounded-xl bg-paper-2 p-2 ring-1 ring-line">
            <p className="flex items-center justify-between px-1 pb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
              {c.col} <span className="rounded-full bg-white px-1.5 text-ink ring-1 ring-line">{c.n}</span>
            </p>
            <div className="space-y-2">
              {c.cards.map(([n, t]) => (
                <div key={n} className="rounded-lg bg-white p-2 shadow-sm ring-1 ring-line">
                  <p className="truncate text-[12px] font-semibold text-ink">{n}</p>
                  <p className="truncate text-[11px] text-muted">{t}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: "followups",
    name: "Follow-ups",
    icon: BellRing,
    line: "Reminders to call back",
    body: "Set a reminder on any enquiry or quotation. One page shows who is late, who is due today and who is next this week. Snooze it or mark it done.",
    link: { href: "/travel-agency-crm", label: "Leads and follow-ups" },
    url: "thetripos.com/follow-ups",
    mock: (
      <div className="space-y-3 p-3 sm:p-4">
        {[
          { g: "Overdue", tone: "text-bad", rows: [["Mahesh Agarwal", "Send the revised Rajasthan quote", "2 days late"]] },
          { g: "Today", tone: "text-gold-deep", rows: [["Ankit Verma", "Call about Kerala dates", "4:00 pm"], ["Sneha Kulkarni", "Visa documents", "6:30 pm"]] },
          { g: "This week", tone: "text-muted", rows: [["Rohit Nair", "Goa: confirm the 2 rooms", "Fri"]] },
        ].map((grp) => (
          <div key={grp.g}>
            <p className={`px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] ${grp.tone}`}>{grp.g}</p>
            <div className="space-y-1.5">
              {grp.rows.map(([who, what, when]) => (
                <Row key={who}>
                  <span className="min-w-0 flex-1"><b className="font-semibold text-ink">{who}</b><span className="block truncate text-[12px] text-muted">{what}</span></span>
                  <span className="shrink-0 text-[11.5px] text-muted">{when}</span>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full ring-1 ring-line"><Check className="h-3.5 w-3.5 text-muted" /></span>
                </Row>
              ))}
            </div>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: "bookings",
    name: "Bookings",
    icon: BookOpenCheck,
    line: "Customer says yes, booking is made",
    body: "When your customer accepts, the quotation becomes a booking with travellers, dates and the amount still to collect. No copying.",
    link: { href: "/help/accept-quote-booking", label: "From quote to booking" },
    url: "thetripos.com/bookings",
    mock: (
      <div className="p-3 sm:p-4">
        <div className="rounded-2xl border border-line bg-white p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[15px] font-semibold text-ink">Kerala family holiday</p>
              <p className="text-[12.5px] text-muted">Ankit Verma · 3 travellers · 12–16 Feb</p>
            </div>
            <span className={`${chip} bg-ok-soft text-ok-ink`}>Confirmed</span>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-ink/[0.07]"><div className="h-full w-1/2 rounded-full bg-ok" /></div>
          <div className="mt-2 flex justify-between text-[12.5px]">
            <span className="text-ink">Paid <b className="font-mono">₹27,750</b></span>
            <span className="text-muted">Balance <b className="font-mono text-ink">₹27,750</b> · due 28 Jan</span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11.5px]">
            {["Hotels confirmed", "Car booked", "Vouchers ready"].map((s, i) => (
              <span key={s} className={`rounded-lg px-2 py-1.5 ring-1 ${i < 2 ? "bg-ok-soft text-ok-ink ring-ok/25" : "bg-paper-2 text-muted ring-line"}`}>{s}</span>
            ))}
          </div>
        </div>
      </div>
    ),
  },
  {
    id: "invoices",
    name: "GST invoices",
    icon: FileText,
    line: "GST invoice from the booking",
    body: "Make a numbered GST invoice from the booking. CGST and SGST, or IGST, are set from the place of supply. Download the PDF or send it on WhatsApp.",
    link: { href: "/gst-invoicing-for-travel-agents", label: "GST invoicing" },
    url: "thetripos.com/invoices",
    mock: (
      <div className="p-3 sm:p-4">
        <div className="rounded-2xl border border-line bg-white p-4 font-mono text-[12px] text-ink">
          <div className="flex items-start justify-between gap-3 font-sans">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Tax invoice</p>
              <p className="text-[15px] font-semibold">INV/2026-27/0014</p>
            </div>
            <span className={`${chip} bg-ink text-[var(--on-dark)]`}>Issued</span>
          </div>
          <dl className="mt-3 space-y-1.5 border-t border-dashed border-line pt-3">
            <div className="flex justify-between"><dt className="text-muted">Tour package, Kerala</dt><dd>₹55,500.00</dd></div>
            <div className="flex justify-between"><dt className="text-muted">CGST 2.5%</dt><dd>₹1,387.50</dd></div>
            <div className="flex justify-between"><dt className="text-muted">SGST 2.5%</dt><dd>₹1,387.50</dd></div>
            <div className="flex justify-between border-t border-line pt-1.5 font-semibold"><dt>Total</dt><dd>₹58,275.00</dd></div>
          </dl>
          <p className="mt-3 font-sans text-[11px] text-muted">Place of supply: Maharashtra (27)</p>
        </div>
      </div>
    ),
  },
  {
    id: "payments",
    name: "Payments",
    icon: CreditCard,
    line: "Track who has paid",
    body: "Send a Razorpay payment link for the advance or the balance. When the customer pays, it is saved on the booking. It uses your own Razorpay account. You can also enter cash and bank payments.",
    link: { href: "/help/collect-payment-online", label: "Collect payments online" },
    url: "thetripos.com/bookings",
    mock: (
      <div className="space-y-2.5 p-3 sm:p-4">
        <div className="rounded-2xl bg-[#efeae2] p-3">
          <div className="ml-auto max-w-[85%] rounded-xl rounded-tr-sm bg-[#d9fdd3] p-3 text-[12.5px] text-ink">
            Advance for your Kerala trip: ₹27,750. Pay securely here 👇
            <span className="mt-1.5 block rounded-lg bg-white/80 px-2 py-1 font-mono text-[11px] text-ink-2">rzp.io/l/…</span>
          </div>
        </div>
        <Row><span className="flex h-7 w-7 items-center justify-center rounded-full bg-ok-soft"><Check className="h-4 w-4 text-ok-ink" /></span><span className="flex-1">Ankit Verma paid <b className="font-mono">₹27,750</b></span><span className="text-[11.5px] text-muted">UPI · just now</span></Row>
        <Row><span className="flex h-7 w-7 items-center justify-center rounded-full bg-paper-2 ring-1 ring-line"><CreditCard className="h-3.5 w-3.5 text-muted" /></span><span className="flex-1">Balance <b className="font-mono">₹27,750</b></span><span className="text-[11.5px] text-muted">Due 28 Jan</span></Row>
      </div>
    ),
  },
  {
    id: "vendors",
    name: "Vendors",
    icon: Building2,
    line: "What you owe hotels, DMCs and cabs",
    body: "All your suppliers in one list. Add them to bookings, track their confirmations and see what you still owe each one.",
    link: { href: "/help/build-your-vendor-list", label: "Build your vendor list" },
    url: "thetripos.com/vendors",
    mock: (
      <div className="space-y-1.5 p-3 sm:p-4">
        {[
          ["Island Trails DMC", "Kerala land package", "₹46,725", "Confirmed"],
          ["Lakeview Cabs", "Tempo Traveller, 7 days", "₹63,000", "Awaiting"],
          ["Desert Routes", "Dubai safari + transfers", "₹24,400", "Confirmed"],
        ].map(([n, w, owe, s]) => (
          <Row key={n}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-paper-2 text-[11px] font-bold text-ink ring-1 ring-line">{n.split(" ").map((p) => p[0]).join("").slice(0, 2)}</span>
            <span className="min-w-0 flex-1"><b className="font-semibold text-ink">{n}</b><span className="block truncate text-[12px] text-muted">{w}</span></span>
            <span className="text-right"><b className="block font-mono text-[12.5px] text-ink">{owe}</b><span className={`${chip} ${s === "Confirmed" ? "bg-ok-soft text-ok-ink" : "bg-gold-soft text-gold-deep"}`}>{s}</span></span>
          </Row>
        ))}
      </div>
    ),
  },
  {
    id: "operations",
    name: "Operations",
    icon: ClipboardList,
    line: "Today's departures and tasks",
    body: "One page for today: departures, confirmations to chase, vouchers to send, payments due and late tasks.",
    link: { href: "/help", label: "Step-by-step guides" },
    url: "thetripos.com/operations",
    mock: (
      <div className="grid grid-cols-2 gap-2.5 p-3 sm:p-4">
        {[
          ["Departures today", "2", "Kerala · Goa"],
          ["Awaiting vendor", "3", "Hotels and cabs"],
          ["Vouchers to send", "4", "Before travel"],
          ["Payments due", "₹1.2L", "This week"],
        ].map(([t, n, s]) => (
          <div key={t} className="rounded-xl border border-line bg-white p-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{t}</p>
            <p className="mt-1 font-display text-2xl text-ink">{n}</p>
            <p className="text-[11.5px] text-muted">{s}</p>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: "team",
    name: "Team",
    icon: CalendarCheck2,
    line: "Add staff, choose what they see",
    body: "Add your staff as Owner, Staff or Viewer and give each one their own enquiries. Starter has 3 people and Pro 15. One price per agency, not per person.",
    link: { href: "/help/invite-your-team", label: "Invite your team" },
    url: "thetripos.com/settings/team",
    mock: (
      <div className="space-y-1.5 p-3 sm:p-4">
        {[
          ["Priya S.", "Owner", "Billing, team and everything"],
          ["Arjun M.", "Staff", "Leads, quotes and bookings"],
          ["Kavita R.", "Viewer", "Read-only, for your accountant"],
        ].map(([n, r, d]) => (
          <Row key={n}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-inkwash text-[11px] font-semibold text-[var(--on-dark)]">{n.slice(0, 1)}</span>
            <span className="min-w-0 flex-1"><b className="font-semibold text-ink">{n}</b><span className="block truncate text-[12px] text-muted">{d}</span></span>
            <span className={`${chip} ${r === "Owner" ? "bg-ink text-[var(--on-dark)]" : "bg-paper-2 text-ink ring-1 ring-line"}`}>{r}</span>
          </Row>
        ))}
        <p className="px-1 pt-1 text-[11.5px] text-muted">3 of 3 seats on Starter</p>
      </div>
    ),
  },
  {
    id: "reports",
    name: "Reports",
    icon: BarChart3,
    line: "Sales, profit and staff",
    body: "See how many enquiries became quotations and bookings, your sales and margin, and which staff member and lead source bring the business.",
    link: { href: "/help/reading-reports", label: "Reading your reports" },
    url: "thetripos.com/reports",
    pro: true,
    mock: (
      <div className="p-3 sm:p-4">
        <div className="rounded-2xl border border-line bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">This month</p>
          <div className="mt-3 space-y-2">
            {[
              ["Enquiries", 100],
              ["Quoted", 62],
              ["Booked", 21],
            ].map(([l, v]) => (
              <div key={l as string} className="flex items-center gap-3 text-[12.5px]">
                <span className="w-16 shrink-0 text-muted">{l}</span>
                <span className="h-5 rounded-md bg-ink" style={{ width: `${v}%` }} />
                <b className="font-mono text-ink">{Math.round((v as number) * 0.48)}</b>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3 text-[12px]">
            <span className="text-muted">Revenue <b className="block font-display text-lg text-ink">₹8.4L</b></span>
            <span className="text-muted">Average margin <b className="block font-display text-lg text-ink">14.2%</b></span>
          </div>
        </div>
      </div>
    ),
  },
];

export function AgencySuite() {
  const [active, setActive] = useState(ITEMS[0].id);
  const item = ITEMS.find((i) => i.id === active)!;

  return (
    <section id="features" aria-labelledby="suite-title" className="scroll-mt-16 bg-canvas py-20 md:py-28">
      <div className="mx-auto max-w-6xl px-5 md:px-10">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-gold-deep">After the customer says yes</p>
          <h2 id="suite-title" className="mt-3 text-balance font-display text-[2rem] leading-[1.08] tracking-tight text-ink sm:text-[2.6rem] md:text-5xl">
            Run your whole agency in one app.
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-2 md:text-lg">Customers, call-back reminders, bookings, GST invoices, payments, suppliers and staff. All in one place.</p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-[300px_1fr] lg:gap-10">
          <div role="tablist" aria-label="Parts of tripOS" aria-orientation="vertical" className="-mx-5 flex snap-x gap-2 overflow-x-auto px-5 pb-1 lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0">
            {ITEMS.map((it) => {
              const on = it.id === active;
              return (
                <button
                  key={it.id}
                  type="button"
                  role="tab"
                  id={`suite-tab-${it.id}`}
                  aria-selected={on}
                  aria-controls="suite-panel"
                  onClick={() => setActive(it.id)}
                  onKeyDown={(e) => {
                    const i = ITEMS.findIndex((x) => x.id === active);
                    const d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
                    if (!d) return;
                    e.preventDefault();
                    const next = ITEMS[(i + d + ITEMS.length) % ITEMS.length];
                    setActive(next.id);
                    document.getElementById(`suite-tab-${next.id}`)?.focus();
                  }}
                  tabIndex={on ? 0 : -1}
                  className={`flex shrink-0 snap-start items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold lg:py-3 ${
                    on ? "bg-ink text-[var(--on-dark)] shadow-lift" : "bg-paper/70 text-ink ring-1 ring-line hover:bg-paper lg:bg-transparent lg:ring-0 lg:hover:bg-ink/[0.04]"
                  }`}
                >
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${on ? "bg-[#e3c98f] text-[#1a1205]" : "bg-ink/[0.06]"}`}>
                    <it.icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 whitespace-nowrap text-[14.5px] font-semibold">
                      {it.name}
                      {it.pro ? <span className={`${chip} ${on ? "bg-white/15 text-white" : "bg-gold-soft text-gold-deep"}`}>Pro</span> : null}
                    </span>
                    <span className={`hidden text-[12.5px] lg:block ${on ? "text-white/70" : "text-muted"}`}>{it.line}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div id="suite-panel" role="tabpanel" aria-labelledby={`suite-tab-${item.id}`}>
            <div key={item.id} className="tc-swap">
              <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
                <div className="max-w-xl">
                  <p className="flex items-center gap-2.5 font-display text-2xl text-ink md:text-3xl">
                    {item.name}
                    {item.pro ? <span className={`${chip} bg-gold-soft font-sans text-gold-deep`}>Pro plan</span> : null}
                  </p>
                  <p className="mt-2 text-[16px] leading-relaxed text-ink-2">{item.body}</p>
                </div>
                <Link href={item.link.href} className="inline-flex shrink-0 items-center gap-1.5 text-[14px] font-semibold text-ink underline decoration-[var(--gold-line)] underline-offset-4 hover:decoration-ink">
                  {item.link.label} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
              <div className="mt-6">
                <BrowserFrame url={item.url}>
                  <div className="min-h-[280px] bg-[#f6f4ef]">{item.mock}</div>
                </BrowserFrame>
                <div className="mt-2.5 flex justify-center">
                  <SampleTag>Sample data</SampleTag>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
