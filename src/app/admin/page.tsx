import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { AdminAgenciesTable } from "@/components/admin/agencies-table";
import { DemoRequests } from "@/components/admin/demo-requests";
import { ContactMessages } from "@/components/admin/contact-messages";
import { HeroVideoSettings } from "@/components/admin/hero-video-settings";
import { StockPhotoCheck } from "@/components/admin/stock-photo-check";
import { getPlatformAdmin } from "@/lib/platform-admin";
import {
  getAgencyActivityMap,
  getHeroMedia,
  getPlatformStats,
  getConversionStats,
  getFeatureUsageStats,
  listAgenciesForAdmin,
  listContactMessages,
  listDemoRequests,
} from "@/server/services/platform";
import { formatINR } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminPage(
  props: {
    searchParams: Promise<{ q?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  // Hidden unless you're a platform admin — 404 rather than 403 so the route's
  // existence isn't even confirmed to non-admins.
  const admin = await getPlatformAdmin();
  if (!admin) notFound();

  const [stats, agencies, hero, demoRequests, contactMessages, conversion, features] =
    await Promise.all([
      getPlatformStats(),
      listAgenciesForAdmin(searchParams.q),
      getHeroMedia(),
      listDemoRequests(),
      listContactMessages(),
      getConversionStats(),
      getFeatureUsageStats(),
    ]);

  const activity = await getAgencyActivityMap(agencies.map((a) => a.id));

  return (
    <PageShell>
      <header className="mb-7">
        <p className="tc-eyebrow gold">
          <ShieldCheck className="h-[13px] w-[13px]" />
          Owner console
        </p>
        <h1 className="tc-page-title mt-2.5">Platform</h1>
        <p className="mt-2 text-sm">
          <Link href="/admin/growth" className="underline">Growth dashboard →</Link> revenue, funnel, sources, ad spend,
          experiments and referrals
        </p>
        <p className="tc-page-sub">
          Every agency on tripOS — subscriptions, usage and controls. Visible
          only to platform admins.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 mb-8">
        <Stat label="Agencies" value={String(stats.agencies)} />
        <Stat label="Renewing online" value={String(stats.paying)} tone="sage" />
        <Stat label="Trial / preview status" value={String(stats.trialing)} />
        <Stat label="Users" value={String(stats.users)} />
        <Stat
          label="Online MRR estimate"
          value={formatINR(stats.mrr)}
          tone="navy"
        />
      </section>

      <section className="mb-8 rounded-2xl border bg-white p-5 md:p-7">
        <p className="tc-eyebrow gold">New agencies · Last 30 days</p>
        <h2 className="font-display text-3xl mt-2">From signup to first payment</h2>
        <p className="text-sm text-muted mt-2">{conversion.previewSignupAt ? "Each percentage uses the same signup group. Agencies can skip steps." : "No new preview signups in this period. Tracking begins when this release goes live."}</p>
        <ol className="my-6 space-y-4">{([
          ["Signed up",conversion.previewSignupAt],["Saved a preview",conversion.previewReadyAt],
          ["Opened plans from preview",conversion.upgradeOpenedAt],["Started checkout",conversion.checkoutStartedAt],
          ["First payment verified",conversion.firstPaidAt],
        ] as const).map(([label,count])=>{
          const pct=conversion.previewSignupAt ? Math.round(100*count/conversion.previewSignupAt) : 0;
          return <li key={label}>
            <div className="flex justify-between text-sm mb-1 gap-2"><span>{label}</span><strong>{count} {conversion.previewSignupAt ? " · "+pct+"%" : ""}</strong></div>
            <div className="rounded-full h-2 bg-stone-100"><div className="rounded-full h-2 bg-emerald-700" style={{width:pct+"%"}}/></div>
          </li>;
        })}</ol>
        <p className="text-sm">{conversion.stalled} agencies started checkout over 24 hours ago without a verified first payment.</p>
        <p className="text-sm mt-2">{conversion.stopped} agencies stopped renewal in the last 30 days across all signup dates.</p>
        <p className="mt-3 text-xs text-muted">Online MRR uses current list prices for verified renewing subscriptions. It excludes manual plans and scheduled cancellations.</p>
      </section>
      <section className="mb-8 rounded-2xl border bg-white p-5 md:p-7">
        <p className="tc-eyebrow gold">Flagship features · Last 30 days</p>
        <h2 className="font-display text-3xl mt-2">Supplier imports and package options</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Supplier quotes imported" value={`${features.imports} · ${features.agencies} agencies`} />
          <Stat label="AI reads → proposals" value={`${features.aiReads} → ${features.converted}`} />
          <Stat label="Est. AI cost (Gemini list price)" value={`$${features.estUsd.toFixed(2)}`} tone="navy" />
          <Stat label="Option proposals · accepted" value={`${features.optionProposals} · ${features.acceptedOptions}`} tone="sage" />
        </div>
        <p className="mt-3 text-xs text-muted">
          Tokens: {features.inputTokens.toLocaleString("en-IN")} in / {features.outputTokens.toLocaleString("en-IN")} out (thinking counted as output). Cost is an estimate at Gemini 2.5 Flash paid-tier list prices; the free tier bills nothing.
        </p>
      </section>

      <DemoRequests
        requests={demoRequests.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        }))}
      />

      <ContactMessages
        messages={contactMessages.map((m) => ({
          ...m,
          createdAt: m.createdAt.toISOString(),
        }))}
      />

      <AdminAgenciesTable
        agencies={agencies.map((a) => {
          const act = activity.get(a.id);
          return {
            ...a,
            createdAt: a.createdAt.toISOString(),
            trialEndsAt: a.trialEndsAt?.toISOString() ?? null,
            currentPeriodEnd: a.currentPeriodEnd?.toISOString() ?? null,
            activity: {
              contacts: act?.contacts ?? 0,
              customers: act?.customers ?? 0,
              trips: act?.trips ?? 0,
              itineraries: act?.itineraries ?? 0,
              quotes: act?.quotes ?? 0,
              invoices: act?.invoices ?? 0,
              waSent: act?.waSent ?? 0,
              lastActiveAt: act?.lastActiveAt?.toISOString() ?? null,
            },
          };
        })}
        query={searchParams.q ?? ""}
      />

      <section className="mt-8">
        <div className="tc-sec-head">
          <h2>Marketing site</h2>
        </div>
        <HeroVideoSettings
          initialVideoUrl={hero.videoUrl ?? ""}
          initialPosterUrl={hero.posterUrl ?? ""}
        />
      </section>

      <section className="mt-8">
        <div className="tc-sec-head">
          <h2>Service checks</h2>
        </div>
        <StockPhotoCheck />
      </section>
    </PageShell>
  );
}

function Stat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "sage" | "navy";
}) {
  return (
    <div className="tc-stat">
      <div className="tc-stat-label">{label}</div>
      <div
        className="tc-stat-val tnum mt-1"
        style={
          tone === "sage"
            ? { color: "var(--ok)" }
            : tone === "navy"
              ? { color: "var(--gold-deep)" }
              : undefined
        }
      >
        {value}
      </div>
    </div>
  );
}

export const metadata: Metadata = { title: "Admin" };
