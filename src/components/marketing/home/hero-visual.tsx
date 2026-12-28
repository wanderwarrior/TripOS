"use client";

// Hero picture: the client's proposal on a phone (a real screen recording,
// 10 s loop, sample data) with the three things that fed it floating around
// it: the WhatsApp enquiry, the supplier PDF and the agent's price.
// The video starts only after the page has loaded, never with reduced motion
// or Save-Data, so it can't slow the first paint; the poster is the same frame.

import { useEffect, useRef, useState } from "react";
import { Check, CheckCheck, FileText } from "lucide-react";
import { PhoneFrame } from "./home-ui";

const ACCEPT = [5.75, 9.2]; // loop seconds where the phone shows "Standard option accepted"

export function HeroVisual() {
  const video = useRef<HTMLVideoElement>(null);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (reduce || saveData) return;
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      // Sources are added only now, so nothing downloads before the page is ready.
      if (!v.querySelector("source")) {
        for (const [src, type] of [["/media/home/hero-phone.webm", "video/webm"], ["/media/home/hero-phone.mp4", "video/mp4"]]) {
          const s = document.createElement("source");
          s.src = src;
          s.type = type;
          v.appendChild(s);
        }
        v.load();
      }
      v.play().catch(() => {});
    };
    const onTime = () => setAccepted(v.currentTime >= ACCEPT[0] && v.currentTime < ACCEPT[1]);
    v.addEventListener("timeupdate", onTime);
    // Pause while off screen (saves battery on phones).
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : v.pause()), { threshold: 0.15 });
    const begin = () => io.observe(v);
    if (document.readyState === "complete") setTimeout(begin, 300);
    else window.addEventListener("load", () => setTimeout(begin, 300), { once: true });
    return () => {
      cancelled = true;
      io.disconnect();
      v.removeEventListener("timeupdate", onTime);
    };
  }, []);

  return (
    <div className="relative mx-auto w-full max-w-[520px] lg:max-w-none" aria-label="A WhatsApp enquiry and a supplier PDF become a priced proposal on the client's phone" role="img">
      {/* glow */}
      <div aria-hidden className="absolute left-1/2 top-[48%] -z-10 h-[78%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(227,201,143,0.26),transparent)] blur-2xl" />

      <div className="relative mx-auto w-[212px] sm:w-[248px] lg:w-[272px]">
        <PhoneFrame>
          <video
            ref={video}
            muted
            loop
            playsInline
            preload="none"
            poster="/media/home/hero-phone-poster.webp"
            width={600}
            height={1298}
            aria-hidden
            className="block aspect-[600/1298] w-full"
          />
        </PhoneFrame>

        {/* accepted toast, in time with the recording */}
        <div
          aria-hidden
          className={`absolute -right-3 bottom-[16%] flex items-center gap-2 rounded-xl bg-[#0f2a22] px-3 py-2 text-[12px] font-semibold text-[#c9f2dc] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.6)] ring-1 ring-[#2f8f63]/40 transition-all duration-500 sm:-right-10 ${accepted ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2f8f63]"><Check className="h-3 w-3 text-white" /></span>
          Customer chose Standard
        </div>
      </div>

      {/* the enquiry */}
      <div aria-hidden className="tc-float absolute left-0 top-[4%] w-[188px] rounded-2xl bg-[#0b141a] p-2.5 shadow-[0_24px_50px_-18px_rgba(0,0,0,0.7)] ring-1 ring-white/10 sm:left-[-2%] sm:w-[218px] lg:left-[-16%] lg:top-[1%] lg:w-[226px]" style={{ animationDelay: "0s" }}>
        <p className="flex items-center gap-2 border-b border-white/5 pb-2 text-[11px] text-white/85">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#25d366]/20 text-[10px] font-semibold text-[#7ee2a8]">AV</span>
          <span className="leading-tight">Ankit Verma<span className="block text-[9.5px] text-white/60">WhatsApp</span></span>
        </p>
        <p className="mt-2 rounded-xl rounded-tl-sm bg-[#202c33] px-2.5 py-2 text-[12px] leading-snug text-white/90 sm:text-[12.5px]">
          Bhaiya Kerala ka package chahiye. 2 adults, 1 child, 5 days. Budget 60k.
          <span className="mt-0.5 flex justify-end text-[9px] text-white/60">10:42</span>
        </p>
      </div>

      {/* the supplier's PDF */}
      <div aria-hidden className="tc-float absolute right-[-1%] top-[33%] hidden w-[196px] items-center gap-2.5 rounded-xl bg-white p-2.5 shadow-[0_24px_50px_-18px_rgba(0,0,0,0.6)] sm:flex lg:right-[-3%] xl:right-[-13%]" style={{ animationDelay: "-2.2s" }}>
        <span className="flex h-9 w-8 shrink-0 items-center justify-center rounded-md bg-[#fde8e4] text-[#b4412c]"><FileText className="h-4 w-4" /></span>
        <span className="min-w-0 text-[11px] leading-tight text-[#16191d]">
          <b className="block truncate font-semibold">Supplier quote.pdf</b>
          <span className="mt-0.5 flex items-center gap-1 text-[#277a54]"><CheckCheck className="h-3 w-3" /> Hotels, days and prices found</span>
        </span>
      </div>

      {/* the agent's price */}
      <div aria-hidden className="tc-float absolute bottom-[3%] right-0 w-[176px] rounded-2xl bg-white p-3 shadow-[0_24px_50px_-18px_rgba(0,0,0,0.6)] sm:right-[2%] sm:w-[200px] lg:bottom-[9%] lg:left-[-12%] lg:right-auto lg:w-[192px]" style={{ animationDelay: "-4.1s" }}>
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6b7077]">Your price</p>
        <p className="mt-0.5 font-display text-[26px] leading-none text-[#16191d]">₹55,500</p>
        <p className="mt-2 flex justify-between text-[11px] text-[#6b7077]"><span>Cost ₹46,725</span><b className="font-semibold text-[#2f7a55]">Profit ₹8,775</b></p>
      </div>
    </div>
  );
}
