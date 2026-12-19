import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, Sparkles } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/session";
import { isWhatsappConfiguredForAgency } from "@/server/services/integrations";
import { WHATSAPP_API_ENABLED } from "@/lib/features";

// Self-serve "Getting started" checklist on the dashboard. It walks a new
// agency along the path that makes tripOS worth paying for (itinerary →
// price → share), then the polish that makes proposals look like theirs.
// State is read from the database, so progress survives sessions and devices.
// Once the core steps are done the card disappears; the optional extras are
// discoverable from Settings and Help and never nag an established agency.

type Step = {
  key: string;
  label: string;
  hint: string;
  href: string;
  cta: string;
  done: boolean;
};

export async function OnboardingPanel() {
  const { agencyId, user } = await requireAgency();
  const isOwner = user.activeAgencyRole === "OWNER";
  // Viewers are read-only: nothing here is theirs to do.
  if (user.activeAgencyRole === "VIEWER") return null;

  const [settings, tripCount, latestTrip, quoteCount, sharedQuote, memberCount, waConfigured] =
    await Promise.all([
      prisma.agencySettings.findUnique({
        where: { agencyId },
        select: { legalName: true, gstin: true, logoUrl: true, proposalSurfaceColor: true },
      }),
      prisma.trip.count({ where: { agencyId, deletedAt: null } }),
      prisma.trip.findFirst({
        where: { agencyId, deletedAt: null },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      }),
      prisma.quote.count({ where: { trip: { agencyId, deletedAt: null } } }),
      prisma.quote.findFirst({
        where: {
          trip: { agencyId, deletedAt: null },
          OR: [{ shareToken: { not: null } }, { status: { not: "DRAFT" } }],
        },
        select: { id: true },
      }),
      prisma.membership.count({ where: { agencyId } }),
      WHATSAPP_API_ENABLED ? isWhatsappConfiguredForAgency(agencyId) : false,
    ]);

  const tripHref = latestTrip ? `/trips/${latestTrip.id}#quote-editor` : "/trips/new";

  const allCore: Step[] = [
    {
      key: "trip",
      label: "Create your first itinerary",
      hint: "Paste a client's WhatsApp enquiry. AI drafts the day-by-day plan.",
      href: "/trips/new",
      cta: "New trip",
      done: tripCount > 0,
    },
    {
      key: "quote",
      label: "Price it",
      hint: "Add hotel and transfer costs, set your markup and press Save.",
      href: tripHref,
      cta: "Add prices",
      done: quoteCount > 0,
    },
    {
      key: "share",
      label: "Send it to a client",
      hint: "Use Share link to copy it into WhatsApp, or download the PDF.",
      href: tripHref,
      cta: "Share proposal",
      done: Boolean(sharedQuote),
    },
    {
      key: "brand",
      label: "Add your agency name and logo",
      hint: "Your clients see your brand on every proposal, not ours.",
      href: "/settings/agency",
      cta: "Agency settings",
      done: Boolean(settings?.legalName && settings.logoUrl),
    },
    {
      key: "design",
      label: "Pick a proposal design",
      hint: "Six ready-made looks: luxury, honeymoon, family and more.",
      href: settings ? "/settings/proposal" : "/settings/agency",
      cta: "Choose a design",
      done: Boolean(settings?.proposalSurfaceColor),
    },
  ];

  // Branding lives in Settings, which only the Owner can change.
  const core = isOwner ? allCore : allCore.filter((s) => !["brand", "design"].includes(s.key));

  const extras: Step[] = [
    ...(isOwner
      ? [
          {
            key: "team",
            label: "Invite your team",
            hint: "Give each person their own login and role.",
            href: "/settings/team",
            cta: "Invite",
            done: memberCount > 1,
          },
        ]
      : []),
    ...(isOwner ? [{
      key: "gstin",
      label: "Add your GSTIN for invoices",
      hint: "Needed only when you issue GST tax invoices.",
      href: "/settings/agency",
      cta: "Add GSTIN",
      done: Boolean(settings?.gstin),
    }] : []),
    ...(isOwner && WHATSAPP_API_ENABLED ? [{
      key: "whatsapp",
      label: "Connect WhatsApp Business (optional)",
      hint: "Send from tripOS directly. Copied links work without it.",
      href: "/settings/integrations",
      cta: "Connect",
      done: waConfigured,
    }] : []),
  ];

  const remainingCore = core.filter((s) => !s.done);
  if (remainingCore.length === 0) return null;

  const completed = core.length - remainingCore.length;
  const next = remainingCore[0];
  const pct = Math.round((completed / core.length) * 100);

  return (
    <section
      aria-labelledby="getting-started"
      className="mb-10 rounded-lg border border-[var(--gold-line)] bg-gold-soft p-6 md:p-8 shadow-soft"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="tc-eyebrow gold inline-flex items-center gap-2">
            <Sparkles className="h-3 w-3" />
            Getting started · {completed} of {core.length} done
          </p>
          <h2 id="getting-started" className="mt-3 font-display text-2xl md:text-3xl text-ink">
            {completed === 0
              ? "Send your first proposal today."
              : `Next: ${next.label.charAt(0).toLowerCase()}${next.label.slice(1)}.`}
          </h2>
          <p className="mt-1.5 text-sm text-muted max-w-xl">
            Each step takes a few minutes. Stuck? The{" "}
            <Link href="/help/first-proposal" className="underline">
              step-by-step guide
            </Link>{" "}
            walks through it.
          </p>
        </div>
        <Link
          href={next.href}
          className="inline-flex items-center gap-2 rounded-[8px] bg-inkwash text-[var(--on-dark)] px-5 py-2.5 text-sm font-medium shadow-soft hover:bg-inkwash/90 transition-colors"
        >
          {next.cta}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div
        className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-paper"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Getting started progress"
      >
        <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${pct}%` }} />
      </div>

      <ol className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {core.map((s) => (
          <StepItem key={s.key} step={s} isNext={s.key === next.key} />
        ))}
      </ol>

      {extras.length > 0 && <details className="mt-5 group">
        <summary className="cursor-pointer text-xs uppercase tracking-[0.18em] text-gold-deep hover:text-ink">
          When you&apos;re ready · {extras.filter((s) => s.done).length} of {extras.length}
        </summary>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {extras.map((s) => (
            <StepItem key={s.key} step={s} isNext={false} />
          ))}
        </ul>
      </details>}
    </section>
  );
}

function StepItem({ step: s, isNext }: { step: Step; isNext: boolean }) {
  return (
    <li
      className={
        "flex items-start gap-3 rounded-lg border px-4 py-3 transition-colors " +
        (s.done
          ? "border-ok/20 bg-ok-soft/40"
          : isNext
            ? "border-[var(--gold-line)] bg-paper shadow-soft"
            : "border-line bg-paper hover:border-line-2")
      }
    >
      {s.done ? (
        <CheckCircle2 className="h-4 w-4 text-ok mt-0.5 shrink-0" aria-label="Done" />
      ) : (
        <Circle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" aria-hidden />
      )}
      <div className="flex-1 min-w-0">
        <p className={"text-sm font-medium " + (s.done ? "text-ok line-through" : "text-ink")}>
          {s.label}
        </p>
        {!s.done ? (
          <>
            <p className="text-xs text-muted mt-0.5">{s.hint}</p>
            <Link
              href={s.href}
              className="mt-1.5 inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.18em] text-gold-deep hover:text-ink"
            >
              {s.cta}
              <ArrowRight className="h-3 w-3" />
            </Link>
          </>
        ) : null}
      </div>
    </li>
  );
}
