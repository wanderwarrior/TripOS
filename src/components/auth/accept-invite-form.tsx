"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/auth/password-input";
import { acceptInviteAction } from "@/server/actions/auth";

/**
 * `existingAccount` is only ever true when the visitor is already signed in as
 * the invited account (the page sends everyone else with an account to sign
 * in first): an invite link must never set a password on an existing account.
 */
export function AcceptInviteForm({ token, existingAccount = false }: { token: string; existingAccount?: boolean }) {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (isPending) return;
    setError(null);
    startTransition(async () => {
      try {
        const res = await acceptInviteAction(existingAccount ? { token } : { token, name, password });
        if (res && !res.ok) setError(res.error);
      } catch (err) {
        if (err instanceof Error && err.message === "NEXT_REDIRECT") throw err;
        toast.error("Couldn't join just now. Check your connection and try again.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {existingAccount ? null : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="invite-name">Your name</Label>
            <Input
              id="invite-name"
              required
              minLength={2}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="invite-password">Set a password</Label>
            <PasswordInput
              id="invite-password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8+ characters"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "invite-error" : undefined}
            />
          </div>
        </>
      )}
      {error ? (
        <p id="invite-error" role="alert" className="text-[12px] text-bad-ink">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={isPending}>
        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {existingAccount ? "Join the team" : "Accept invite & sign in"}
      </Button>
    </form>
  );
}
