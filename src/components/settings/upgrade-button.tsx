"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";

export function UpgradeButton({label}:{label:string}) {
  const {pending} = useFormStatus();
  return <button type="submit" disabled={pending}
    className="rounded-full bg-gold px-5 py-3 text-sm font-medium text-[#0c1620] shadow-soft transition hover:brightness-105 disabled:opacity-60">
    {pending ? "Checking…" : label}
  </button>;
}

// Re-read webhook-confirmed access while the billing screen is visible.
// Never start or retry a payment from a timer.
export function ActivationCheck({ every = 10000, times = 12 }: { every?: number; times?: number }) {
  const router = useRouter();
  useEffect(() => {
    let remaining = times;
    const check = () => {
      if (!document.hidden && remaining > 0) {
        remaining--;
        router.refresh();
      }
    };
    const timer = window.setInterval(check, every);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router, every, times]);
  return null;
}
