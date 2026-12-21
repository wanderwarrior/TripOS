import type { Metadata } from "next";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { MarketingShell } from "@/components/marketing/marketing-shell";
import { prisma } from "@/lib/prisma";
import { validUnsubscribe } from "@/lib/unsubscribe";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Email preferences", robots: { index: false, follow: false } };

async function setPreference(form: FormData) {
  "use server";
  const u = String(form.get("u") ?? "");
  const t = String(form.get("t") ?? "");
  if (!validUnsubscribe(u, t)) return;
  const optOut = form.get("choice") === "out";
  await prisma.user.updateMany({ where: { id: u }, data: { marketingOptOutAt: optOut ? new Date() : null } });
  revalidatePath("/unsubscribe");
}

export default async function UnsubscribePage(props: { searchParams: Promise<{ u?: string; t?: string }> }) {
  const { u, t } = await props.searchParams;
  const valid = validUnsubscribe(u, t);
  const user = valid ? await prisma.user.findUnique({ where: { id: u! }, select: { marketingOptOutAt: true } }) : null;
  return (
    <MarketingShell>
      <section className="mx-auto max-w-xl px-5 py-20 text-center md:px-10">
        <h1 className="font-display text-4xl text-ink">Email preferences</h1>
        {!user ? (
          <p className="mt-4 text-muted">
            This link isn&rsquo;t valid any more. Open the latest email from us and use its link, or{" "}
            <Link href="/contact" className="underline">contact us</Link>.
          </p>
        ) : (
          <>
            <p className="mt-4 text-ink/80">
              {user.marketingOptOutAt
                ? "You won't get tips and reminders from tripOS. We'll still send billing, security and account emails."
                : "You get occasional tips and reminders about your tripOS account, at most one every few days."}
            </p>
            <form action={setPreference} className="mt-8">
              <input type="hidden" name="u" value={u} />
              <input type="hidden" name="t" value={t} />
              <input type="hidden" name="choice" value={user.marketingOptOutAt ? "in" : "out"} />
              <button type="submit" className="rounded-full bg-inkwash px-6 py-3 text-sm font-semibold text-[var(--on-dark)]">
                {user.marketingOptOutAt ? "Send me tips again" : "Unsubscribe from tips and reminders"}
              </button>
            </form>
          </>
        )}
      </section>
    </MarketingShell>
  );
}
