import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireAgency } from "@/lib/session";
import { WelcomeFlow } from "@/components/onboarding/welcome-flow";

export const dynamic = "force-dynamic";

export const metadata = { title: "Welcome", robots: { index: false, follow: false } };

// First-run onboarding: three questions, then the agency's first itinerary.
// Only useful before the first trip exists; afterwards it hands off to the
// dashboard.
export default async function WelcomePage() {
  const { agencyId, user } = await requireAgency();
  if (user.activeAgencyRole === "VIEWER") redirect("/dashboard");
  const trips = await prisma.trip.count({ where: { agencyId, deletedAt: null } });
  if (trips > 0) redirect("/dashboard");

  const firstName = (user.name ?? "").trim().split(/\s+/)[0] || null;
  return <WelcomeFlow firstName={firstName} agencyName={user.activeAgencyName} />;
}
