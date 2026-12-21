"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signupAction } from "@/server/actions/auth";
import { trackOncePerSession } from "@/lib/track";

export function SignupForm() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    agencyName: "",
  });
  const [isPending, startTransition] = useTransition();

  function update<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      try {
        const res = await signupAction(form);
        if (res && !res.ok) {
          if ("field" in res && res.field) document.getElementById(res.field)?.focus();
          toast.error(res.error);
        }
      } catch (err) {
        if (err instanceof Error && err.message === "NEXT_REDIRECT") throw err;
        toast.error("We could not complete signup. Retry or sign in if already registered.");
      }
    });
  }

  return (
    <form
      onSubmit={submit}
      onFocus={() => trackOncePerSession("registration_started", "signup", { method: "password" })}
      className="space-y-4"
    >
      <div className="space-y-1.5">
        <Label htmlFor="agencyName">Agency name</Label>
        <Input
          id="agencyName"
          required
          minLength={2}
          value={form.agencyName}
          onChange={(e) => update("agencyName", e.target.value)}
          placeholder="e.g. Wanderwarrior Travels"
          autoFocus
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="name">Your name</Label>
        <Input
          id="name"
          required
          minLength={2}
          value={form.name}
          onChange={(e) => update("name", e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="email">Work email</Label>
        <Input
          id="email"
          required
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={(e) => update("email", e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="phone">Phone (WhatsApp)</Label>
        <Input
          id="phone"
          required
          minLength={7}
          type="tel"
          autoComplete="tel"
          value={form.phone}
          onChange={(e) => update("phone", e.target.value)}
          placeholder="+91 …"
        />
        <p className="text-[11px] text-muted">
          Your first itinerary is free. Then a 7-day free trial: ₹0 today, cancel anytime.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          required
          minLength={8}
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => update("password", e.target.value)}
          placeholder="8+ characters"
        />
      </div>
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Create free account
      </Button>
    </form>
  );
}
