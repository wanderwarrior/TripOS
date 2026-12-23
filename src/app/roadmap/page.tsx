import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo-meta";
import Link from "next/link";
import { MarketingShell } from "@/components/marketing/marketing-shell";

export const metadata: Metadata = pageMeta({
  title: "Roadmap",
  description: "What tripOS is working on next, what we're exploring, and what shipped recently. No dates promised.",
  path: "/roadmap",
});

// Keep this honest: only work that is actually under way or being explored.
// The founder reviews this list; no dates are promised.
const COLUMNS: { title: string; note: string; items: { title: string; body: string }[] }[] = [
  {
    title: "Working on",
    note: "Being built or tested now.",
    items: [
      { title: "Smarter supplier quote reading", body: "More quote layouts read correctly the first time, including multi-option quotes." },
    ],
  },
  {
    title: "Exploring",
    note: "We're asking agencies whether it's worth building.",
    items: [
      { title: "Switch between Starter and Pro from Billing", body: "Today you stop renewal and pick the other plan after the paid period; we'd like it to be one step." },
      { title: "Annual billing", body: "Paying yearly at a lower price than twelve monthly payments." },
      { title: "WhatsApp Business sending on Starter and Pro", body: "Sending from inside tripOS through the WhatsApp Business API. Today Starter and Pro share with one tap from your own WhatsApp." },
    ],
  },
  {
    title: "Recently shipped",
    note: "See the changelog for details.",
    items: [
      { title: "Supplier PDF to branded proposal", body: "Upload a supplier's quote and send it as your own proposal, supplier kept private." },
      { title: "Budget · Standard · Premium options", body: "Up to four options on one link; your client compares and accepts." },
      { title: "Payment history and receipts in Billing", body: "Every confirmed subscription payment with its Razorpay receipt." },
      { title: "Free tools for agents", body: "Package cost calculator, markup vs margin and a quotation template." },
    ],
  },
];

export default function RoadmapPage() {
  return (
    <MarketingShell>
      <section className="mx-auto max-w-6xl px-5 pb-20 pt-14 md:px-10">
        <p className="tc-eyebrow gold">Roadmap</p>
        <h1 className="mt-3 font-display text-4xl text-ink md:text-5xl">What we&rsquo;re building</h1>
        <p className="mt-3 max-w-2xl text-ink/75">
          No dates promised: plans change as we learn from agencies. Need something?{" "}
          <Link href="/contact" className="underline">Tell us</Link>, and see what already shipped in the{" "}
          <Link href="/changelog" className="underline">changelog</Link>.
        </p>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {COLUMNS.map((c) => (
            <section key={c.title} className="rounded-2xl border border-line bg-paper-2/50 p-5">
              <h2 className="font-display text-2xl text-ink">{c.title}</h2>
              <p className="mt-1 text-xs text-muted">{c.note}</p>
              <ul className="mt-4 space-y-3">
                {c.items.map((i) => (
                  <li key={i.title} className="rounded-xl border border-line bg-paper p-4">
                    <p className="font-medium text-ink">{i.title}</p>
                    <p className="mt-1 text-sm text-muted">{i.body}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
    </MarketingShell>
  );
}
