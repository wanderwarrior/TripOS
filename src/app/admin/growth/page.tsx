import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TrendingUp } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { getPlatformAdmin } from "@/lib/platform-admin";
import { formatINR } from "@/lib/utils";
import { EXPERIMENTS } from "@/lib/experiments";
import { getCohorts, getGrowthDashboard, getInactiveAgencies, type Metric } from "@/server/services/growth-metrics";
import { getFeatureUsageStats } from "@/server/services/platform";
import { activeExperiments } from "@/server/experiments";
import { referralReward } from "@/server/services/referrals";
import { prisma } from "@/lib/prisma";
import {
  addAdSpendAction,
  createPromoAction,
  deleteAdSpendAction,
  togglePromoAction,
  reviewReferralAction,
  setExperimentsAction,
  setReferralRewardAction,
} from "@/server/actions/growth-admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Growth", robots: { index: false, follow: false } };

const KIND = {
  actual: { label: "Actual", cls: "bg-ok-soft text-ok-ink" },
  counted: { label: "Counted", cls: "bg-paper-2 text-muted" },
  estimate: { label: "Estimate", cls: "bg-warn-soft text-warn-ink" },
} as const;

export default async function GrowthPage(props: { searchParams: Promise<{ days?: string }> }) {
  const admin = await getPlatformAdmin();
  if (!admin) notFound();
  const { days: d } = await props.searchParams;
  const days = [7, 30, 90, 365].includes(Number(d)) ? Number(d) : 30;
  const [g, cohorts, inactive, features, active, reward, referrals, promos] = await Promise.all([
    getGrowthDashboard(days),
    getCohorts(6),
    getInactiveAgencies(15),
    getFeatureUsageStats(),
    activeExperiments(),
    referralReward(),
    prisma.referral.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.promoCode.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  const agencyNames = new Map(
    (
      await prisma.agency.findMany({
        where: { id: { in: referrals.flatMap((r) => [r.referrerAgencyId, r.referredAgencyId]) } },
        select: { id: true, name: true },
      })
    ).map((a) => [a.id, a.name]),
  );
  const funnelTop = g.funnel.find((f) => f.label === "Registered")?.value ?? 0;
  const thisMonth = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 7);

  return (
    <PageShell>
      <header className="mb-6">
        <p className="tc-eyebrow gold">
          <TrendingUp className="h-[13px] w-[13px]" />
          Owner console · <Link href="/admin" className="underline">Platform</Link>
        </p>
        <h1 className="tc-page-title mt-2.5">Growth</h1>
        <p className="tc-page-sub">
          Revenue comes only from payments Razorpay confirmed. <Tag kind="actual" /> is recorded data,{" "}
          <Tag kind="counted" /> is events we logged (visits are sessions), <Tag kind="estimate" /> is derived and
          shows its inputs.
        </p>
        <nav className="mt-4 flex gap-2 text-sm" aria-label="Period">
          {[7, 30, 90, 365].map((n) => (
            <Link
              key={n}
              href={`/admin/growth?days=${n}`}
              className={`rounded-full border px-3 py-1 ${n === days ? "border-[var(--gold-line)] bg-gold-soft text-ink" : "border-line text-muted"}`}
            >
              {n === 365 ? "12 months" : `${n} days`}
            </Link>
          ))}
        </nav>
      </header>

      <Section title={`Revenue · last ${days} days`}>
        <Grid>
          <Stat label="Net revenue collected" m={g.actual.netRevenue} money />
          <Stat label="Refunded" m={g.actual.refunded} money />
          <Stat label="New paying agencies" m={g.actual.newPaying} />
          <Stat label="Renewal payments" m={g.actual.renewals} />
          <Stat label="Paying agencies" m={g.actual.paying} />
          <Stat label="Active autopay trials" m={g.actual.activeTrials} />
          <Stat label="Past due now" m={g.actual.pastDue} />
          <Stat label="Failed charges" m={g.actual.failedPayments} />
        </Grid>
        <Grid>
          <Stat label="MRR" m={g.estimates.mrr} money />
          <Stat label="ARR" m={g.estimates.arr} money />
          <Stat label="Monthly churn" m={g.estimates.monthlyChurn} suffix="%" />
          <Stat label="Renewal rate" m={g.estimates.renewalRate} suffix="%" />
          <Stat label="LTV" m={g.estimates.ltv} money />
          <Stat label="CAC" m={g.estimates.cac} money />
          <Stat label="LTV : CAC" m={g.estimates.ltvToCac} suffix="×" />
          <Stat label="Paid-media ROI" m={g.estimates.roi} suffix="%" />
        </Grid>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <Table
            caption="Revenue by plan (actual)"
            head={["Plan", "Payments", "Net revenue"]}
            rows={g.byPlan.map((r) => [r.plan, String(r.payments), formatINR(r.revenue)])}
          />
          <Table
            caption="Revenue by first source (actual)"
            head={["Source / medium", "Net revenue"]}
            rows={g.revenueBySource.map((r) => [r.key, formatINR(r.revenue)])}
          />
        </div>
      </Section>

      <Section title="Funnel (counted)">
        <ol className="space-y-3">
          {g.funnel.map((f) => {
            const pct = funnelTop ? Math.min(100, Math.round((100 * f.value) / funnelTop)) : 0;
            return (
              <li key={f.label}>
                <div className="mb-1 flex justify-between gap-2 text-sm">
                  <span>{f.label}</span>
                  <strong className="tnum">{f.value}</strong>
                </div>
                <div className="h-2 rounded-full bg-paper-2">
                  <div className="h-2 rounded-full bg-[var(--ok)]" style={{ width: `${f.label.startsWith("Visits") || f.label.startsWith("Pricing") || f.label.startsWith("Sign-up") ? 100 : pct}%`, opacity: f.label.startsWith("Visits") || f.label.startsWith("Pricing") || f.label.startsWith("Sign-up") ? 0.35 : 1 }} />
                </div>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-xs text-muted">
          Bars after &ldquo;Registered&rdquo; are a share of registrations. Visits, pricing views and sign-up starts are
          sessions and cover only visitors on the public site; milestones count each agency once.
        </p>
      </Section>

      <Section title="Where agencies come from">
        <div className="grid gap-5 md:grid-cols-3">
          <Table caption="First touch" head={["Source / medium", "Signups", "Paid"]} rows={g.firstTouch.map((r) => [r.key, String(r.signups), String(r.paid)])} />
          <Table caption="Last touch" head={["Source / medium", "Signups", "Paid"]} rows={g.lastTouch.map((r) => [r.key, String(r.signups), String(r.paid)])} />
          <Table caption="Campaigns" head={["Campaign", "Signups", "Paid"]} rows={g.campaigns.map((r) => [r.key, String(r.signups), String(r.paid)])} />
        </div>
        <p className="mt-3 text-xs text-muted">Agencies that signed up before tracking started have no source and aren&rsquo;t listed.</p>
      </Section>

      <Section title="Ad spend (entered by you)">
        <form action={addAdSpendAction} className="grid gap-3 sm:grid-cols-6">
          <Field label="Month"><input name="month" defaultValue={thisMonth} pattern="20\d\d-\d\d" required className={INPUT} /></Field>
          <Field label="Channel">
            <select name="channel" className={INPUT}>
              <option value="google">Google Ads</option>
              <option value="meta">Meta Ads</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Campaign (optional)"><input name="campaign" maxLength={120} className={INPUT} /></Field>
          <Field label="Amount (₹)"><input name="amount" type="number" min={1} required className={INPUT} /></Field>
          <Field label="Note"><input name="note" maxLength={300} className={INPUT} /></Field>
          <div className="flex items-end"><button className="tc-btn tc-btn-primary w-full" type="submit">Add spend</button></div>
        </form>
        <p className="mt-2 text-xs text-muted">Copy totals from the Google Ads and Meta billing pages. Used for CAC and ROI above; nothing is fetched automatically.</p>
        {g.spend.rows.length > 0 && (
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-muted"><tr><th className="py-1 font-normal">Month</th><th className="font-normal">Channel</th><th className="font-normal">Campaign</th><th className="font-normal">Amount</th><th /></tr></thead>
            <tbody>
              {g.spend.rows.map((r) => (
                <tr key={r.id} className="border-t border-line">
                  <td className="py-2">{r.month}</td><td>{r.channel}</td><td>{r.campaign ?? "—"}</td><td>{formatINR(r.amount)}</td>
                  <td className="text-right">
                    <form action={deleteAdSpendAction}><input type="hidden" name="id" value={r.id} /><button className="text-xs text-muted underline" type="submit">Delete</button></form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Retention">
        <div className="grid gap-5 md:grid-cols-2">
          <Table
            caption="Signup cohorts (actual)"
            head={["Month", "Signups", "Ever paid", "Paying now"]}
            rows={cohorts.map((c) => [c.month, String(c.signups), String(c.everPaid), String(c.payingNow)])}
          />
          <Table caption="Why paid agencies cancelled (counted)" head={["Reason", "Agencies"]} rows={g.reasons.map((r) => [r.label, String(r.n)])} />
        </div>
        <div className="mt-5">
          <Table
            caption="Quiet agencies: signed up 7+ days ago, no new trip in 14 days"
            head={["Agency", "Plan", "Trips", "Signed up"]}
            rows={inactive.map((a) => [a.name, a.subscription?.firstPaidAt ? `${a.subscription.plan} (paid)` : a.subscription?.plan ?? "—", String(a._count.trips), a.createdAt.toISOString().slice(0, 10)])}
          />
        </div>
      </Section>

      <Section title="Feature usage · last 30 days (actual)">
        <Grid>
          <Stat label="Supplier quotes imported" m={{ value: features.imports, kind: "actual" }} />
          <Stat label="Imports → proposals" m={{ value: features.converted, kind: "actual" }} />
          <Stat label="Agencies importing" m={{ value: features.agencies, kind: "actual" }} />
          <Stat label="Option proposals" m={{ value: features.optionProposals, kind: "actual" }} />
        </Grid>
      </Section>

      <Section title="Experiments">
        <form action={setExperimentsAction} className="space-y-4">
          {g.experiments.map((exp) => {
            const def = EXPERIMENTS.find((e) => e.id === exp.id)!;
            return (
              <div key={exp.id} className="rounded-xl border border-line p-4">
                <label className="flex items-center gap-2 font-medium">
                  <input type="checkbox" name={`exp_${exp.id}`} defaultChecked={active.includes(exp.id)} />
                  {exp.title} <span className="text-xs font-normal text-muted">· {def.where}</span>
                </label>
                <p className="mt-1 text-sm text-muted">{def.description}</p>
                <table className="mt-3 w-full text-sm">
                  <thead className="text-left text-muted"><tr><th className="font-normal">Variant</th><th className="font-normal">Exposures (sessions)</th><th className="font-normal">Signups</th><th className="font-normal">Paid</th></tr></thead>
                  <tbody>
                    {exp.variants.map((v) => (
                      <tr key={v.id} className="border-t border-line">
                        <td className="py-1.5">{v.label}{v.control ? " (control)" : ""}</td>
                        <td>{v.exposures}</td><td>{v.signups}</td><td>{v.paid}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
          <button type="submit" className="tc-btn tc-btn-primary">Save experiments</button>
          <p className="text-xs text-muted">
            Off = everyone sees the control. Judge a winner on paid agencies, not clicks, and wait for enough signups;
            small numbers swing by chance.
          </p>
        </form>
      </Section>

      <Section title="Promo codes">
        <p className="mb-3 text-sm text-muted">
          First create the offer in Razorpay (Offers → applicable on subscriptions) and copy its id. The code only passes
          that offer to Razorpay, which applies the discount; tripOS refuses codes outside their dates or limit.
        </p>
        <form action={createPromoAction} className="grid gap-3 sm:grid-cols-4">
          <Field label="Code"><input name="code" required maxLength={24} className={`${INPUT} font-mono uppercase`} /></Field>
          <Field label="Description (internal)"><input name="description" required maxLength={200} className={INPUT} /></Field>
          <Field label="Razorpay offer id"><input name="providerOfferId" required placeholder="offer_…" className={`${INPUT} font-mono`} /></Field>
          <Field label="Max redemptions (optional)"><input name="maxRedemptions" type="number" min={1} className={INPUT} /></Field>
          <Field label="Starts (optional, IST)"><input name="startsAt" type="date" className={INPUT} /></Field>
          <Field label="Ends (IST, last day)"><input name="endsAt" type="date" required className={INPUT} /></Field>
          <fieldset className="text-xs text-muted">
            Plans (none = both)
            <label className="mt-2 flex items-center gap-2 text-sm text-ink"><input type="checkbox" name="plans" value="STARTER" /> Starter</label>
            <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" name="plans" value="PRO" /> Pro</label>
          </fieldset>
          <div className="flex items-end"><button className="tc-btn tc-btn-primary w-full" type="submit">Create code</button></div>
        </form>
        {promos.length > 0 && (
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-muted"><tr><th className="font-normal">Code</th><th className="font-normal">Offer</th><th className="font-normal">Plans</th><th className="font-normal">Dates</th><th className="font-normal">Used</th><th /></tr></thead>
            <tbody>
              {promos.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="py-2 font-mono">{p.code}<span className="block font-sans text-xs text-muted">{p.description}</span></td>
                  <td className="font-mono text-xs">{p.providerOfferId}</td>
                  <td>{p.plans.join(", ") || "Both"}</td>
                  <td className="text-xs">{p.startsAt?.toISOString().slice(0, 10) ?? "now"} → {p.endsAt ? new Date(p.endsAt.getTime() - 1).toISOString().slice(0, 10) : "—"}</td>
                  <td>{p.redemptions}{p.maxRedemptions ? ` / ${p.maxRedemptions}` : ""}</td>
                  <td className="text-right">
                    <form action={togglePromoAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="active" value={p.active ? "false" : "true"} />
                      <button className="text-xs underline" type="submit">{p.active ? "Turn off" : "Turn on"}</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title="Referrals">
        <form action={setReferralRewardAction} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <Field label="Reward shown to agencies">
            <input name="reward" defaultValue={reward} minLength={10} maxLength={300} className={`${INPUT} sm:w-[36rem]`} />
          </Field>
          <button className="tc-btn tc-btn-ghost" type="submit">Save</button>
        </form>
        <p className="mt-2 text-xs text-muted">
          You give rewards by hand (for example a free month via a Razorpay offer or a manual credit), only for
          referrals whose first payment was verified. Flags mark signals of a self-referral.
        </p>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-muted"><tr><th className="font-normal">Referrer → referred</th><th className="font-normal">Status</th><th className="font-normal">Flags</th><th className="font-normal">Date</th><th /></tr></thead>
          <tbody>
            {referrals.length === 0 && <tr><td colSpan={5} className="py-3 text-muted">No referrals yet.</td></tr>}
            {referrals.map((r) => (
              <tr key={r.id} className="border-t border-line align-top">
                <td className="py-2">{agencyNames.get(r.referrerAgencyId) ?? "?"} → {agencyNames.get(r.referredAgencyId) ?? "?"}</td>
                <td>{r.status}{r.rewardNote ? <span className="block text-xs text-muted">{r.rewardNote}</span> : null}</td>
                <td className="text-warn-ink">{r.flags.join(", ") || "—"}</td>
                <td>{r.createdAt.toISOString().slice(0, 10)}</td>
                <td className="text-right">
                  {(r.status === "QUALIFIED" || r.status === "SIGNED_UP") && (
                    <form action={reviewReferralAction} className="flex justify-end gap-2">
                      <input type="hidden" name="id" value={r.id} />
                      <input name="note" placeholder="Note" maxLength={300} className={`${INPUT} h-8 w-32`} />
                      {r.status === "QUALIFIED" && <button name="decision" value="reward" className="text-xs underline" type="submit">Mark rewarded</button>}
                      <button name="decision" value="reject" className="text-xs text-muted underline" type="submit">Reject</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </PageShell>
  );
}

const INPUT = "h-10 w-full rounded-[9px] border border-line bg-paper px-3 text-sm focus:border-[var(--gold-line)] focus:outline-none";

function Tag({ kind }: { kind: Metric["kind"] }) {
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${KIND[kind].cls}`}>{KIND[kind].label}</span>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8 rounded-2xl border border-line bg-paper p-5 md:p-7">
      <h2 className="mb-4 font-display text-2xl">{title}</h2>
      {children}
    </section>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>;
}

function Stat({ label, m, money, suffix }: { label: string; m: Metric; money?: boolean; suffix?: string }) {
  const v = m.value == null ? "Not enough data" : money ? formatINR(m.value) : `${m.value}${suffix ?? ""}`;
  return (
    <div className="tc-stat">
      <div className="tc-stat-label flex items-center justify-between gap-2">
        <span>{label}</span>
        <Tag kind={m.kind} />
      </div>
      <div className={`tc-stat-val tnum mt-1 ${m.value == null ? "text-base text-muted" : ""}`}>{v}</div>
      {m.note && <div className="mt-1 text-[11px] text-muted">{m.note}</div>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs text-muted">
      {label}
      <div className="mt-1">{children}</div>
    </label>
  );
}

function Table({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{caption}</p>
      <table className="w-full text-sm">
        <thead className="text-left text-muted">
          <tr>{head.map((h) => <th key={h} className="py-1 font-normal">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td colSpan={head.length} className="border-t border-line py-2 text-muted">No data yet</td></tr>
          ) : (
            rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                {r.map((c, j) => <td key={j} className="py-1.5 pr-2">{c}</td>)}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
