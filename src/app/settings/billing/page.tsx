import Link from "next/link";
import { Check } from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { ActivationCheck, UpgradeButton } from "@/components/settings/upgrade-button";
import { requireAgency } from "@/lib/session";
import { getEffectivePlan, getOrCreateSubscription, isPreview, seatUsage } from "@/server/services/subscription";
import { billingReady } from "@/server/services/agency-billing";
import { manageBilling } from "@/server/actions/agency-billing";
import { PLANS, PRICING_ORDER, formatPlanPrice } from "@/lib/plans";
import { formatDate } from "@/lib/utils";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Billing · tripOS" };

export default async function BillingPage(props:{searchParams: Promise<{check?:string}>}) {
  const searchParams = await props.searchParams;
  const {agencyId,user} = await requireAgency();
  const sub = await getOrCreateSubscription(agencyId);
  const [access,seats,trip] = await Promise.all([
    getEffectivePlan(agencyId), seatUsage(agencyId),
    prisma.trip.findFirst({where:{agencyId,deletedAt:null},orderBy:{createdAt:"desc"},select:{id:true,destination:true}}),
  ]);
  const owner = user.activeAgencyRole === "OWNER";
  const ready = billingReady();
  const id = sub.providerSubId;
  const pending = id?.startsWith("creating_");
  const status = isPreview(sub) ? "Free preview" : access.trialActive ? "Trial until " + formatDate(sub.trialEndsAt!) :
    access.needsUpgrade ? "Plan inactive" : PLANS[sub.plan].name;
  return <PageShell>
    <div className="mx-auto max-w-4xl">
      <Link className="text-sm underline" href={trip ? "/trips/"+trip.id : "/dashboard"}>← {trip ? trip.destination : "Dashboard"}</Link>
      <header className="my-7">
        <p className="tc-eyebrow gold">{status} · {seats.used} of {seats.max} seats</p>
        <h1 className="tc-page-title mt-3">{access.needsUpgrade && trip ? "Turn your itinerary into a proposal" : "Agency billing"}</h1>
        <p className="mt-3 text-muted">{access.needsUpgrade ? "Your work stays saved. Unlock branded PDFs, shareable links and more trips." : "Manage your agency’s plan here."}</p>
        {sub.currentPeriodEnd && !access.needsUpgrade && <p className="mt-2">{sub.cancelAtPeriodEnd ? "Renewal stopped. Access through " : "Current period ends "}{formatDate(sub.currentPeriodEnd)}</p>}
      </header>
      {access.needsUpgrade && <aside className="mb-6 rounded-xl border bg-white p-5 text-sm leading-relaxed">
        <h2 className="font-semibold">Which plan fits?</h2>
        <p className="my-2">Start with Starter for up to three people and 100 AI itineraries a month. Choose Pro for a larger team, unlimited itineraries or reports.</p>
        <p>Review the monthly charge, then approve it on Razorpay. Come back to Billing to check activation. Your itinerary and design stay saved.</p>
        <Link href="/help/first-proposal" className="underline mt-2 inline-block">Read the step-by-step guide</Link>
      </aside>}
      {!access.needsUpgrade && trip && <div className="rounded-xl bg-emerald-50 p-5 mb-6">
        <p className="font-medium">You can now prepare your quote and share it.</p>
        <Link href={`/trips/${trip.id}#first-quote`} className="mt-2 inline-block underline">Continue with {trip.destination} →</Link>
      </div>}
      {searchParams.check && <p role="alert" className="p-4 bg-amber-50">We couldn’t confirm the change. Refresh your status before trying again. Contact support if a payment was made.</p>}
      {!owner ? <p>Ask your agency owner to manage billing.</p> :
        pending || !ready ? <p className="p-4 rounded-xl bg-amber-50">{pending ? "Checkout is being verified. Refresh this page shortly." : "Online subscriptions are currently unavailable. Your preview will stay saved."} <Link className="underline" href="/settings/billing">Check again</Link></p> :
        id ? <section className="p-5 rounded-xl border space-y-4">
          {access.needsUpgrade && <><ActivationCheck/><p>After payment, stay here while we check activation. If you already paid, refresh payment status instead of paying again.</p></>}
          <div className="flex flex-wrap gap-3">
            {(access.needsUpgrade ? ["resume","refresh"] : ["refresh"]).map(action =>
              <form action={manageBilling} key={action}><input type="hidden" name="id" value={id}/><input type="hidden" name="action" value={action}/>
                <UpgradeButton label={action === "resume" ? "Continue checkout" : "Refresh payment status"}/>
              </form>)}
          </div>
          {!sub.cancelAtPeriodEnd && <details><summary className="cursor-pointer">Cancel subscription or pending checkout</summary>
            <form action={manageBilling} className="mt-3"><input type="hidden" name="id" value={id}/><input type="hidden" name="action" value="cancel"/>
              <p className="mb-3">This stops future renewals. Access continues through the paid period.</p>
              <UpgradeButton label="Confirm cancellation"/>
            </form>
          </details>}
        </section> : null}
      <div className="grid gap-5 mt-6 md:grid-cols-2">
        {PRICING_ORDER.map(tier => {
          const plan = PLANS[tier];
          const amount = formatPlanPrice(plan.priceMonthly);
          return <section key={tier} id={tier} className="scroll-mt-20 target:ring-2 target:ring-amber-500 flex flex-col rounded-2xl border bg-white p-6">
            <h2 className="font-display text-3xl">{plan.name}</h2>
            <p className="mt-1 text-muted text-sm">{plan.tagline}</p>
            <p className="my-5"><strong className="text-3xl">{amount}</strong> / month per agency</p>
            <ul className="space-y-3 flex-1">{plan.highlights.map(h => <li key={h} className="flex gap-2 text-sm"><Check size={16}/>{h}</li>)}</ul>
            {owner && ready && !id && access.needsUpgrade && <form className="mt-6" action={manageBilling}>
              <input type="hidden" name="action" value={tier}/>
              <label className="flex gap-2 items-start text-sm mb-4"><input type="checkbox" required name="consent"/>
                I agree to {amount} every month for up to 60 payments, starting at checkout. Cancel future renewals in Billing.</label>
              <UpgradeButton label={"Continue to Razorpay · " + amount}/>
            </form>}
          </section>;
        })}
      </div>
    </div>
  </PageShell>;
}
