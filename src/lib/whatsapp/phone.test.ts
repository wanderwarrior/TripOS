import { describe, expect, it } from "vitest";
import { waMeLink, waShareLink } from "./phone";

describe("waShareLink", () => {
  it("opens the client's chat when the phone is valid", () => {
    expect(waShareLink("98765 43210", "Hi & bye")).toBe("https://wa.me/919876543210?text=Hi%20%26%20bye");
    expect(waShareLink("+44 7700 900123", "x")).toBe("https://wa.me/447700900123?text=x");
  });

  it("falls back to WhatsApp's chat picker when there is no usable phone", () => {
    expect(waShareLink(null, "Your trip: https://t.co/a?b=1")).toBe(
      "https://wa.me/?text=Your%20trip%3A%20https%3A%2F%2Ft.co%2Fa%3Fb%3D1",
    );
    expect(waShareLink("12", "x")).toBe("https://wa.me/?text=x");
    expect(waMeLink("12", "x")).toBeNull();
  });
});
