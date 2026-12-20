import { describe, expect, it } from "vitest";
import {
  activityKeywords,
  assignPhotos,
  dayQueries,
  destinationQueries,
  isStockPhoto,
  photoSlots,
  storedPhotoId,
  type PhotoHit,
} from "./photo-plan";

const hit = (id: number, width = 1280): PhotoHit => ({ id, url: `https://cdn.example/${id}.jpg`, width, height: 853, pageURL: "", user: "" });

describe("photo plan", () => {
  it("turns activity names into short search words", () => {
    expect(activityKeywords("Grand Palace & Wat Phra Kaew")).toBe("Grand Palace");
    expect(activityKeywords("Taj Mahal at sunrise")).toBe("Taj Mahal");
    expect(activityKeywords("Coral Island (Koh Larn) tour")).toBe("Coral Island");
    expect(activityKeywords("Desert safari with BBQ dinner")).toBe("Desert safari");
    expect(activityKeywords("Chao Phraya dinner cruise")).toBe("Chao Phraya");
  });

  it("searches from the day's best-known activity down to the destination", () => {
    expect(dayQueries({ city: "Agra", activities: ["Taj Mahal at sunrise"] }, "Golden Triangle")).toEqual([
      "Taj Mahal Agra",
      "Agra India",
      "Agra",
      "Golden Triangle",
      "Delhi",
    ]);
    // Agent's own activity text isn't a search term; unknown cities still work.
    expect(dayQueries({ city: "Atlantis", activities: ["Lunch with the in-laws"] }, "Thailand")).toEqual([
      "Atlantis",
      "Thailand",
    ]);
    expect(dayQueries({ city: "Dubai", activities: [] }, "Dubai")).toEqual(["Dubai United Arab Emirates", "Dubai", "United Arab Emirates"]);
    expect(destinationQueries("UAE")).toEqual(["United Arab Emirates"]);
    expect(destinationQueries("Agra")).toEqual(["Agra", "Uttar Pradesh"]);
    expect(destinationQueries("Europe")).toEqual(["Europe", "Paris"]);
  });

  it("only fills the cover and days without a photo", () => {
    const slots = photoSlots(
      {
        summary: "",
        coverImageUrl: "https://agency.example/cover.jpg",
        days: [
          { title: "1", city: "Bangkok", imageUrl: "https://agency.example/own.jpg" },
          { title: "2", city: "Bangkok" },
        ],
      },
      "Thailand"
    );
    expect(slots.map((s) => s.key)).toEqual([1]);
  });

  it("never uses the same photo twice and skips small ones", () => {
    const slots = [
      { key: "cover" as const, queries: ["Thailand"] },
      { key: 0, queries: ["Bangkok Thailand", "Bangkok"] },
      { key: 1, queries: ["Bangkok Thailand", "Bangkok"] },
      { key: 2, queries: ["Pattaya"] },
    ];
    const hits = new Map([
      ["Thailand", [hit(1), hit(2)]],
      ["Bangkok Thailand", [hit(1), hit(3, 640), hit(4)]],
      ["Bangkok", [hit(5)]],
      ["Pattaya", []],
    ]);
    const out = assignPhotos(slots, hits, [2]);
    expect(out.get("cover")?.id).toBe(1);
    expect(out.get(0)?.id).toBe(4);
    expect(out.get(1)?.id).toBe(5);
    expect(out.has(2)).toBe(false);
  });

  it("recognises our stored stock photos", () => {
    expect(storedPhotoId("https://pub-x.r2.dev/photos/pixabay/123456.jpg")).toBe(123456);
    expect(storedPhotoId("/photos/pixabay/9.png")).toBe(9);
    expect(storedPhotoId("https://pub-x.r2.dev/uploads/abc.jpg")).toBeNull();
    expect(isStockPhoto(null)).toBe(false);
  });
});
