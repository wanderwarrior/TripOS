"use client";
import { Toaster as SonnerToaster, toast } from "sonner";
import { NEW_VERSION_MESSAGE, REDACTED_ERROR_MARKER, isNewVersionText } from "@/lib/action-error";

// In production Next.js replaces every server-action error message with a long
// "An error occurred in the Server Components render…" notice. Call sites that
// pass e.message straight to toast.error would show that to the agent; swap it
// for a plain sentence here, once, for the whole app. (Use errorMessage() from
// lib/action-error at call sites to show the action's own message.)
//
// A page left open across a deploy can't reach the server's actions any more
// ("Server Action … was not found on the server"). Every failed call would
// toast that; show one lasting notice with a Reload button instead.
const showError = toast.error;
toast.error = ((message, data) => {
  if (typeof message === "string" && isNewVersionText(message)) return promptReload();
  return showError(
    typeof message === "string" && message.includes(REDACTED_ERROR_MARKER)
      ? "Something went wrong. Check what you entered and try again."
      : message,
    data
  );
}) as typeof toast.error;

/** The one "tripOS was updated" notice: stays until the agent reloads. */
export function promptReload() {
  return showError(NEW_VERSION_MESSAGE, {
    id: "tripos-new-version",
    duration: Infinity,
    action: { label: "Reload", onClick: () => window.location.reload() },
  });
}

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
