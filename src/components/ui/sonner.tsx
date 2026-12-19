"use client";
import { Toaster as SonnerToaster } from "sonner";

// While the cookie banner is open it sets --cookie-banner-h on <html>
// (see cookie-consent.tsx); lift toasts above it so neither hides the other.
// With no banner these resolve to sonner's defaults (32px / 16px).
const OFFSET = { bottom: "max(32px, calc(var(--cookie-banner-h, 0px) + 12px))" };
const MOBILE_OFFSET = { bottom: "max(16px, calc(var(--cookie-banner-h, 0px) + 8px))" };

export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      offset={OFFSET}
      mobileOffset={MOBILE_OFFSET}
      toastOptions={{
        classNames: {
          toast:
            "rounded-[10px] border border-line bg-paper shadow-lift text-ink",
          title: "font-medium text-ink",
          description: "text-muted",
          actionButton: "bg-inkwash text-[var(--on-dark)] rounded-[8px]",
          cancelButton: "bg-paper-2 text-ink rounded-[8px]",
        },
      }}
    />
  );
}
