import { describe, expect, it } from "vitest";
import { isPdfRenderableImage, toAbsoluteUrl } from "./asset-url";

describe("toAbsoluteUrl", () => {
  it("leaves absolute and data URLs alone and promotes relative paths", () => {
    expect(toAbsoluteUrl("https://cdn.example/a.png")).toBe("https://cdn.example/a.png");
    expect(toAbsoluteUrl("data:image/png;base64,AA")).toBe("data:image/png;base64,AA");
    expect(toAbsoluteUrl("/uploads/a.png")).toMatch(/^https?:\/\/[^/]+\/uploads\/a\.png$/);
    expect(toAbsoluteUrl(null)).toBeNull();
  });
});

describe("isPdfRenderableImage", () => {
  it("accepts PNG and JPEG only", () => {
    expect(isPdfRenderableImage("https://cdn.example/uploads/x.PNG")).toBe(true);
    expect(isPdfRenderableImage("https://cdn.example/x.jpeg?v=2")).toBe(true);
    expect(isPdfRenderableImage("data:image/jpeg;base64,AA")).toBe(true);
    expect(isPdfRenderableImage("https://cdn.example/x.webp")).toBe(false);
    expect(isPdfRenderableImage("https://cdn.example/x.avif")).toBe(false);
    expect(isPdfRenderableImage(null)).toBe(false);
  });
});
