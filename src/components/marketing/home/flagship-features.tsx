// Homepage: the two flagship features, each with a small coded picture of
// the real screen. Every name, hotel and amount here is fictional sample
// data and labelled as such.

import Link from "next/link";
import { ArrowRight, Check, EyeOff, FileUp, Layers, Lock, Star } from "lucide-react";
import { Reveal } from "@/components/marketing/motion-primitives";

export function SupplierPicture() {
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
      {/* the supplier's quote */}
      <div className="rounded-2xl bg-paper-2/80 p-4 ring-1 ring-line">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
          <Lock className="h-3 w-3" /> Supplier PDF · private
        </p>
        <p className="mt-2 text-[12px] font-semibold text-ink">Island Trails DMC</p>
        <p className="text-[10.5px] text-muted">ops@islandtrails.example · +62 811 …</p>
        <div className="mt-3 space-y-1 text-[11.5px] text-ink/80">
          <p className="flex justify-between"><span>Land package, per adult</span><span className="font-mono">₹42,500</span></p>
          <p className="flex justify-between"><span>Ubud villa · 3N · BB</span><span className="font-mono text-muted">incl.</span></p>
          <p className="flex justify-between"><span>GST 5%</span><span className="font-mono text-muted">extra</span></p>
          <p className="flex justify-between rounded bg-gold-soft px-1"><span>Airport transfer</span><span className="font-mono text-bad">not priced</span></p>
        </div>
      </div>
      <ArrowRight className="mx-auto hidden h-5 w-5 text-gold-deep sm:block" />
      {/* the agency's proposal */}
      <div className="rounded-2xl bg-[#0f1b26] p-4 text-white ring-1 ring-black/10">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">Your proposal</p>
        <p className="mt-2 font-display text-xl">Bali, 6 nights</p>
        <p className="text-[10.5px] text-white/60">Prepared by Wanderlight Holidays</p>
        <div className="mt-3 space-y-1 text-[11.5px] text-white/85">
          <p className="flex justify-between"><span>Markup 15% + ₹2,000</span><span className="font-mono">you set it</span></p>
          <p className="flex justify-between"><span>Total for 2</span><span className="font-mono">₹1,04,000</span></p>
        </div>
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10.5px] text-white/80">
          <EyeOff className="h-3 w-3" /> Supplier name, contacts and net rates hidden
        </p>
      </div>
    </div>
  );
}

const OPTIONS: { name: string; stay: string; pp: string; badge?: string }[] = [
  { name: "Budget", stay: "3★ hotel · breakfast", pp: "₹38,900" },
  { name: "Standard", stay: "4★ resort · half board", pp: "₹52,500", badge: "Recommended" },
  { name: "Premium", stay: "Pool villa · half board", pp: "₹74,000" },
];

export function OptionsPicture() {
  return (
    <div className="grid grid-cols-3 gap-2">
      {OPTIONS.map((o) => (
        <div key={o.name} className={`relative rounded-2xl p-3 ring-1 ${o.badge ? "bg-paper ring-ink" : "bg-paper-2/80 ring-line"}`}>
          {o.badge ? (
            <span className="absolute -top-2 left-2 inline-flex items-center gap-1 rounded-full bg-ink px-2 py-0.5 text-[9.5px] font-semibold text-canvas">
              <Star className="h-2.5 w-2.5" /> {o.badge}
            </span>
          ) : null}
          <p className="text-[12.5px] font-semibold text-ink">{o.name}</p>
          <p className="mt-1 font-mono text-[15px] text-ink">{o.pp}</p>
          <p className="text-[10px] text-muted">per person</p>
          <p className="mt-2 text-[10.5px] leading-snug text-ink/75">{o.stay}</p>
          <span className={`mt-2 inline-flex w-full items-center justify-center rounded-full py-1 text-[10px] font-semibold ${o.badge ? "bg-ink text-canvas" : "border border-line text-ink"}`}>
            {o.badge ? <><Check className="mr-1 h-3 w-3" />Accept</> : "View"}
          </span>
        </div>
      ))}
    </div>
  );
}

function Panel({
  icon: Icon,
  eyebrow,
  title,
  body,
  points,
  href,
  cta,
  children,
}: {
  icon: typeof FileUp;
  eyebrow: string;
  title: string;
  body: string;
  points: string[];
  href: string;
  cta: string;
  children: React.ReactNode;
}) {
  return (
    <Reveal className="flex flex-col rounded-3xl border border-line bg-paper p-6 shadow-soft md:p-8">
      <p className="tc-eyebrow gold inline-flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" /> {eyebrow}
      </p>
      <h3 className="mt-3 text-balance font-display text-3xl leading-tight text-ink md:text-4xl">{title}</h3>
      <p className="mt-3 text-sm leading-relaxed text-muted md:text-base">{body}</p>
      <ul className="mt-4 space-y-1.5 text-sm text-ink">
        {points.map((p) => (
          <li key={p} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" />{p}</li>
        ))}
      </ul>
      <div className="mt-6 flex-1">{children}</div>
      <p className="mt-3 text-[11px] text-muted">Sample screen. Names, hotels and prices are made up.</p>
      <Link href={href} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-deep hover:underline">
        {cta} <ArrowRight className="h-4 w-4" />
      </Link>
    </Reveal>
  );
}

export function FlagshipFeatures() {
  return (
    <section id="supplier-quotes" className="scroll-mt-24 mx-auto max-w-6xl px-5 py-24 md:px-10 md:py-28">
      <Reveal className="mx-auto max-w-3xl text-center">
        <p className="tc-eyebrow gold">Quote Flip · built for how Indian agents sell</p>
        <h2 className="mt-3 text-balance font-display text-4xl leading-[1.08] text-ink md:text-6xl">
          Flip the supplier’s quote into your own proposal
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted md:text-lg">
          A blank page is the slow way to build a proposal. Quote Flip starts where most of your trips start, the DMC’s quote, and turns it into yours: their name and net rates out, your markup and destination photos in, GST and TCS worked out, and up to four options on one link.
        </p>
      </Reveal>
      <div className="mt-12 grid gap-5 lg:grid-cols-2">
        <Panel
          icon={FileUp}
          eyebrow="Supplier PDF → your proposal"
          title="Upload the DMC’s quote. Send yours."
          body="PDF, scan, phone photo or WhatsApp text. AI reads the days, hotels, meal plans and prices; you check each field beside the original and set your markup."
          points={[
            "Missing or unclear prices are flagged, never guessed",
            "Percentage, fixed or per-line markup, in INR or foreign currency",
            "Supplier branding, contacts and net rates never reach the customer",
          ]}
          href="/supplier-quote-to-proposal"
          cta="How supplier import works"
        >
          <SupplierPicture />
        </Panel>
        <Panel
          icon={Layers}
          eyebrow="Budget · Standard · Premium"
          title="Let the customer pick their package"
          body="One proposal, up to four options. Change only the hotels, rooms, meals or extras that differ; each option keeps its own cost, markup and profit."
          points={[
            "Side-by-side comparison with the differences highlighted",
            "Mark one Recommended or Best value",
            "The customer accepts one option, and it becomes a booking at that price",
          ]}
          href="/travel-package-options"
          cta="How package options work"
        >
          <OptionsPicture />
        </Panel>
      </div>
    </section>
  );
}
