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
});
