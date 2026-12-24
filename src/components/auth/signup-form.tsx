"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/auth/password-input";
import { signupAction } from "@/server/actions/auth";
import { trackOncePerSession } from "@/lib/track";

type Field = "agencyName" | "name" | "email" | "phone" | "password";
const ORDER: Field[] = ["agencyName", "name", "email", "phone", "password"];

export function SignupForm({ next = null }: { next?: string | null }) {
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    agencyName: "",
  });
  // The server's message, shown under the field it's about.
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [isPending, startTransition] = useTransition();

  function update<K extends keyof typeof form>(k: K, v: string) {
    // "Registration started" (Meta Lead) = the visitor began filling the form.
    // Not on focus: the first field auto-focuses, so focus fires on page view.
    trackOncePerSession("registration_started", "signup", { method: "password" });
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (isPending) return;
    startTransition(async () => {
      try {
        const res = await signupAction({ ...form, next });
        if (res && !res.ok) {
          const field = ("field" in res ? res.field : undefined) as Field | undefined;
          const fields = ("fields" in res ? res.fields : undefined) as Partial<Record<Field, string>> | undefined;
          if (field && field in form) {
            const all = fields ?? { [field]: res.error };
            setErrors(all);
            // Focus the first problem in the order the form shows it.
            const first = ORDER.find((f) => all[f]) ?? field;
            document.getElementById(first)?.focus();
          } else {
            toast.error(res.error);
          }
        }
      } catch (err) {
        if (err instanceof Error && err.message === "NEXT_REDIRECT") throw err;
        toast.error("We could not complete signup. Retry or sign in if already registered.");
      }
    });
  }

  const err = (f: Field) =>
    errors[f] ? (
      <p id={`${f}-error`} role="alert" className="text-[12px] text-bad-ink">
        {errors[f]}
      </p>
    ) : null;
  const a11y = (f: Field) =>
    errors[f] ? { "aria-invalid": true, "aria-describedby": `${f}-error` } : {};

  return (
    <form
      onSubmit={submit}
      className="space-y-4"
    >
      <div className="space-y-1.5">
        <Label htmlFor="agencyName">Agency name</Label>
        <Input
          id="agencyName"
          required
          minLength={2}
          autoComplete="organization"
          value={form.agencyName}
          onChange={(e) => update("agencyName", e.target.value)}
          placeholder="e.g. Wanderwarrior Travels"
          autoFocus
          {...a11y("agencyName")}
        />
        {err("agencyName")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="name">Your name</Label>
        <Input
          id="name"
          required
          minLength={2}
          autoComplete="name"
          value={form.name}
          onChange={(e) => update("name", e.target.value)}
          {...a11y("name")}
        />
        {err("name")}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          required
          type="email"
          autoComplete="email"
          inputMode="email"
          value={form.email}
          onChange={(e) => update("email", e.target.value)}
          placeholder="you@gmail.com"
          {...a11y("email")}
        />
        {err("email")}
        {errors.email?.includes("already exists") ? (
          <p className="text-[12px] text-muted">
            <Link href="/login" className="text-ink underline">
              Sign in
            </Link>{" "}
            or{" "}
            <Link href="/forgot-password" className="text-ink underline">
              reset your password
            </Link>
            .
          </p>
        ) : null}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="phone">Phone (WhatsApp)</Label>
        <Input
          id="phone"
          required
          minLength={7}
          maxLength={20}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={form.phone}
          onChange={(e) => update("phone", e.target.value)}
          placeholder="+91 98470 12345"
          {...a11y("phone")}
        />
        {err("phone") ?? (
          <p className="text-[11px] text-muted">So we can help you get set up. We don&apos;t sell your data.</p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <PasswordInput
          id="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => update("password", e.target.value)}
          placeholder="8+ characters"
          {...a11y("password")}
        />
        {err("password")}
      </div>
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {isPending ? "Creating your account…" : "Create free account"}
      </Button>
      <p className="text-center text-[11px] leading-relaxed text-muted">
        Your first itinerary is free. Then a 7-day free trial: ₹0 today, cancel anytime. By creating an account you
        agree to the{" "}
        <Link href="/legal/terms" className="underline hover:text-ink">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/legal/privacy" className="underline hover:text-ink">
          Privacy Policy
        </Link>
        .
      </p>
    </form>
  );
}
