"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

type RazorpayInstance = {
  open(): void;
  on(event: "payment.failed", cb: (r: { error?: { description?: string } }) => void): void;
};
declare global {
  interface Window {
    Razorpay?: new (options: object) => RazorpayInstance;
  }
}

function loadScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => resolve(!!window.Razorpay));
    script.addEventListener("error", () => resolve(false));
    if (!existing) {
      script.src = SCRIPT;
      script.async = true;
      document.body.appendChild(script);
    }
  });
}

/**
 * Opens Razorpay's checkout on top of the billing page so the owner approves
 * autopay without leaving tripOS. Approval only brings them back to Billing,
 * where access waits for the webhook-confirmed subscription state: nothing
 * here grants a plan or a trial.
 */
export function RazorpayCheckout({
  keyId,
  subscriptionId,
  autoOpen,
  prefill,
}: {
  keyId: string;
  subscriptionId: string;
  autoOpen: boolean;
  prefill: { name?: string; email?: string };
}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "loading" | "open" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const opened = useRef(false);

  const open = useCallback(async () => {
    setMessage(null);
    setState("loading");
    if (!(await loadScript()) || !window.Razorpay) {
      setState("error");
      setMessage("Razorpay checkout didn't load. Check your connection, or use Razorpay's page below.");
      return;
    }
    const rzp = new window.Razorpay({
      key: keyId,
      subscription_id: subscriptionId,
      name: "tripOS",
      description: "Autopay for your tripOS plan",
      prefill,
      theme: { color: "#C8A96A" },
      handler: () => router.replace("/settings/billing?approved=1"),
      modal: { ondismiss: () => setState("idle") },
    });
    rzp.on("payment.failed", (r) => {
      setMessage(
        (r.error?.description ? r.error.description + " " : "") +
          "Nothing was charged. You can try again with another UPI app or card."
      );
    });
    rzp.open();
    setState("open");
  }, [keyId, subscriptionId, prefill, router]);

  useEffect(() => {
    if (!autoOpen || opened.current) return;
    opened.current = true;
    // Drop ?pay=1 so a reload doesn't pop the checkout open again.
    window.history.replaceState(window.history.state, "", "/settings/billing");
    void open();
  }, [autoOpen, open]);

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void open()}
        disabled={state === "loading" || state === "open"}
        className="rounded-full bg-gold px-5 py-3 text-sm font-medium text-[#0c1620] shadow-soft transition hover:brightness-105 disabled:opacity-60"
      >
        {state === "loading" ? "Opening Razorpay…" : state === "open" ? "Razorpay is open" : "Approve autopay on Razorpay"}
      </button>
      {message && (
        <p role="alert" className="rounded-xl bg-warn-soft p-3 text-sm text-warn-ink">
          {message}
        </p>
      )}
    </div>
  );
}
