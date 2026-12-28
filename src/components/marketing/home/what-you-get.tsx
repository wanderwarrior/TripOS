// Section 1b. What an agent gets, in plain words, straight after the hero.
// Everything here is in both plans (see pricing-plans.tsx, "Both plans include").

import { FileUp, IdCard, Layers, MessageCircle, Smartphone, Sparkles, Users, Wallet } from "lucide-react";
import { SectionHead } from "./home-ui";

const ITEMS = [
  { icon: Sparkles, title: "Itinerary from a WhatsApp message", line: "Paste the message. AI writes each day. You can change anything." },
  { icon: FileUp, title: "Supplier PDF to your quotation", line: "Upload your DMC's PDF. Their name and rates are hidden." },
  { icon: IdCard, title: "Your logo on every quotation", line: "Your agency name, logo and contact number." },
  { icon: Wallet, title: "Your profit before you send", line: "Add your markup. The customer sees only the final price." },
  { icon: Layers, title: "Budget, Standard, Premium", line: "Three choices in one quotation. The customer picks one." },
  { icon: MessageCircle, title: "Send on WhatsApp", line: "A link or a PDF, from your own WhatsApp number." },
  { icon: Users, title: "Leads, bookings, GST invoices", line: "Call-back reminders, payments and your staff in one place." },
  { icon: Smartphone, title: "Works on your phone", line: "No app to install. Open it in your phone's browser." },
];

export function WhatYouGet() {
  return (
    <section id="what-you-get" aria-labelledby="get-title" className="scroll-mt-16 bg-paper py-16 md:py-20">
      <div className="mx-auto max-w-6xl px-5 md:px-10">
        <SectionHead id="get-title" eyebrow="What you get" title="Everything to make and send a quotation" sub="Both plans include all of this." />
        <ul className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ITEMS.map((it) => (
            <li key={it.title} className="flex gap-3.5 rounded-2xl border border-line bg-white p-4 lg:flex-col lg:gap-3 lg:p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-soft text-gold-deep">
                <it.icon className="h-5 w-5" aria-hidden />
              </span>
              <span>
                <span className="block text-[16px] font-semibold leading-snug text-ink">{it.title}</span>
                <span className="mt-1 block text-[14.5px] leading-snug text-ink-2">{it.line}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
