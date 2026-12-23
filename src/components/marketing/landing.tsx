import Link from "next/link";
import {
  ArrowRight,
  Check,
  CreditCard,
  FileText,
  MessageCircle,
  Minus,
  Palette,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { PLANS, PRICING_ORDER, RECOMMENDED_BADGE, formatPlanPrice, perDayPrice } from "@/lib/plans";
import {
  FOUNDING_DISCOUNT_PCT,
  FOUNDING_PRICES,
  standardMonthly,
  type FoundingStatus,
} from "@/lib/founding";
import { getFoundingStatus } from "@/server/services/founding";
import { Hero } from "@/components/marketing/hero";
import { FoundingOffer } from "@/components/marketing/founding-offer";
import { StickyCta } from "@/components/marketing/sticky-cta";
import { Faq } from "@/components/marketing/faq";
import { Testimonials, QUOTES } from "@/components/marketing/testimonials";
import { DesignShowcase } from "@/components/marketing/home/design-showcase";
import { FlagshipFeatures } from "@/components/marketing/home/flagship-features";
import { FeatureBento } from "@/components/marketing/home/feature-bento";
import { QuoteNight } from "@/components/marketing/home/quote-night";
import {
  Reveal,
  ScrollProgress,
  Stagger,
  StaggerItem,
} from "@/components/marketing/motion-primitives";

export async function Landing({
  isAuthed = false,
  heroVideoUrl,
  heroPosterUrl,
  heroHeadline,
  heroCta,
}: {
  isAuthed?: boolean;
  heroVideoUrl?: string | null;
  heroPosterUrl?: string | null;
  heroHeadline?: string;
  heroCta?: string;
}) {
  const founding = await getFoundingStatus();
  return (
    <>
      <ScrollProgress />
      {/* Narrative, by awareness: the promise (hero) → the pain, told the
          agent's way (QuoteNight) → what clients receive (designs) → the
          named mechanism, Quote Flip (flagship) → the four steps →
          everything after the yes → honest comparison → proof → why we
          built it → offer → price → questions → convert. */}
      <Hero
        isAuthed={isAuthed}
        videoUrl={heroVideoUrl}
        posterUrl={heroPosterUrl}
        headline={heroHeadline}
        cta={heroCta}
      />
      <DestinationStrip />
      <QuoteNight />
      <DesignShowcase signedIn={isAuthed} />
      <FlagshipFeatures />
      <FourSteps />
      <FeatureBento />
      <CompetitorComparison />
      <SocialProof />
      <FounderNote />
      <UrgencyBanner status={founding} />
      <PricingTeaser status={founding} signedIn={isAuthed} />
      <FaqSection />
      <ClosingCta signedIn={isAuthed} />
      {!isAuthed && (
        <StickyCta spotsLeft={founding.spotsLeft} isOpen={founding.isOpen} />
      )}
    </>
  );
}

// --- destination strip ----------------------------------------------------

const DESTINATIONS = [
  "Bali", "Dubai", "Kerala", "Ladakh", "Thailand", "Rajasthan", "Maldives",
  "Singapore", "Kashmir", "Vietnam", "Switzerland", "Andaman", "Sri Lanka",
  "Goa", "Japan", "Bhutan",
];

const STRIP_FACTS = [
  { icon: ShieldCheck, label: "GST-ready invoices" },
  { icon: MessageCircle, label: "WhatsApp sharing" },
  { icon: CreditCard, label: "INR and UPI payments" },
  { icon: Palette, label: "Your logo on everything" },
];

// A quiet band under the hero: what the product is built around, then a slow
// marquee of the trips agencies sell. Decorative, no claims about customers.
function DestinationStrip() {
  const row = [...DESTINATIONS, ...DESTINATIONS];
  return (
    <section aria-label="Built for Indian agencies" className="border-b border-line bg-canvas">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-5 pt-8 text-sm text-ink/70 md:px-10">
        {STRIP_FACTS.map((f) => (
          <span key={f.label} className="inline-flex items-center gap-2">
            <f.icon className="h-4 w-4 text-gold-deep" /> {f.label}
          </span>
        ))}
      </div>
      <div className="tc-marquee-mask relative mt-6 overflow-hidden pb-8" aria-hidden>
        <div className="tc-dest-track flex w-max gap-3">
          {row.map((d, i) => (
            <span key={i} className="rounded-full border border-line bg-paper px-4 py-1.5 font-display text-[15px] italic text-ink/60">
              {d}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

// --- four steps -----------------------------------------------------------

const STEPS = [
  { icon: MessageCircle, title: "Paste the enquiry", body: "Drop in the client's WhatsApp message or fill a short brief: where, when, who and budget." },
  { icon: Sparkles, title: "Shape the itinerary", body: "AI drafts every day with hotels, meals and transfers. Edit anything, add flights and trains." },
  { icon: Palette, title: "Design and price", body: "Pick one of eight designs, add supplier costs and your markup. Clients only see the selling price." },
  { icon: Send, title: "Send and get paid", body: "Share a link, PDF or WhatsApp message, take the advance online and raise the GST invoice." },
];

function FourSteps() {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 md:px-10 md:pb-32">
      <Reveal className="mx-auto max-w-2xl text-center">
        <p className="tc-eyebrow gold">How it works</p>
        <h2 className="mt-3 text-balance font-display text-4xl leading-[1.08] text-ink md:text-5xl">
          From enquiry to advance, in one flow
        </h2>
      </Reveal>
      <Stagger className="relative mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div aria-hidden className="absolute left-[12%] right-[12%] top-[34px] hidden h-px bg-gradient-to-r from-transparent via-[var(--gold-line)] to-transparent lg:block" />
        {STEPS.map((st, i) => (
          <StaggerItem key={st.title} className="relative rounded-3xl border border-line bg-paper p-6 shadow-soft">
            <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-ink text-canvas shadow-soft">
              <st.icon className="h-5 w-5" />
              <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-gold text-[10px] font-bold text-[#1a1205]">{i + 1}</span>
            </span>
            <h3 className="mt-5 text-lg font-semibold text-ink">{st.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{st.body}</p>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}

// --- social proof (testimonials) ------------------------------------------

function SocialProof() {
  // Only render once there are REAL testimonials — never fabricated proof.
  if (QUOTES.length === 0) return null;
  return (
    <section className="bg-paper-2 py-24 md:py-28">
      <Reveal className="mx-auto max-w-3xl px-5 text-center md:px-10">
        <p className="tc-eyebrow gold">From agencies using tripOS</p>
        <h2 className="mt-3 text-balance font-display text-4xl md:text-5xl text-ink">
          What agency owners say
        </h2>
        <p className="mt-3 text-sm text-muted">In their own words.</p>
      </Reveal>
      <div className="mt-12">
        <Testimonials />
      </div>
    </section>
  );
}

// Honest, human trust signal that doesn't depend on (non-existent) customer
// counts. Personalise: swap in the founder's name + photo when ready.
function FounderNote() {
  return (
    <section className="mx-auto max-w-3xl px-5 md:px-10 py-20">
      <Reveal>
        <div className="rounded-2xl border border-line bg-paper p-8 text-center shadow-soft md:p-10">
          <p className="tc-eyebrow gold">Why we built tripOS</p>
          <p className="mt-5 font-display text-2xl leading-snug text-ink md:text-3xl">
            &ldquo;We watched brilliant travel agents lose hours — and bookings —
            to spreadsheets, Word proposals and scattered WhatsApp chats. tripOS
            is the tool we wished they had: one place to turn an enquiry into a
            branded proposal, a paid booking and a GST invoice.&rdquo;
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-inkwash text-sm font-semibold text-[var(--on-dark)]">
              tO
            </span>
            <div className="text-left">
              <p className="text-sm font-medium text-ink">The tripOS team</p>
              <p className="text-xs text-muted">
                Building for Indian travel agencies
              </p>
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

// --- competitor comparison -------------------------------------------------

// Honest, defensible competitor matrix. tripOS leads every row, but competitors
// are NOT marked as lacking features they actually have — "limited" (Minus) is
// used where an incumbent's capability is weaker/less integrated for our ICP,
// and honest "full" (Check) where they genuinely match (e.g. Sembark/helloGTX
// are also India-built). Edit marks here if a competitor's real capability
// differs — false claims about named competitors are legally risky in India
// (ASCI code) and erode trust.
const COMPARE_COLS = [
  "tripOS",
  "Sembark",
  "helloGTX",
  "Travefy",
  "Zoho / HubSpot",
] as const;

type Mark = "y" | "p" | "n";

// Every cell is checked against the vendor's own public pages (December 2026):
// sembark.com/travel-software/pricing, hellogtx.com/pricing, travefy.com/pricing,
// zoho.com/crm and hubspot.com. Text cells quote what the vendor publishes.
// Keep the "checked" date in the footnote current when you edit this.
const COMPETITOR_ROWS: { label: string; marks: (Mark | string)[] }[] = [
  { label: "AI-generated itineraries", marks: ["y", "Add-on", "y", "n", "n"] },
  { label: "Supplier PDF quote → your own branded proposal", marks: ["y", "Add-on", "n", "p", "n"] },
  { label: "GST tax invoices and INR pricing", marks: ["y", "p", "y", "n", "p"] },
  { label: "Free trial you can start yourself, no sales call", marks: ["y", "n", "n", "y", "y"] },
  { label: "Starting price on their website", marks: [`${formatPlanPrice(standardMonthly("STARTER"))}/mo`, "On request + setup fee", "From ₹32,500/yr (2 users)", "From US$39/mo, billed yearly", "Free tier, then per user"] },
];

function MarkCell({ m, highlight }: { m: Mark | string; highlight?: boolean }) {
  return (
    <td className={"px-3 py-4 text-center " + (highlight ? "bg-gold-soft/50" : "")}>
      {m !== "y" && m !== "p" && m !== "n" ? (
        <span className={"text-xs leading-snug " + (highlight ? "font-semibold text-ink" : "text-ink/70")}>{m}</span>
      ) : m === "y" ? (
        <span
          className={
            "mx-auto flex items-center justify-center " +
            (highlight ? "h-7 w-7 rounded-full bg-gold-soft" : "")
          }
        >
          <Check aria-label="Yes" className={"text-ok " + (highlight ? "h-4 w-4" : "h-5 w-5")} />
        </span>
      ) : m === "p" ? (
        <Minus aria-label="Partly" className="mx-auto h-4 w-4 text-muted/70" />
      ) : (
        <X aria-label="Not listed" className="mx-auto h-4 w-4 text-muted/30" />
      )}
    </td>
  );
}

function CompetitorComparison() {
  return (
    <section className="mx-auto max-w-5xl px-5 md:px-10 py-20 md:py-24">
      <Reveal className="text-center mb-10">
        <p className="tc-eyebrow gold">How we compare</p>
        <h2 className="mt-3 text-balance font-display text-3xl md:text-5xl text-ink">
          tripOS vs the other travel tools
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm md:text-base text-muted">
          What each tool says on its own website, side by side, for a small
          Indian agency.
        </p>
      </Reveal>
      <Reveal className="overflow-hidden rounded-2xl border border-[var(--gold-line)] bg-paper shadow-lift">
        {/* Focusable so keyboard users can scroll it sideways on phones. */}
        <div className="overflow-x-auto" role="region" aria-label="Comparison table" tabIndex={0}>
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-line bg-paper-2">
                <th className="px-4 py-5 text-left font-medium text-muted">
                  Capability
                </th>
                {COMPARE_COLS.map((c) =>
                  c === "tripOS" ? (
                    <th key={c} scope="col" className="bg-gold-soft px-3 py-4 text-center align-middle">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--gold-line)] bg-paper px-3 py-1 font-semibold text-gold-deep shadow-soft">
                        <Sparkles className="h-3.5 w-3.5" /> tripOS
                      </span>
                    </th>
                  ) : (
                    <th key={c} scope="col" className="px-3 py-5 text-center font-medium text-ink/55">
                      {c}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {COMPETITOR_ROWS.map((r) => (
                <tr
                  key={r.label}
                  className="border-b border-line last:border-0 transition-colors hover:bg-paper-2/60"
                >
                  <th scope="row" className="px-4 py-4 text-left font-normal text-ink/85">{r.label}</th>
                  {r.marks.map((m, i) => (
                    <MarkCell key={i} m={m} highlight={i === 0} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Reveal>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1">
          <Check className="h-3.5 w-3.5 text-ok" /> Included
        </span>
        <span className="inline-flex items-center gap-1">
          <Minus className="h-3 w-3" /> Partly
        </span>
        <span className="inline-flex items-center gap-1">
          <X className="h-3 w-3 text-muted/40" /> Not listed on their website
        </span>
      </div>
      <div className="mt-8 text-center">
        <Link
          href="/signup"
          className="inline-flex items-center gap-2 rounded-[8px] bg-inkwash px-6 py-3 text-sm font-medium text-[var(--on-dark)] transition-colors hover:bg-inkwash/90"
        >
          Try it on your next enquiry, free
          <ArrowRight className="h-4 w-4" />
        </Link>
        <p className="mt-4 text-sm">
          <Link
            href="/compare"
            className="text-ink underline underline-offset-4 hover:text-gold-deep"
          >
            Compare tripOS to each tool in detail
          </Link>
        </p>
      </div>
      <p className="mx-auto mt-5 max-w-2xl text-center text-[11px] leading-relaxed text-muted/80">
        Checked against each vendor&apos;s public pricing and feature pages in
        December 2026. &ldquo;Partly&rdquo;: Sembark issues proforma invoices;
        Travefy imports bookings from PDFs; Zoho&apos;s GST invoicing is in a
        separate product, Zoho Books. Products change, so please check current
        details on their websites. All product names are trademarks of their
        respective owners.
      </p>
    </section>
  );
}

// --- urgency / FOMO banner ------------------------------------------------

function UrgencyBanner({ status }: { status: FoundingStatus }) {
  if (!status.isOpen) return null;
  return (
    <section className="mx-auto max-w-5xl px-5 md:px-10 pt-24 md:pt-28">
      <Reveal>
        <FoundingOffer status={status} />
      </Reveal>
    </section>
  );
}

// --- pricing teaser -------------------------------------------------------

function PricingTeaser({ status, signedIn }: { status: FoundingStatus; signedIn:boolean }) {
  const founding = status.isOpen;
  return (
    <section id="pricing" className="mx-auto max-w-6xl px-5 md:px-10 py-24 md:py-28">
      <Reveal className="text-center mb-12">
        <p className="tc-eyebrow gold">Simple pricing</p>
        <h2 className="mt-3 text-balance font-display text-4xl md:text-5xl text-ink">
          Plans that grow with you
        </h2>
        <p className="mt-3 text-sm text-muted">
          Build your first itinerary free, then try everything for 7 days.{" "}
          {founding ? (
            <span className="text-ink">
              Founding {FOUNDING_DISCOUNT_PCT}% off is locked for life —{" "}
              <span className="font-mono tabular-nums">{status.spotsLeft}</span>{" "}
              of {status.cap} spots left.
            </span>
          ) : (
            "Upgrade or cancel anytime."
          )}
        </p>
      </Reveal>
      <Stagger className="grid gap-5 md:grid-cols-2 mx-auto max-w-4xl">
        {PRICING_ORDER.map((tier) => {
          const def = PLANS[tier];
          const featured = tier === "PRO";
          const standard = standardMonthly(tier as "STARTER" | "PRO");
          const foundingPrice = FOUNDING_PRICES[tier as "STARTER" | "PRO"];
          return (
            <StaggerItem key={tier} className="h-full">
              <div
                className={
                  "h-full rounded-lg border bg-paper p-6 shadow-soft flex flex-col transition-all duration-300 hover:-translate-y-1 hover:shadow-lift " +
                  (featured
                    ? "border-[var(--gold-line)] ring-1 ring-[rgba(200,169,106,0.22)]"
                    : "border-line hover:border-[var(--gold-line)]")
                }
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-2xl text-ink">{def.name}</h3>
                  {RECOMMENDED_BADGE[tier] && (
                    <span className="inline-flex items-center gap-1 rounded-[6px] bg-gold-soft border border-[var(--gold-line)] px-2.5 py-0.5 text-[10px] uppercase tracking-[0.18em] text-gold-deep">
                      <Sparkles className="h-3 w-3" />
                      {RECOMMENDED_BADGE[tier]}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted">{def.tagline}</p>
                <p className="mt-4 flex items-baseline gap-2">
                  <span className="font-display text-4xl text-ink tabular-nums">
                    {formatPlanPrice(founding ? foundingPrice : standard)}
                  </span>
                  <span className="text-sm text-muted"> / month</span>
                </p>
                {!founding && (
                  <p className="mt-1 text-xs text-muted">
                    About {formatPlanPrice(perDayPrice(standard))} a day · per agency, not per seat
                  </p>
                )}
                {founding && (
                  <p className="mt-1 text-xs text-muted">
                    <span className="font-mono tabular-nums line-through">
                      {formatPlanPrice(standard)}
                    </span>{" "}
                    standard ·{" "}
                    <span className="font-medium text-gold-deep">
                      locked for life
                    </span>
                  </p>
                )}
                <ul className="mt-5 space-y-2 flex-1">
                  {def.highlights.map((h, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-sm text-ink/85"
                    >
                      <Check className="h-4 w-4 text-ok mt-0.5 shrink-0" />
                      {h}
                    </li>
                  ))}
                </ul>
                <Link
                  href={signedIn ? "/settings/billing#" + tier : "/signup"}
                  className={
                    "mt-6 inline-flex items-center justify-center gap-2 rounded-[8px] px-5 py-2.5 text-sm font-medium transition-colors " +
                    (featured
                      ? "bg-inkwash text-[var(--on-dark)] hover:bg-inkwash/90"
                      : "border border-line text-ink hover:border-line-2")
                  }
                >
                  {signedIn ? "View " + def.name + " in Billing" : "Start 7-day free trial"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </StaggerItem>
          );
        })}

      </Stagger>
      <p className="mt-6 text-center text-sm">
        <Link href="/pricing" className="text-ink underline">
          Compare plans in detail
        </Link>
      </p>
    </section>
  );
}

// --- FAQ ------------------------------------------------------------------

function FaqSection() {
  return (
    <section className="mx-auto max-w-6xl px-5 md:px-10 pb-24">
      <Reveal className="text-center mb-12">
        <p className="tc-eyebrow gold">Questions, answered</p>
        <h2 className="mt-3 text-balance font-display text-4xl md:text-5xl text-ink">
          Everything you need to know
        </h2>
      </Reveal>
      <Reveal delay={0.05}>
        <Faq />
      </Reveal>
    </section>
  );
}

// --- closing CTA ----------------------------------------------------------

function ClosingCta({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-24 md:px-10">
      <Reveal>
        <div className="relative isolate overflow-hidden rounded-[28px] bg-[#080f17] px-6 py-16 text-center text-white md:px-12 md:py-20">
          <div aria-hidden className="marketing-hero-aurora absolute inset-0 -z-20" />
          <div aria-hidden className="marketing-hero-grid absolute inset-0 -z-10" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#e3c98f]">Your next enquiry</p>
          <h2 className="mx-auto mt-4 max-w-3xl text-balance font-display text-4xl leading-[1.06] md:text-6xl">
            Send it back as a proposal they&apos;ll remember.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-white/70">
            Build your first itinerary free. Then try everything for 7 days: ₹0
            today, and cancel before day 7 to pay nothing.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={signedIn ? "/dashboard" : "/signup"}
              className="group inline-flex items-center gap-2 rounded-full bg-[#e3c98f] px-6 py-3.5 text-sm font-semibold text-[#1a1205] shadow-[0_10px_40px_-10px_rgba(227,201,143,0.7)] transition hover:bg-[#ecd6a4]"
            >
              {signedIn ? "Go to dashboard" : "Build your first itinerary free"}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link href="#designs" className="rounded-full border border-white/25 bg-white/[0.06] px-6 py-3.5 text-sm font-medium text-white transition hover:bg-white/10">
              See the designs
            </Link>
          </div>
          {!signedIn && (
            <p className="mt-5 text-xs text-white/50">First itinerary free · ₹0 today · Cancel anytime</p>
          )}
        </div>
      </Reveal>
    </section>
  );
}
