"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireAgency } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { popupCheckoutHost, startCheckout, syncSubscription } from "@/server/services/agency-billing";
import { reconcilePaymentsSafely } from "@/server/services/billing-ledger";
import { findPromo } from "@/server/services/promos";
import { CANCEL_REASONS } from "@/lib/growth-events";

export async function manageBilling(form: FormData) {
  const {agencyId,user} = await requireAgency();
  const owner = await prisma.membership.findFirst({
    where:{agencyId,userId:user.id,role:"OWNER",suspendedAt:null},select:{id:true},
  });
  if (!owner) throw new Error("Only the agency owner can manage billing");
  const action = form.get("action");
  const page = "/settings/billing";
  let destination = page;
  try {
    if (action === "STARTER" || action === "PRO") {
      if (form.get("consent") !== "on") throw new Error("Confirm monthly billing");
      const promoInput = String(form.get("promo") ?? "").trim();
      const promo = promoInput ? await findPromo(promoInput, action) : null;
      if (promoInput && !promo) {
        // Don't start a checkout at full price when they expected a discount.
        destination = page + "?promo=invalid";
      } else {
        // Funnel step: the owner picked a plan (first time only).
        await prisma.subscription.updateMany({where:{agencyId,upgradeOpenedAt:null},data:{upgradeOpenedAt:new Date()}}).catch(() => {});
        const hosted = await startCheckout(agencyId,action,promo);
        // On a registered domain Billing opens Razorpay's checkout over the page,
        // so the owner comes back to tripOS after approving. Elsewhere Razorpay
        // declines in-page approvals, so use its hosted page.
        destination = popupCheckoutHost((await headers()).get("host")) ? page + "?pay=1" : hosted;
      }
    } else if (action === "refresh" || action === "resume" || action === "cancel") {
      const sub = await prisma.subscription.findUniqueOrThrow({where:{agencyId}});
      if (!sub.providerSubId || sub.providerSubId !== form.get("id")) throw new Error("Refresh billing");
      const reason = String(form.get("reason") ?? "");
      destination = (await syncSubscription(sub.providerSubId,action,{reason:CANCEL_REASONS.some(r => r.id === reason) ? reason : undefined}))
        || (action === "cancel" ? page + "?cancelled=1" : page);
      if (action === "refresh") await reconcilePaymentsSafely(sub.providerSubId, agencyId, sub.plan);
    }
  } catch (error) {
    // Logged without payloads or secrets, so a failed checkout or cancel is traceable.
    console.error("[billing] manageBilling failed", String(action), error instanceof Error ? error.message : "unknown");
    destination = page + "?check=1";
  }
  revalidatePath("/", "layout");
  redirect(destination);
}
