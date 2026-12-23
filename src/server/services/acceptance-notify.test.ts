import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const { acceptanceEmail } = await import("./acceptance-notify");

describe("acceptanceEmail", () => {
  it("tells the owner which proposal was accepted and links to the trip", () => {
    const m = acceptanceEmail({ destination: "Kerala", optionName: null, url: "https://x.test/trips/t1" });
    expect(m.subject).toBe("Your client accepted the Kerala proposal");
    expect(m.text).toContain("https://x.test/trips/t1");
    expect(m.html).toContain("https://x.test/trips/t1");
  });

  it("names the chosen option and escapes agency-typed text", () => {
    const m = acceptanceEmail({ destination: "Bali <b>", optionName: "Premium", url: "u" });
    expect(m.subject).toBe("Your client accepted the Bali <b> (Premium) proposal");
    expect(m.html).toContain("Bali &lt;b&gt; (Premium)");
    expect(m.html).not.toContain("<b> (Premium)");
  });

  it("adds the trial offer only when it was the agency's free proposal", () => {
    const free = acceptanceEmail({ destination: "Goa", optionName: null, url: "u", trialUrl: "https://x.test/settings/billing" });
    expect(free.text).toContain("This was your free proposal");
    expect(free.text).toContain("https://x.test/settings/billing");
    expect(free.html).toContain("start it in Billing");
    const paid = acceptanceEmail({ destination: "Goa", optionName: null, url: "u" });
    expect(paid.text).not.toContain("free proposal");
    expect(paid.html).not.toContain("Billing");
  });
});
