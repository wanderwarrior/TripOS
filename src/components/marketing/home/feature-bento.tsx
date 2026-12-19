// Landing "everything else" grid: what happens after the proposal, each tile
// with a small coded picture of the real screen. Sample names and amounts.

import type { ReactNode } from "react";
import { BarChart3, CreditCard, FileText, KanbanSquare, MessageCircle, ShieldCheck, Users } from "lucide-react";
import { Reveal, Stagger, StaggerItem } from "@/components/marketing/motion-primitives";

function Tile({ icon: Icon, title, body, children, className = "" }: { icon: typeof FileText; title: string; body: string; children: ReactNode; className?: string }) {
  return (
    <StaggerItem className={`group relative flex flex-col overflow-hidden rounded-3xl border border-line bg-paper p-6 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:shadow-lift ${className}`}>
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold-soft text-gold-deep ring-1 ring-[var(--gold-line)]">
          <Icon className="h-4 w-4" />
        </span>
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
      <div className="mt-5 flex-1">{children}</div>
    </StaggerItem>
  );
}

const PIPE = [
  { col: "New enquiry", tone: "bg-[#3B82F6]", cards: [["Mehta family", "Kerala · 6N"], ["Priya S.", "Dubai · 4N"]] },
  { col: "Quoted", tone: "bg-[#E0A23B]", cards: [["Ananya & Rohan", "Bali · 6N"], ["Kapoor group", "Ladakh · 7N"]] },
  { col: "Won", tone: "bg-[#2F8F63]", cards: [["Sharma family", "Singapore · 5N"]] },
];

function Pipeline() {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {PIPE.map((p) => (
        <div key={p.col} className="rounded-2xl bg-paper-2/80 p-2.5 ring-1 ring-line">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-ink/70">
            <i className={`h-1.5 w-1.5 rounded-full ${p.tone}`} /> {p.col}
          </p>
          {p.cards.map(([n, t]) => (
            <div key={n} className="mb-1.5 rounded-xl bg-paper p-2 shadow-[0_1px_0_rgb(0_0_0/0.04)] ring-1 ring-line transition group-hover:translate-y-[-1px]">
              <p className="truncate text-[12px] font-medium text-ink">{n}</p>
              <p className="truncate text-[10.5px] text-muted">{t}</p>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Invoice() {
  const rows: [string, string][] = [["Tour package", "₹2,72,381"], ["CGST", "₹6,810"], ["SGST", "₹6,809"]];
  return (
    <div className="rounded-2xl bg-paper-2/80 p-4 ring-1 ring-line">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Tax invoice</p>
          <p className="font-mono text-[12px] text-ink">INV/2026-27/0042</p>
        </div>
        <span className="rounded-full bg-ok-soft px-2 py-0.5 text-[10px] font-semibold text-ok">GST</span>
      </div>
      <div className="mt-3 space-y-1.5 text-[12px]">
        {rows.map(([k, v]) => (
          <p key={k} className="flex justify-between text-ink/80"><span>{k}</span><span className="font-mono">{v}</span></p>
        ))}
        <p className="flex justify-between border-t border-line pt-1.5 font-semibold text-ink"><span>Total</span><span className="font-mono">₹2,86,000</span></p>
      </div>
    </div>
  );
}

function PaymentLink() {
  return (
    <div className="rounded-2xl bg-[#0f1b26] p-4 text-white ring-1 ring-black/10">
      <p className="text-[11px] text-white/55">Advance for Bali honeymoon</p>
      <p className="mt-1 font-display text-3xl">₹1,43,000</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {["UPI", "Card", "Netbanking"].map((m) => (
          <span key={m} className="rounded-full bg-white/10 px-2.5 py-1 text-[10.5px] text-white/80">{m}</span>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-[11px]">
        <span className="text-white/60">Status</span>
        <span className="inline-flex items-center gap-1.5 font-medium text-[#7fe0b0]"><i className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#7fe0b0]" /> Paid · balance updated</span>
      </div>
    </div>
  );
}

function WhatsAppShare() {
  return (
    <div className="rounded-2xl bg-[#0b141a] p-3 ring-1 ring-black/10">
      <div className="ml-auto max-w-[92%] rounded-2xl rounded-br-md bg-[#005c4b] p-1.5 text-white">
        <div className="overflow-hidden rounded-xl bg-[#0F2A2E]">
          <div className="relative h-16 bg-[radial-gradient(120%_90%_at_85%_10%,#4a4a3a_0%,#0F2A2E_60%)]">
            <svg viewBox="0 0 200 60" className="absolute inset-0 h-full w-full" aria-hidden>
              <path d="M18 44 C60 54, 80 20, 112 30 S170 14, 186 18" fill="none" stroke="#F0A35E" strokeWidth="1.6" strokeDasharray="1.5 5" strokeLinecap="round" />
              {[[18, 44], [112, 30], [186, 18]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.2" fill="#F0A35E" />)}
            </svg>
          </div>
          <div className="px-2.5 py-2">
            <p className="text-[12px] font-semibold">Bali · 7 days for 2</p>
            <p className="text-[10.5px] text-white/60">Your Agency · travel proposal</p>
          </div>
        </div>
        <p className="px-1.5 pb-0.5 pt-1.5 text-[12px]">Here&apos;s your plan! Every day, hotel and price inside.</p>
      </div>
    </div>
  );
}

function Bookings() {
  const rows: [string, string, string][] = [
    ["The Legian Seminyak", "2 nights", "Confirmed"],
    ["Komaneka at Bisma", "3 nights", "Confirmed"],
    ["Nusa Penida boat", "Day 5", "Pending"],
  ];
  return (
    <ul className="divide-y divide-line rounded-2xl bg-paper-2/80 ring-1 ring-line">
      {rows.map(([n, d, s]) => (
        <li key={n} className="flex items-center gap-3 px-3.5 py-2.5 text-[12px]">
          <span className="min-w-0 flex-1"><b className="block truncate font-medium text-ink">{n}</b><span className="text-muted">{d}</span></span>
          <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${s === "Confirmed" ? "bg-ok-soft text-ok" : "bg-gold-soft text-gold-deep"}`}>{s}</span>
        </li>
      ))}
    </ul>
  );
}

function Bars() {
  const h = [38, 52, 46, 64, 58, 76, 70, 88, 82, 96];
  return (
    <div className="flex h-28 items-end gap-1.5 rounded-2xl bg-paper-2/80 p-3 ring-1 ring-line" aria-hidden>
      {h.map((v, i) => (
        <span key={i} className="flex-1 rounded-t-md bg-gradient-to-t from-gold/50 to-gold transition-all duration-500 group-hover:opacity-90" style={{ height: `${v}%` }} />
      ))}
    </div>
  );
}

function Team() {
  const people: [string, string, string][] = [["AR", "Asha", "Owner"], ["VK", "Vikram", "Staff"], ["MS", "Meera", "View only"]];
  return (
    <div className="space-y-2">
      {people.map(([i, n, r]) => (
        <div key={n} className="flex items-center gap-3 rounded-2xl bg-paper-2/80 px-3 py-2 ring-1 ring-line">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-[11px] font-semibold text-canvas">{i}</span>
          <span className="flex-1 text-[13px] font-medium text-ink">{n}</span>
          <span className="rounded-full border border-line px-2 py-0.5 text-[10.5px] text-muted">{r}</span>
        </div>
      ))}
    </div>
  );
}

export function FeatureBento() {
  return (
    <section id="features" className="scroll-mt-24 bg-paper-2/60 py-24 md:py-32">
      <div className="mx-auto max-w-6xl px-5 md:px-10">
        <Reveal className="mx-auto max-w-3xl text-center">
          <p className="tc-eyebrow gold">After the yes</p>
          <h2 className="mt-3 text-balance font-display text-4xl leading-[1.08] text-ink md:text-6xl">
            Run the whole booking from one place
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted md:text-lg">
            Leads, payments, invoices, suppliers and your team. No spreadsheets
            to keep in sync.
          </p>
        </Reveal>

        <Stagger className="mt-14 grid gap-4 md:grid-cols-6">
          <Tile icon={KanbanSquare} title="Enquiry pipeline" body="Every enquiry with its stage and source, plus follow-up reminders so nobody goes cold." className="md:col-span-4">
            <Pipeline />
          </Tile>
          <Tile icon={FileText} title="GST invoices" body="Tax invoices with CGST, SGST or IGST worked out from the client's state." className="md:col-span-2">
            <Invoice />
          </Tile>
          <Tile icon={CreditCard} title="Payment links" body="Send an advance or balance link through your own Razorpay account. Paid links update the booking." className="md:col-span-2">
            <PaymentLink />
          </Tile>
          <Tile icon={MessageCircle} title="Share on WhatsApp" body="One tap opens WhatsApp with the proposal link ready. Clients open it on any phone, no app needed." className="md:col-span-2">
            <WhatsAppShare />
          </Tile>
          <Tile icon={ShieldCheck} title="Bookings and vouchers" body="Track every hotel and transfer with its supplier, and send branded vouchers." className="md:col-span-2">
            <Bookings />
          </Tile>
          <Tile icon={BarChart3} title="Reports on Pro" body="Conversion, revenue collected and where your leads come from, month by month." className="md:col-span-3">
            <Bars />
          </Tile>
          <Tile icon={Users} title="Team roles" body="Invite staff to sell and operate, or give your accountant view-only access. Owners keep billing." className="md:col-span-3">
            <Team />
          </Tile>
        </Stagger>
      </div>
    </section>
  );
}
