"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Eye, ListChecks, PartyPopper, Tag, X } from "lucide-react";
import { toast } from "sonner";
import { ImageUpload } from "@/components/ui/image-upload";
import { saveAgencyLogoAction } from "@/server/actions/agency-settings";
import { errorMessage } from "@/lib/action-error";

// Shown once on the trip page right after /welcome builds the first
// itinerary (?welcome=1). It clears the query so a refresh is quiet.
const CONFETTI = ["#C8A96A", "#E3C88E", "#7B8FB2", "#739C8C", "#C2856A", "#9180A6"];

export function FirstTripCelebration({
  tripId,
  destination,
  hasItinerary,
  askLogo = false,
  aiRewrite = true,
}: {
  tripId: string;
  destination: string;
  hasItinerary: boolean;
  /** No logo yet and this member may set it: offer it right here. */
  askLogo?: boolean;
  /** AI day rewrites available (not on a free first proposal: they are part of the trial). */
  aiRewrite?: boolean;
}) {
  const [open, setOpen] = useState(true);
  const [logo, setLogo] = useState<string | null>(null);
  const [savingLogo, setSavingLogo] = useState(false);

  async function saveLogo(url: string | null) {
    if (!url) return setLogo(null);
    setLogo(url);
    setSavingLogo(true);
    try {
      await saveAgencyLogoAction(url);
      toast.success("Logo added. Your proposals and PDFs now carry it.");
    } catch (e) {
      setLogo(null);
      toast.error(errorMessage(e, "Couldn't save the logo. Try again in Settings → Agency."));
    } finally {
      setSavingLogo(false);
    }
  }

  useEffect(() => {
    // Native history keeps the server render (and this card) in place.
    window.history.replaceState(window.history.state, "", `/trips/${tripId}`);
  }, [tripId]);

  if (!open) return null;

  const steps = [
    {
      icon: ListChecks,
      title: "Review the days",
      body: aiRewrite ? "Edit any line, reorder days or regenerate one." : "Edit any line or reorder the days.",
      href: "#trip-tabs",
    },
    {
      icon: Tag,
      title: "Add your prices",
      body: "Hotel and transfer costs plus your markup.",
      href: "#quote-editor",
    },
    {
      icon: Eye,
      title: "Preview and share",
      body: "See what your client sees, then send the link or PDF.",
      href: `/trips/${tripId}/preview`,
    },
  ];

  return (
    <section
      aria-labelledby="first-trip-title"
      className="celebrate relative mb-5 overflow-hidden rounded-2xl border border-[var(--gold-line)] bg-paper/80 p-5 shadow-lift backdrop-blur-xl md:p-7"
    >
      <div aria-hidden className="celebrate-confetti">
        {Array.from({ length: 28 }, (_, i) => (
          <span
            key={i}
            style={
              {
                "--x": `${Math.round(Math.cos((i / 28) * Math.PI * 2) * (120 + (i % 4) * 40))}px`,
                "--y": `${Math.round(Math.sin((i / 28) * Math.PI * 2) * (70 + (i % 3) * 30))}px`,
                "--r": `${(i * 47) % 360}deg`,
                background: CONFETTI[i % CONFETTI.length],
                animationDelay: `${(i % 5) * 40}ms`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label="Dismiss"
        className="absolute right-4 top-4 rounded-md p-1 text-muted transition-colors hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start gap-4">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold/15 text-gold-deep">
          <PartyPopper className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="tc-eyebrow gold">First itinerary</p>
          <h2 id="first-trip-title" className="mt-1 font-display text-2xl text-ink md:text-[28px]">
            {hasItinerary ? `Your ${destination} itinerary is ready` : `Your ${destination} trip is set up`}
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            {hasItinerary
              ? "Three steps turn it into a proposal your client can book."
              : "The draft didn't come through this time. Open the Plan tab and press Regenerate to try again."}
          </p>
        </div>
      </div>

      {hasItinerary ? (
        <ol className="mt-5 grid gap-3 md:grid-cols-3">
          {steps.map((s, i) => {
            const Icon = s.icon;
            const inner = (
              <>
                <span className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-faint">0{i + 1}</span>
                  <Icon className="h-4 w-4 text-gold-deep" />
                  <span className="text-sm font-medium text-ink">{s.title}</span>
                  <ArrowRight className="ml-auto h-3.5 w-3.5 text-faint transition-transform group-hover:translate-x-0.5" />
                </span>
                <span className="mt-1 block text-xs text-muted">{s.body}</span>
              </>
            );
            const cls =
              "group block h-full rounded-xl border border-line bg-paper-2/70 p-3.5 transition-all hover:-translate-y-0.5 hover:border-[var(--gold-line)] hover:shadow-soft";
            return (
              <li key={s.title}>
                {s.href.startsWith("#") ? (
                  <a href={s.href} className={cls}>
                    {inner}
                  </a>
                ) : (
                  <Link href={s.href} className={cls}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      ) : null}

      {hasItinerary && askLogo ? (
        <div className="mt-4 flex flex-col gap-4 rounded-xl border border-dashed border-[var(--gold-line)] bg-paper-2/50 p-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm font-medium text-ink">
              {logo && !savingLogo ? <Check className="h-4 w-4 text-ok" /> : null}
              Make it yours: add your logo
            </p>
            <p className="mt-1 text-xs text-muted">
              It goes on this proposal, every PDF and every client link. PNG or JPG; you can change it later in
              Settings → Agency.
            </p>
          </div>
          <ImageUpload value={logo} onChange={saveLogo} height="h-20" className="sm:w-56" label="Upload logo" />
        </div>
      ) : null}
    </section>
  );
}
