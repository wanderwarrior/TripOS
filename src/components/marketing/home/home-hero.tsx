import { ArrowRight, Check, Play } from "lucide-react";
import { TrackedLink } from "@/components/tracked-link";
import { FilmButton } from "./film-dialog";
import { HeroVisual } from "./hero-visual";

// Section 1. Who it's for, the problem in their words, what tripOS does, and
// the free first step: all readable in the first five seconds. The text
// animates with CSS (.hero-rise) so it paints from the server HTML.
export function HomeHero({ isAuthed }: { isAuthed: boolean }) {
  const rise = (i: number) => ({ animationDelay: `${0.04 + i * 0.07}s` });
  return (
    <section data-nav-hero className="relative isolate overflow-hidden bg-[#0a131c] pb-16 pt-24 text-white sm:pt-28 md:pb-24 lg:pt-32">
      <div aria-hidden className="marketing-hero-grid absolute inset-0 -z-10 opacity-60" />
      <div aria-hidden className="absolute -right-40 -top-40 -z-10 h-[520px] w-[520px] rounded-full bg-[radial-gradient(closest-side,rgba(227,201,143,0.14),transparent)]" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-32 bg-gradient-to-b from-transparent to-[#0a131c]" />

      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 md:px-10 lg:grid-cols-[1.18fr_0.82fr] lg:gap-8">
        <div className="text-center lg:text-left">
          <p style={rise(0)} className="hero-rise inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1 text-[12.5px] text-white/80">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[#e3c98f]" />
            Quotation software for Indian travel agents
          </p>
          <h1 style={rise(1)} className="hero-rise mt-5 text-balance font-display text-[2.55rem] leading-[1.03] tracking-tight sm:text-6xl lg:text-[4.1rem]">
            Still making travel quotations <span className="italic text-[#e3c98f]">manually?</span>
          </h1>
          <p style={rise(2)} className="hero-rise mx-auto mt-5 max-w-xl text-pretty text-[17px] leading-relaxed text-white/75 md:text-lg lg:mx-0">
            Paste a WhatsApp enquiry or upload a supplier PDF. Get a day-by-day itinerary and a quotation with your logo. Add your profit and send it on WhatsApp.
          </p>
          <div id="hero-cta" style={rise(3)} className="hero-rise mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center lg:justify-start">
            <TrackedLink
              href={isAuthed ? "/dashboard" : "/signup"}
              event={isAuthed ? undefined : { cta: "hero_primary" }}
              className="group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#e3c98f] px-7 py-4 text-[15px] font-semibold text-[#1a1205] shadow-[0_12px_40px_-12px_rgba(227,201,143,0.75)] transition hover:bg-[#ecd6a4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {isAuthed ? "Go to dashboard" : "Create my first quotation free"}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </TrackedLink>
            <FilmButton
              cta="hero_watch"
              className="inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-full border border-white/20 bg-white/[0.06] py-3 pl-3 pr-5 text-[15px] font-medium text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e3c98f]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15"><Play className="h-3.5 w-3.5 fill-current" /></span>
              Watch how it works
              <span className="text-white/50">0:25</span>
            </FilmButton>
          </div>
          {!isAuthed && (
            <ul style={rise(4)} className="hero-rise mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-[13.5px] text-white/65 lg:justify-start">
              {["First quotation free, no card", "Your logo, your price", "Works on your phone"].map((t) => (
                <li key={t} className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#e3c98f]" /> {t}
                </li>
              ))}
            </ul>
          )}
        </div>

        <HeroVisual />
      </div>
    </section>
  );
}
