import Link from "next/link";
import { BedDouble, Car, MapPin, Sparkles, UtensilsCrossed } from "lucide-react";
import { Logo } from "@/components/brand/mark";

// Split-screen frame for signup and sign-in: the form on the left, an
// immersive brand panel on the right (large screens only) that shows what the
// product makes. The sample proposal is labelled as a sample.
export function AuthSplit({
  children,
  mode,
}: {
  children: React.ReactNode;
  mode: "signup" | "login";
}) {
  return (
    <main className="grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
      <div className="flex flex-col px-6 py-6 md:px-12">
        <Link href="/" aria-label="tripOS home" className="w-fit text-ink">
          <Logo size={30} wordClassName="text-[21px]" />
        </Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="page-in w-full max-w-[400px]">{children}</div>
        </div>
        <p className="text-[11px] text-muted">
          © {new Date().getFullYear()} tripOS ·{" "}
          <Link href="/legal/terms" className="hover:text-ink">
            Terms
          </Link>{" "}
          ·{" "}
          <Link href="/legal/privacy" className="hover:text-ink">
            Privacy
          </Link>
        </p>
      </div>

      <aside
        aria-hidden
        className="theme-dark relative hidden overflow-hidden bg-canvas lg:flex lg:flex-col lg:justify-center"
      >
        <div className="welcome-aurora" />
        <div className="welcome-grid" />
        <div className="relative z-10 mx-auto w-full max-w-[520px] px-10">
          <p className="tc-eyebrow gold">
            {mode === "signup" ? "From enquiry to proposal" : "Welcome back"}
          </p>
          <h2 className="mt-3 font-display text-[40px] leading-[1.08] text-ink">
            {mode === "signup" ? (
              <>
                Your first itinerary,
                <br />
                <span className="text-gold">minutes from now.</span>
              </>
            ) : (
              <>
                Pick up where
                <br />
                <span className="text-gold">you left off.</span>
              </>
            )}
          </h2>

          <div className="auth-float mt-9 rounded-2xl border border-[var(--glass-line)] bg-paper/70 p-5 shadow-pop backdrop-blur-xl">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/15 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-gold">
                <Sparkles className="h-3 w-3" />
                Sample proposal
              </span>
              <span className="font-mono text-[11px] text-faint">6 days · 2 travellers</span>
            </div>
            <p className="mt-3 font-display text-2xl text-ink">Bali honeymoon</p>
            <p className="text-xs text-muted">Ubud · Seminyak</p>
            <ul className="mt-4 space-y-2.5">
              {[
                { d: "Day 1", t: "Arrive in Ubud, private transfer", i: Car },
                { d: "Day 2", t: "Rice terraces and Tirta Empul temple", i: MapPin },
                { d: "Day 3", t: "Move to a Seminyak pool villa", i: BedDouble },
                { d: "Day 4", t: "Sunset dinner by the beach", i: UtensilsCrossed },
              ].map(({ d, t, i: Icon }) => (
                <li
                  key={d}
                  className="flex items-center gap-3 rounded-xl border border-line bg-paper-2/60 px-3 py-2.5"
                >
                  <span className="w-11 font-mono text-[10px] uppercase tracking-[0.14em] text-gold">{d}</span>
                  <Icon className="h-3.5 w-3.5 shrink-0 text-muted" />
                  <span className="truncate text-[13px] text-ink-2">{t}</span>
                </li>
              ))}
            </ul>
          </div>

          <ol className="mt-8 grid grid-cols-3 gap-3 text-[12px] text-muted">
            {["Describe the trip", "AI drafts every day", "Price it and share"].map((s, i) => (
              <li key={s} className="border-t border-line pt-3">
                <span className="mb-1 block font-mono text-[10px] text-gold">0{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </main>
  );
}
