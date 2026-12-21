// A WhatsApp enquiry becoming a day-by-day plan. Fictional sample data,
// labelled as such.

import { ArrowRight, MessageCircle } from "lucide-react";

export function EnquiryPicture() {
  return (
    <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
      <div className="rounded-2xl bg-[#0b141a] p-4 text-white ring-1 ring-black/10">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">
          <MessageCircle className="h-3 w-3" /> WhatsApp · sample
        </p>
        <p className="mt-3 max-w-[16rem] rounded-xl rounded-tl-sm bg-[#202c33] px-3 py-2 text-[12px] leading-snug text-white/90">
          Hi! Couple, Bali honeymoon, 5 nights in March. Budget ~₹1.2L. Private pool villa in Ubud please 🙏
        </p>
      </div>
      <ArrowRight className="mx-auto hidden h-5 w-5 text-gold-deep sm:block" />
      <div className="rounded-2xl bg-paper p-4 ring-1 ring-line">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">Your draft · sample</p>
        <p className="mt-2 font-display text-xl text-ink">Bali honeymoon, 5 nights</p>
        <ol className="mt-2 space-y-1 text-[11.5px] text-ink/80">
          <li><span className="font-mono text-faint">D1</span> Arrive Denpasar · private transfer to Ubud villa</li>
          <li><span className="font-mono text-faint">D2</span> Tegallalang rice terraces · Ubud market</li>
          <li><span className="font-mono text-faint">D3</span> Sunrise at Mount Batur · spa afternoon</li>
          <li className="text-muted">… two more days, then your price and design</li>
        </ol>
      </div>
    </div>
  );
}
