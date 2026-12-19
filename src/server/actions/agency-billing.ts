"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAgency } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { startCheckout, syncSubscription } from "@/server/services/agency-billing";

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
      // Funnel step: the owner picked a plan (first time only).
      await prisma.subscription.updateMany({where:{agencyId,upgradeOpenedAt:null},data:{upgradeOpenedAt:new Date()}}).catch(() => {});
      destination = await startCheckout(agencyId,action);
    } else if (action === "refresh" || action === "resume" || action === "cancel") {
      const sub = await prisma.subscription.findUniqueOrThrow({where:{agencyId}});
      if (!sub.providerSubId || sub.providerSubId !== form.get("id")) throw new Error("Refresh billing");
      destination = (await syncSubscription(sub.providerSubId,action)) || page;
    }
  } catch {
    destination = page + "?check=1";
  }
  revalidatePath("/", "layout");
  redirect(destination);
}
