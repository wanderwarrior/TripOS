"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Cookie } from "lucide-react";
import { getConsentState, setConsentState, type ConsentState } from "@/lib/consent";
import { isClientFacingPath, isTrackablePath } from "@/lib/attribution";
import { pageview } from "@/lib/analytics";

// Consent banner with two purposes: analytics and advertising measurement.
// Until the visitor chooses, neither runs. Visitors who answered the older,
// analytics-only banner are asked again, because advertising is a new purpose.
export function CookieConsent() {
  const [show, setShow] = useState(false);
  const [custom, setCustom] = useState(false);
  const [picks, setPicks] = useState<ConsentState>({ analytics: true, ads: false });
  const ref = useRef<HTMLDivElement>(null);
  // Inside the app the banner sits at the top of the page, in the flow, so it
  // never covers the phone tab bar, sticky Save bars or a page's main button.
  // On the public site it floats at the bottom as before.
  const pathname = usePathname();
  const inApp = !!pathname && !isTrackablePath(pathname) && !isClientFacingPath(pathname);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!inApp || !show) return;
    const el = document.createElement("div");
    el.className = "print:hidden";
    document.body.prepend(el);
    setSlot(el);
    return () => {
      el.remove();
      setSlot(null);
    };
  }, [inApp, show]);

  useEffect(() => {
    // Never inside the studio's preview frame (the page around it shows one),
    // and never on the agency's client pages: a proposal or voucher is theirs,
    // and nothing there needs consent (no tags run on it).
    const clientPage = isClientFacingPath(window.location.pathname);
    setShow(getConsentState() === null && window.self === window.top && !clientPage);
    // The footer's "Cookie settings" link reopens it.
    const reopen = () => {
      if (clientPage) return;
      setPicks(getConsentState() ?? { analytics: true, ads: false });
      setCustom(true);
      setShow(true);
    };
    window.addEventListener("tc-open-consent", reopen);
    return () => window.removeEventListener("tc-open-consent", reopen);
  }, []);

  // Publish the banner's height so toasts (components/ui/sonner.tsx) sit
  // above it instead of underneath.
  useEffect(() => {
    const el = ref.current;
    if (!show || !el || inApp) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty("--cookie-banner-h", `${el.offsetHeight}px`);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--cookie-banner-h");
    };
  }, [show, inApp]);

  if (!show) return null;

  function choose(value: ConsentState) {
    setConsentState(value);
    setShow(false);
    if (value.analytics) pageview();
  }

  const card = (
      <div role="region" aria-label="Cookie choices" className="pointer-events-auto mx-auto flex max-w-3xl flex-col items-start gap-3 rounded-xl border border-line bg-paper p-3 shadow-pop sm:flex-row sm:p-4 sm:items-center sm:gap-4">
        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-soft sm:flex border border-[var(--gold-line)] text-gold-deep">
          <Cookie className="h-4.5 w-4.5" />
        </span>
        <div className="flex-1 text-[13px] leading-snug text-ink/75 sm:text-sm">
          <p>
            We use cookies to see how tripOS is used and, if you allow it, to
            measure our ads. Declining doesn&apos;t affect anything you do on
            the site. See our{" "}
            <Link href="/legal/privacy" className="text-ink underline">
              Privacy Policy
            </Link>
            .
          </p>
          {custom ? (
            <div className="mt-2 space-y-1.5">
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-0.5" checked={picks.analytics} onChange={(e) => setPicks((p) => ({ ...p, analytics: e.target.checked }))} />
                <span><span className="font-medium text-ink">Analytics</span>: which pages are used, so we can improve them.</span>
              </label>
              <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-0.5" checked={picks.ads} onChange={(e) => setPicks((p) => ({ ...p, ads: e.target.checked }))} />
                <span><span className="font-medium text-ink">Advertising</span>: lets Google and Meta tell us which ads led to a signup.</span>
              </label>
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {custom ? (
            <button
              type="button"
              onClick={() => choose(picks)}
              className="rounded-[8px] bg-inkwash px-4 py-2 text-sm font-medium text-[var(--on-dark)] transition-colors hover:bg-inkwash/90"
            >
              Save choices
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setCustom(true)}
                className="px-2 py-2 text-sm font-medium text-ink/70 underline-offset-4 hover:underline"
              >
                Choose
              </button>
              <button
                type="button"
                onClick={() => choose({ analytics: false, ads: false })}
                className="rounded-[8px] border border-line bg-paper px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-line-2"
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() => choose({ analytics: true, ads: true })}
                className="rounded-[8px] bg-inkwash px-4 py-2 text-sm font-medium text-[var(--on-dark)] transition-colors hover:bg-inkwash/90"
              >
                Accept
              </button>
            </>
          )}
        </div>
      </div>
  );

  if (inApp) {
    if (!slot) return null;
    return createPortal(<div className="px-3 pt-3 sm:px-4">{card}</div>, slot);
  }
  return (
    // The full-width wrapper only positions the card; it must not swallow
    // clicks meant for buttons underneath it.
    <div ref={ref} className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] px-3 pb-3 sm:px-4 sm:pb-4 print:hidden">
      {card}
    </div>
  );
}