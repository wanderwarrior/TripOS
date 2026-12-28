"use client";

// Phones only: once the hero's buttons have scrolled away, keep the main
// action one tap away at the bottom. Hidden again over the final call to
// action, while typing (the keyboard needs the room), and for the rest of the
// session once closed. Sets html[data-mobile-cta] so the WhatsApp chat button
// can move up instead of sitting on top of it.

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { track } from "@/lib/track";

const KEY = "tc-mobile-cta-closed";

export function MobileCta() {
  const [pastHero, setPastHero] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [typing, setTyping] = useState(false);
  const [closed, setClosed] = useState(true);

  useEffect(() => {
    try {
      setClosed(sessionStorage.getItem(KEY) === "1");
    } catch {
      setClosed(false);
    }
    const hero = document.getElementById("hero-cta");
    const end = document.getElementById("start");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === hero) setPastHero(!e.isIntersecting && e.boundingClientRect.top < 0);
        if (e.target === end) setAtEnd(e.isIntersecting);
      }
    });
    if (hero) io.observe(hero);
    if (end) io.observe(end);
    const isField = (t: EventTarget | null) => t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && (t as HTMLInputElement).type !== "range" && (t as HTMLInputElement).type !== "checkbox";
    const onIn = (e: FocusEvent) => setTyping(isField(e.target));
    const onOut = () => setTyping(false);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      io.disconnect();
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);

  const show = pastHero && !atEnd && !typing && !closed;

  useEffect(() => {
    const root = document.documentElement;
    if (show) root.dataset.mobileCta = "1";
    else delete root.dataset.mobileCta;
    return () => {
      delete root.dataset.mobileCta;
    };
  }, [show]);

  return (
    <div
      aria-hidden={!show}
      className={`tc-mobile-cta fixed inset-x-0 z-40 border-t border-black/5 bg-white/95 px-3 pt-2.5 shadow-[0_-12px_30px_-18px_rgba(8,15,23,0.45)] backdrop-blur transition-[transform,opacity] duration-300 md:hidden ${show ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-full opacity-0"}`}
      style={{ paddingBottom: "calc(0.625rem + env(safe-area-inset-bottom))" }}
    >
      <div className="mx-auto flex max-w-md items-center gap-2">
        <Link
          href="/signup"
          tabIndex={show ? 0 : -1}
          onClick={() => track("cta_clicked", { cta: "sticky_mobile" })}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-ink px-5 py-3.5 text-[15px] font-semibold text-[var(--on-dark)]"
        >
          Create my first quotation free <ArrowRight className="h-4 w-4" />
        </Link>
        <button
          type="button"
          tabIndex={show ? 0 : -1}
          aria-label="Hide this bar"
          onClick={() => {
            setClosed(true);
            try {
              sessionStorage.setItem(KEY, "1");
            } catch {
              /* private mode */
            }
          }}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted ring-1 ring-line"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-1 text-center text-[11.5px] text-muted">No card needed for your first quotation</p>
    </div>
  );
}
