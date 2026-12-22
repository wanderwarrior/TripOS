import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { metaPayload } from "./ad-platforms";

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) Version/17.5 Mobile Safari/604.1";
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

afterEach(() => vi.unstubAllEnvs());

describe("metaPayload", () => {
  it("sends what Meta requires for a website event", () => {
    const body = metaPayload(
      { name: "registration_completed", agencyId: "a1", eventId: "registration_completed:a1" },
      { email: " Owner@Example.test ", ids: { fbp: "fb.1.1.2", fbc: "fb.1.1.abc", ua: UA } },
    )!;
    const event = body.data[0];
    expect(event).toMatchObject({
      event_name: "CompleteRegistration",
      event_id: "registration_completed:a1", // same id as the browser copy, so Meta counts it once
      action_source: "website",
    });
    expect(event.event_source_url).toMatch(/^https:\/\//);
    expect(event.user_data).toEqual({
      external_id: [sha256("a1")],
      em: [sha256("owner@example.test")],
      fbp: "fb.1.1.2",
      fbc: "fb.1.1.abc",
      client_user_agent: UA,
    });
    expect(body).not.toHaveProperty("test_event_code");
  });

  it("adds the value to a purchase, and the test code while testing", () => {
    vi.stubEnv("META_TEST_EVENT_CODE", "TEST12345");
    const body = metaPayload(
      { name: "subscription_first_payment", agencyId: "a1", eventId: "pay_pay_1", value: 1499, currency: "INR" },
      { email: null, ids: {} },
    )!;
    expect(body.data[0]).toMatchObject({ event_name: "Purchase", custom_data: { value: 1499, currency: "INR" } });
    expect(body.data[0].user_data).not.toHaveProperty("client_user_agent");
    expect(body).toHaveProperty("test_event_code", "TEST12345");
  });

  it("sends nothing for events Meta doesn't take", () => {
    expect(metaPayload({ name: "subscription_renewed", agencyId: "a1", eventId: "x" }, { email: null, ids: {} })).toBeNull();
  });
});
