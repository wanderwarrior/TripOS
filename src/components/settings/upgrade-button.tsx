"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";

export function UpgradeButton({label}:{label:string}) {
  const {pending} = useFormStatus();
  return <button type="submit" disabled={pending}
    className="rounded-lg bg-ink px-4 py-3 text-white text-sm font-medium disabled:opacity-60">
    {pending ? "Checking…" : label}
  </button>;
}

// Re-read webhook-confirmed access while the billing screen is visible.
// Never start or retry a payment from a timer.
export function ActivationCheck() {
  const router = useRouter();
  useEffect(() => {
    let remaining = 12;
    const check = () => {
      if (!document.hidden && remaining > 0) {
        remaining--;
        router.refresh();
      }
    };
    const timer = window.setInterval(check, 10000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);
  return null;
}
