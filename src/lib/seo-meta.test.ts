import { describe, expect, it } from "vitest";
import { pageMeta } from "./seo-meta";

describe("pageMeta", () => {
  it("gives a page its own canonical and social card", () => {
    const m = pageMeta({ title: "Pricing", description: "From ₹1,499/month.", path: "/pricing" });
    expect(m.alternates).toEqual({ canonical: "/pricing" });
    expect(m.openGraph).toMatchObject({ title: "Pricing · tripOS", description: "From ₹1,499/month.", url: "/pricing" });
    expect((m.openGraph as { images: unknown[] }).images).toHaveLength(1);
    expect(m.twitter).toMatchObject({ card: "summary_large_image", title: "Pricing · tripOS" });
  });
  it("doesn't repeat the brand and keeps extra fields such as robots", () => {
    const m = pageMeta({ title: "tripOS Academy", description: "d", path: "/academy", robots: { index: false, follow: true } });
    expect(m.openGraph).toMatchObject({ title: "tripOS Academy" });
    expect(m.robots).toEqual({ index: false, follow: true });
  });
});
