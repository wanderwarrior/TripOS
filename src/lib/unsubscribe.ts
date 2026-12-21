import "server-only";
// Signed unsubscribe links for lifecycle emails: /unsubscribe?u=<userId>&t=<hmac>.
// The token can only opt that one user out of product emails (or back in);
// billing and security emails are always sent.

import { createHmac, timingSafeEqual } from "node:crypto";

function secret() {
  const s = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set");
  return s;
}

export function unsubscribeToken(userId: string): string {
  return createHmac("sha256", secret()).update(`unsub:${userId}`).digest("base64url").slice(0, 32);
}

export function validUnsubscribe(userId: string | null | undefined, token: string | null | undefined): boolean {
  if (!userId || !token || !/^[a-z0-9]{10,40}$/i.test(userId) || !/^[A-Za-z0-9_-]{32}$/.test(token)) return false;
  const expected = Buffer.from(unsubscribeToken(userId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function unsubscribeUrl(base: string, userId: string): string {
  return `${base.replace(/\/$/, "")}/unsubscribe?u=${encodeURIComponent(userId)}&t=${unsubscribeToken(userId)}`;
}

/** RFC 8058 one-click endpoint (mail apps POST to it). */
export function oneClickUrl(base: string, userId: string): string {
  return `${base.replace(/\/$/, "")}/api/unsubscribe?u=${encodeURIComponent(userId)}&t=${unsubscribeToken(userId)}`;
}
