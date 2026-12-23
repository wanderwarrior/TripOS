// Error messages from server actions, readable in production.
//
// Next.js replaces the message of every error a server action throws with
// "An error occurred in the Server Components render. The specific message is
// omitted in production builds…" before it reaches the browser, so the
// friendly messages the actions throw ("Pick a vendor", "Confirm the vendor
// before generating a voucher") never reached the agent. Next does pass the
// error's `digest` through unchanged, so a UserError carries its message
// there and errorMessage() reads it back on the client.

import { unstable_rethrow } from "next/navigation";
import { ZodError, type ZodType } from "zod";

const PREFIX = "tripos-user:";

/** Production's stand-in for every server error message. */
export const REDACTED_ERROR_MARKER = "omitted in production builds";

/** An error whose message is meant for the person using the app. */
export class UserError extends Error {
  digest: string;
  constructor(message: string) {
    super(message);
    this.name = "UserError";
    this.digest = PREFIX + message;
  }
}

/**
 * Parse server-action input, turning a validation failure into a UserError
 * that names the field ("Email: Invalid email address") instead of a
 * redacted crash.
 */
export function parseInput<T>(schema: ZodType<T>, input: unknown, labels: Record<string, string> = {}): T {
  const res = schema.safeParse(input);
  if (res.success) return res.data;
  const issue = res.error.issues[0];
  const key = issue?.path.map(String).join(".") ?? "";
  const label = labels[key] ?? (key ? key.charAt(0).toUpperCase() + key.slice(1).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase() : "");
  if (!issue) throw new UserError("Check what you entered and try again.");
  const text = friendlyIssue(issue);
  // A schema's own message ("Name is required") already reads as a sentence.
  throw new UserError(label && text !== issue.message ? `${label}: ${text}` : text);
}

type Issue = { code: string; message: string; origin?: string; maximum?: unknown; minimum?: unknown; format?: string };

/** Zod's own wording ("Too big: expected number to be <=40") in plain words; custom messages pass through. */
export function friendlyIssue(issue: Issue): string {
  const custom = !/^(Too big|Too small|Invalid|Expected)/.test(issue.message);
  if (custom) return issue.message;
  const max = Number(issue.maximum);
  const min = Number(issue.minimum);
  switch (issue.code) {
    case "too_big":
      if (issue.origin === "string") return `use ${max} characters or fewer`;
      if (issue.origin === "array") return `choose at most ${max}`;
      return `must be ${max} or less`;
    case "too_small":
      if (issue.origin === "string") return min <= 1 ? "is required" : `use at least ${min} characters`;
      if (issue.origin === "array") return `choose at least ${min}`;
      return `must be at least ${min}`;
    case "invalid_format":
      return issue.format === "email" ? "enter a valid email address" : "isn't in the right format";
    case "invalid_type":
      return "is missing or not valid";
    default:
      return "isn't valid";
  }
}

/**
 * Shown when a page open from before a deploy calls the server. Next.js gives
 * server actions new ids on every build, so the old page's calls reach a
 * server that no longer knows them ("Server Action … was not found on the
 * server"); nothing the agent did is wrong, and a reload fixes it.
 */
export const NEW_VERSION_MESSAGE = "tripOS has been updated. Reload this page to keep working.";
const UNKNOWN_ACTION = /Server Action "[^"]*" was not found on the server/;

/** True for the error a call from a page older than the running deploy gets. */
export function isNewVersionError(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const { name, message } = e as { name?: unknown; message?: unknown };
  return name === "UnrecognizedActionError" || (typeof message === "string" && UNKNOWN_ACTION.test(message));
}

/** True for a UserError thrown by an action: the server refused, so retrying won't help. */
export function isUserError(e: unknown): boolean {
  const digest = e && typeof e === "object" ? (e as { digest?: unknown }).digest : null;
  return typeof digest === "string" && digest.startsWith(PREFIX);
}

/** True for that error's text, raw or already made readable. */
export function isNewVersionText(text: string): boolean {
  return text === NEW_VERSION_MESSAGE || UNKNOWN_ACTION.test(text);
}

/** What to show for an error caught from a server action call. */
export function errorMessage(e: unknown, fallback: string): string {
  if (isNewVersionError(e)) return NEW_VERSION_MESSAGE;
  if (e && typeof e === "object") {
    const digest = (e as { digest?: unknown }).digest;
    if (typeof digest === "string" && digest.startsWith(PREFIX)) {
      // Next may append "@E123" error codes to digests.
      return digest.slice(PREFIX.length).replace(/@E\d+$/, "");
    }
    const message = (e as { message?: unknown }).message;
    if (typeof message === "string" && message && !message.includes(REDACTED_ERROR_MARKER)) {
      // A network failure reads as "Failed to fetch": say what to do.
      if (/failed to fetch|network ?error|load failed/i.test(message)) return "No connection. Check your internet and try again.";
      return message;
    }
  }
  return fallback;
}

// From audit/money: actions that return their error instead of throwing it.
// Next.js production builds replace a thrown error's message, so an action
// that wants its message shown can return it; database and validation
// internals never pass through, and Next's redirect / notFound signals are
// re-thrown. (UserError above is the throwing equivalent.)
export function actionError(e: unknown, fallback: string): { ok: false; error: string } {
  unstable_rethrow(e);
  if (e instanceof ZodError) return { ok: false, error: e.issues[0]?.message || fallback };
  if (e instanceof Error && !/^Prisma/.test(e.constructor.name)) return { ok: false, error: e.message || fallback };
  console.error("[action]", e);
  return { ok: false, error: fallback };
}
