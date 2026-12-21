import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Gift } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { CopyField } from "@/components/settings/copy-field";
import { requireAgency } from "@/lib/session";
import { referralSummary } from "@/server/services/referrals";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Refer an agency" };

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://thetripos.com").replace(/\/$/, "");
}

export default async function ReferralsPage() {
  const { agencyId, user } = await requireAgency();
  if (user.activeAgencyRole !== "OWNER") redirect("/dashboard");
  const r = await referralSummary(agencyId, appUrl());
  const share = `I use tripOS to turn enquiries and supplier quotes into branded proposals. Try it: ${r.link}`;
  return (
    <PageShell>
      <div className="mx-auto max-w-2xl">
        <Link href="/settings/billing" className="inline-flex items-center gap-1 text-sm underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Billing
        </Link>
        <header className="my-7">
          <p className="tc-eyebrow gold">
            <Gift className="h-[13px] w-[13px]" /> Referrals
          </p>
          <h1 className="tc-page-title mt-3">Refer another agency</h1>
          <p className="mt-3 text-muted">{r.reward}</p>
        </header>

        <section className="space-y-4 rounded-2xl border border-line bg-paper p-5">
          <CopyField label="Your link" value={r.link} />
          <CopyField label="Your code" value={r.code} />
          <a
            href={`https://wa.me/?text=${encodeURIComponent(share)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="tc-btn tc-btn-primary inline-flex"
          >
            Share on WhatsApp
          </a>
        </section>

        <section className="mt-6 grid grid-cols-3 gap-4">
          {[
            ["Signed up", r.signedUp],
            ["First payment made", r.qualified],
            ["Rewarded", r.rewarded],
          ].map(([label, n]) => (
            <div key={label as string} className="tc-stat">
              <div className="tc-stat-label">{label}</div>
              <div className="tc-stat-val tnum mt-1">{n}</div>
            </div>
          ))}
        </section>

        <p className="mt-6 text-sm text-muted">
          How it works: the agency signs up through your link within 90 days of opening it. A referral counts once that
          agency&rsquo;s first subscription payment is confirmed. We review each one before the reward is applied;
          referring your own agency or a branch of it doesn&rsquo;t count.
        </p>
      </div>
    </PageShell>
  );
}
