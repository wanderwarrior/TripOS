"use client";

/** Reopens the cookie banner so a visitor can change their choice. */
export function CookieSettingsLink({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("tc-open-consent"))}
      className={className}
    >
      Cookie settings
    </button>
  );
}
