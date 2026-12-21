import { describe, expect, it } from "vitest";
import {
  activityKeywords,
  assignPhotos,
  cityFromTitle,
  excursionFromTitle,
  placesIn,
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

describe("multi-place destinations", () => {
  it("splits what the catalog doesn't know as one place", () => {
    expect(placesIn("Shimla and Manali")).toEqual(["Shimla", "Manali"]);
    expect(placesIn("Shimla & Manali")).toEqual(["Shimla", "Manali"]);
    expect(placesIn("Shimla-Manali")).toEqual(["Shimla", "Manali"]);
    expect(placesIn("Delhi to Agra")).toEqual(["Delhi", "Agra"]);
    // A hyphen only splits known places.
    expect(placesIn("Rio-de-Janeiro")).toEqual(["Rio-de-Janeiro"]);
  });

  it("searches each place for the cover, then their region, then the text as typed", () => {
    expect(destinationQueries("Shimla and Manali")).toEqual(["Shimla", "Manali", "Himachal Pradesh", "Shimla and Manali"]);
    // Single places are unchanged.
    expect(destinationQueries("Manali")).toEqual(["Manali", "Himachal Pradesh"]);
    expect(destinationQueries("Kerala")).toEqual(["Kerala"]);
  });

  it("finds a day's city in its title when the itinerary left it out", () => {
    expect(cityFromTitle("Day 4: Drive from Shimla to Manali", "Shimla and Manali")).toBe("Manali");
    expect(cityFromTitle("Day 2: Kufri excursion", "Shimla and Manali")).toBeNull();
    expect(dayQueries({ city: null, title: "Day 4: Drive from Shimla to Manali" }, "Shimla and Manali").slice(0, 2)).toEqual([
      "Manali India",
      "Manali",
    ]);
  });

  it("while searching, a slot waits for its own query instead of taking a broader one", () => {
    const slots = [
      { key: "cover" as const, queries: ["Shimla"] },
      { key: 0, queries: ["Manali India", "Manali", "Shimla"] },
    ];
    const hits = new Map([["Shimla", [hit(1), hit(2)]], ["Manali India", [] as PhotoHit[]]]);
    expect(assignPhotos(slots, hits, [], { waitForSearch: true }).has(0)).toBe(false);
    expect(assignPhotos(slots, hits).get(0)?.id).toBe(2);
  });
});

describe("day trips", () => {
  it("pictures where the day is spent, not where the traveller sleeps", () => {
    expect(excursionFromTitle("Srinagar to Pahalgam to Srinagar (95 kms / approx. 3 hrs)")).toBe("Pahalgam");
    expect(excursionFromTitle("Srinagar to Sonmarg to Srinagar")).toBe("Sonamarg");
    expect(excursionFromTitle("Excursion to Gulmarg")).toBe("Gulmarg");
    expect(excursionFromTitle("Seminyak to Ubud")).toBeNull();
    expect(excursionFromTitle("Srinagar Arrival and Local Sightseeing")).toBeNull();
    const q = dayQueries({ city: "Srinagar", title: "Srinagar to Gulmarg to Srinagar", activities: ["Dal Lake shikara ride"] }, "Kashmir");
    expect(q[0]).toMatch(/^Gulmarg/);
    expect(q).toContain("Srinagar");
  });
});
