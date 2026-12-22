import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";

// Per-agency payment-link webhook: a valid signature for agency B must not
// mark agency A's link paid; processing errors must be retryable.
vi.mock("server-only", () => ({}));
const s = vi.hoisted(() => ({ links: [] as { providerLinkId: string; agencyId: string }[], paid: [] as string[], fail: false }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    paymentLink: {
      findFirst: async ({ where }: { where: { providerLinkId: string; agencyId: string } }) =>
        s.links.find((l) => l.providerLinkId === where.providerLinkId && l.agencyId === where.agencyId) ?? null,
    },
  },
}));
vi.mock("@/server/services/integrations", () => ({
  getAgencyRazorpayConfig: async (agencyId: string) => ({ credentials: { webhookSecret: "secret-" + agencyId } }),
}));
vi.mock("@/server/services/payment-links", () => ({
  recordPaymentLinkPaid: async ({ providerLinkId }: { providerLinkId: string }) => {
    if (s.fail) throw new Error("db down");
    s.paid.push(providerLinkId);
    return "recorded";
  },
  markPaymentLinkStatus: async () => {},
}));

import { POST } from "./route";

function call(agencyId: string, linkId: string, secret = "secret-" + agencyId) {
  const raw = JSON.stringify({ event: "payment_link.paid", payload: { payment_link: { entity: { id: linkId } }, payment: { entity: { id: "pay_1" } } } });
  const req = new Request("http://localhost/api/webhooks/razorpay/" + agencyId, {
    method: "POST", body: raw, headers: { "x-razorpay-signature": createHmac("sha256", secret).update(raw).digest("hex") },
  });
  return POST(req as never, { params: Promise.resolve({ agencyId }) });
}

beforeEach(() => {
  s.links = [{ providerLinkId: "plink_A", agencyId: "agA" }, { providerLinkId: "plink_B", agencyId: "agB" }];
  s.paid = [];
  s.fail = false;
});

describe("per-agency Razorpay webhook", () => {
  it("records the agency's own paid link", async () => {
    expect((await call("agA", "plink_A")).status).toBe(200);
    expect(s.paid).toEqual(["plink_A"]);
  });

  it("ignores another agency's link, even with a valid signature for this URL", async () => {
    const res = await call("agB", "plink_A");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ignored: "unknown_link" });
    expect(s.paid).toEqual([]);
  });

  it("rejects a signature made with another agency's secret", async () => {
    expect((await call("agA", "plink_A", "secret-agB")).status).toBe(401);
  });

  it("answers 503 on a processing error so Razorpay retries", async () => {
    s.fail = true;
    expect((await call("agA", "plink_A")).status).toBe(503);
  });
});
