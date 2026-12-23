import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { actionError, errorMessage, isNewVersionError, isNewVersionText, isUserError, NEW_VERSION_MESSAGE, parseInput, UserError } from "./action-error";

const redacted = Object.assign(
  new Error("An error occurred in the Server Components render. The specific message is omitted in production builds to avoid leaking sensitive details."),
  { digest: "2315676393" }
);

describe("server action errors in production", () => {
  it("a UserError's message survives as its digest", () => {
    const thrown = new UserError("Confirm the vendor before generating a voucher.");
    // What the browser receives: the generic message, the digest kept.
    const received = Object.assign(new Error(redacted.message), { digest: thrown.digest });
    expect(errorMessage(received, "Couldn't do that")).toBe("Confirm the vendor before generating a voucher.");
    expect(errorMessage(Object.assign(new Error("x"), { digest: `${thrown.digest}@E42` }), "f")).toBe("Confirm the vendor before generating a voucher.");
  });

  it("never shows the redacted crash text; uses the fallback instead", () => {
    expect(errorMessage(redacted, "Couldn't save the contact")).toBe("Couldn't save the contact");
    expect(errorMessage("weird", "Fallback")).toBe("Fallback");
    expect(errorMessage(null, "Fallback")).toBe("Fallback");
  });

  it("keeps ordinary client-side messages and explains network failures", () => {
    expect(errorMessage(new Error("Pick a vendor"), "f")).toBe("Pick a vendor");
    expect(errorMessage(new TypeError("Failed to fetch"), "f")).toBe("No connection. Check your internet and try again.");
  });
});

describe("parseInput", () => {
  const schema = z.object({
    name: z.string().min(1, "Name is required").max(80),
    email: z.string().email().optional(),
    adults: z.number().int().min(1).max(40),
    travelStartDate: z.string().min(1),
  });
  const ok = { name: "Asha", adults: 2, travelStartDate: "2027-01-01" };
  const msg = (input: unknown) => {
    try { parseInput(schema, input); } catch (e) { return errorMessage(e, "fallback"); }
    return "parsed";
  };

  it("passes valid input through", () => expect(parseInput(schema, ok)).toEqual(ok));
  it("names the field in plain words", () => {
    expect(msg({ ...ok, email: "nope" })).toBe("Email: enter a valid email address");
    expect(msg({ ...ok, adults: 99 })).toBe("Adults: must be 40 or less");
    expect(msg({ ...ok, name: "x".repeat(81) })).toBe("Name: use 80 characters or fewer");
    expect(msg({ ...ok, travelStartDate: "" })).toBe("Travel start date: is required");
  });
  it("keeps a schema's own message", () => expect(msg({ ...ok, name: "" })).toBe("Name is required"));
});

describe("actionError", () => {
  it("passes our own messages through (prod hides thrown ones)", () => {
    expect(actionError(new Error("This invoice was already issued."), "x")).toEqual({ ok: false, error: "This invoice was already issued." });
  });
  it("shows the first validation message, not the zod JSON", () => {
    const r = z.object({ amount: z.number().min(1, "Amount must be at least ₹1") }).safeParse({ amount: 0 });
    expect(actionError(r.error, "x").error).toBe("Amount must be at least ₹1");
  });
  it("never leaks database errors", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const e = new Prisma.PrismaClientKnownRequestError("Unique constraint failed on Invoice_agencyId_invoiceNumber_key", { code: "P2002", clientVersion: "5" });
    expect(actionError(e, "Couldn't issue the invoice.")).toEqual({ ok: false, error: "Couldn't issue the invoice." });
  });
  it("re-throws Next's redirect signal", () => {
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" });
    expect(() => actionError(redirect, "x")).toThrow("NEXT_REDIRECT");
  });
});

describe("a page left open across a deploy", () => {
  // What the browser gets when it calls an action id the new build doesn't have.
  const skew = Object.assign(new Error('Server Action "7f3a9c" was not found on the server. Read more: https://nextjs.org/docs/messages/failed-to-find-server-action'), { name: "UnrecognizedActionError" });

  it("is told to reload, not shown Next's internals", () => {
    expect(isNewVersionError(skew)).toBe(true);
    // Recognised by message too, in case the name changes.
    expect(isNewVersionError(new Error(skew.message))).toBe(true);
    expect(errorMessage(skew, "Couldn't save")).toBe(NEW_VERSION_MESSAGE);
    expect(isNewVersionText(skew.message)).toBe(true);
    expect(isNewVersionText(NEW_VERSION_MESSAGE)).toBe(true);
  });

  it("leaves other errors alone", () => {
    expect(isNewVersionError(new TypeError("Failed to fetch"))).toBe(false);
    expect(isNewVersionError(redacted)).toBe(false);
    expect(isNewVersionError(null)).toBe(false);
    expect(isNewVersionText("Pick a vendor")).toBe(false);
  });

  it("tells a refusal (don't retry) from a failure (retry)", () => {
    expect(isUserError(new UserError("This import was already converted."))).toBe(true);
    expect(isUserError(Object.assign(new Error(redacted.message), { digest: new UserError("x").digest }))).toBe(true);
    expect(isUserError(redacted)).toBe(false);
    expect(isUserError(new TypeError("Failed to fetch"))).toBe(false);
  });
});
