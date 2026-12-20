"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";
import { getConsent, setConsent } from "@/lib/consent";
import { pageview } from "@/lib/analytics";

// Lightweight consent banner. Until the visitor chooses, analytics stay off.
// Choosing "Accept" enables analytics and records the current pageview.
export function CookieConsent() {
  const [show, setShow] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Never inside the studio's preview frame: the page around it shows one.
    setShow(getConsent() === null && window.self === window.top);
  }, []);

  // Publish the banner's height so toasts (components/ui/sonner.tsx) sit
  // above it instead of underneath.
  useEffect(() => {
    const el = ref.current;
    if (!show || !el) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty("--cookie-banner-h", `${el.offsetHeight}px`);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--cookie-banner-h");
    };
  }, [show]);

  if (!show) return null;

  function choose(value: "granted" | "denied") {
    setConsent(value);
    setShow(false);
    if (value === "granted") pageview();
  }

  return (
    // The full-width wrapper only positions the card; it must not swallow
    // clicks meant for buttons underneath it (e.g. sticky Save bars).
    <div ref={ref} className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] px-3 pb-3 sm:px-4 sm:pb-4 print:hidden">
      <div className="pointer-events-auto mx-auto flex max-w-3xl flex-col items-start gap-3 rounded-xl border border-line bg-paper p-3 shadow-pop sm:flex-row sm:p-4 sm:items-center sm:gap-4">
        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-soft sm:flex border border-[var(--gold-line)] text-gold-deep">
          <Cookie className="h-4.5 w-4.5" />
        </span>
        <p className="flex-1 text-[13px] leading-snug text-ink/75 sm:text-sm">
          We use cookies to understand how the product is used and improve it.
          You can decline without affecting core functionality. See our{" "}
          <Link href="/legal/privacy" className="text-ink underline">
            Privacy Policy
          </Link>
          .
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => choose("denied")}
            className="rounded-[8px] border border-line bg-paper px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-line-2"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => choose("granted")}
            className="rounded-[8px] bg-inkwash px-4 py-2 text-sm font-medium text-[var(--on-dark)] transition-colors hover:bg-inkwash/90"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
