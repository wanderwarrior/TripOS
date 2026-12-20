import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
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
      hint: "Eight ready-made designs, from classic to postcard. Change any time.",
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

  // Compact side card: a checklist with the next step opened up. Big enough
  // to guide a new agency, quiet enough to live beside the real work.
  return (
    <section aria-labelledby="getting-started" className="tc-card overflow-hidden">
      <div className="px-5 pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="getting-started" className="text-[15px] font-semibold text-ink">
            Get set up
          </h2>
          <span className="text-[12.5px] text-muted tnum">
            {completed} of {core.length} done
          </span>
        </div>
        <div
          className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.07]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label="Getting started progress"
        >
          <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${Math.max(pct, 4)}%` }} />
        </div>
      </div>

      <ol className="mt-3 space-y-0.5 px-2 pb-2">
        {core.map((s) => (
          <StepItem key={s.key} step={s} isNext={s.key === next.key} />
        ))}
      </ol>

      {extras.length > 0 ? (
        <details className="group border-t border-line-2 px-5 py-3">
          <summary className="cursor-pointer list-none text-[13px] font-medium text-muted hover:text-ink">
            More when you&apos;re ready · {extras.filter((s) => s.done).length} of {extras.length}
          </summary>
          <ul className="mt-2 space-y-0.5 -mx-3">
            {extras.map((s) => (
              <StepItem key={s.key} step={s} isNext={false} />
            ))}
          </ul>
        </details>
      ) : null}

      <p className="border-t border-line-2 px-5 py-3 text-[12.5px] text-muted">
        Stuck? The{" "}
        <Link href="/help/first-proposal" className="font-medium text-gold-deep hover:text-ink">
          step-by-step guide
        </Link>{" "}
        walks through it.
      </p>
    </section>
  );
}

function StepItem({ step: s, isNext }: { step: Step; isNext: boolean }) {
  if (isNext) {
    return (
      <li className="rounded-[12px] border border-[var(--gold-line)] bg-gold-soft/50 p-3">
        <div className="flex items-start gap-2.5">
          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-gold-deep" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-medium text-ink">{s.label}</p>
            <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{s.hint}</p>
            <Link
              href={s.href}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-[9px] bg-ink px-3 py-1.5 text-[12.5px] font-medium text-canvas transition hover:bg-ink/90"
            >
              {s.cta}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </li>
    );
  }
  return (
    <li>
      <Link
        href={s.href}
        className="flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13.5px] transition hover:bg-paper-2"
      >
        {s.done ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" aria-label="Done" />
        ) : (
          <Circle className="h-4 w-4 shrink-0 text-faint" aria-hidden />
        )}
        <span className={s.done ? "text-muted line-through decoration-line" : "text-ink-2"}>{s.label}</span>
      </Link>
    </li>
  );
}
