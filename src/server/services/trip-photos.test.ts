import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const store = new Map<string, { body: Buffer; lastModified: Date }>();
vi.mock("@/lib/r2", () => ({
  objectUrl: (key: string) => `https://cdn.test/${key}`,
  putObject: async (key: string, body: Buffer | string) => {
    store.set(key, { body: Buffer.from(body), lastModified: new Date() });
    return `https://cdn.test/${key}`;
  },
  readObject: async (key: string) => store.get(key) ?? null,
  objectExists: async (key: string) => store.has(key),
  isR2Configured: true,
}));

const { attachTripPhotos, anotherPhoto, checkStockPhotos, searchPhotos } = await import("./trip-photos");

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
let now = 1_800_000_000_000;
let calls: string[] = [];

function fakeFetch(results: Record<string, number[]>, opts: { image?: Buffer; status?: number } = {}) {
  return (async (input: string | URL) => {
    const url = new URL(String(input));
    if (url.hostname === "pixabay.com") {
      const q = url.searchParams.get("q") ?? "";
      calls.push(q);
      expect(url.searchParams.get("key")).toBe("test-key");
      expect(url.searchParams.get("safesearch")).toBe("true");
      if (opts.status) return new Response("", { status: opts.status });
      const ids = results[q] ?? [];
      return Response.json({
        hits: ids.map((id) => ({ id, largeImageURL: `https://img.test/${id}.jpg`, imageWidth: 4000, imageHeight: 2600, pageURL: "https://pixabay.com/x", user: "u" })),
      });
    }
    return new Response(new Uint8Array(opts.image ?? JPEG));
  }) as typeof fetch;
}

// null = no key (an explicit undefined would pick up the default).
const deps = (f: typeof fetch, apiKey: string | null = "test-key") => ({ fetch: f, apiKey: apiKey ?? undefined, now: () => now });

const trip = () => ({
  summary: "",
  days: [
    { title: "Day 1", city: "Bangkok", activities: ["Chao Phraya dinner cruise"] },
    { title: "Day 2", city: "Bangkok", activities: ["Grand Palace & Wat Phra Kaew"] },
    { title: "Day 3", city: "Pattaya", activities: [], imageUrl: "https://agency.test/own.jpg" },
    { title: "Day 4", city: "Pattaya", activities: [] },
  ],
});

// A Shimla–Manali brief as the AI returns it: day 4's city is only in its title.
const himachal = () => ({
  summary: "",
  days: [
    { title: "Day 1: Arrive in Shimla", city: "Shimla", activities: [] },
    { title: "Day 2: Kufri excursion", city: "Shimla", activities: [] },
    { title: "Day 3: Shimla at leisure", city: "Shimla", activities: [] },
    { title: "Day 4: Drive from Shimla to Manali", city: null, activities: [] },
    { title: "Day 5: Solang Valley", city: "Manali", activities: [] },
    { title: "Day 6: Manali local sightseeing", city: "Manali", activities: [] },
  ],
});

beforeEach(() => {
  store.clear();
  calls = [];
});

describe("trip photos", () => {
  it("gives the cover and each empty day its own stored photo", async () => {
    const f = fakeFetch({ Thailand: [1], "Chao Phraya Bangkok": [2], "Grand Palace Bangkok": [3], "Pattaya Thailand": [4] });
    const out = await attachTripPhotos(trip(), "Thailand", { deps: deps(f) });
    expect(out.coverImageUrl).toBe("https://cdn.test/photos/pixabay/1.jpg");
    expect(out.days.map((d) => d.imageUrl)).toEqual([
      "https://cdn.test/photos/pixabay/2.jpg",
      "https://cdn.test/photos/pixabay/3.jpg",
      "https://agency.test/own.jpg",
      "https://cdn.test/photos/pixabay/4.jpg",
    ]);
    expect(store.has("photos/pixabay/q/thailand.json")).toBe(true);
  });

  it("caches searches for 24 hours", async () => {
    const f = fakeFetch({ Bangkok: [7] });
    await searchPhotos("Bangkok", now + 5000, deps(f));
    await searchPhotos("Bangkok", now + 5000, deps(f));
    expect(calls).toEqual(["Bangkok"]);
    now += 25 * 60 * 60 * 1000;
    await searchPhotos("Bangkok", now + 5000, deps(f));
    expect(calls).toEqual(["Bangkok", "Bangkok"]);
  });

  it("without stock photos, never repeats the bundled photo the cover already shows", async () => {
    for (const d of [deps(fakeFetch({}), null), deps(fakeFetch({}, { status: 429 }))]) {
      const out = await attachTripPhotos(trip(), "Thailand", { deps: d });
      // The cover renders the bundled Thailand photo, so the days don't repeat it.
      expect(out.coverImageUrl ?? null).toBeNull();
      expect(out.days.map((x) => x.imageUrl ?? null)).toEqual([null, null, "https://agency.test/own.jpg", null]);
    }
  });

  it("Shimla and Manali: no stock photos means one Himachal photo, not seven copies", async () => {
    const out = await attachTripPhotos(himachal(), "Shimla and Manali", { deps: deps(fakeFetch({}, { status: 503 })) });
    const shown = [out.coverImageUrl ?? "/destinations/himachal.jpg", ...out.days.map((x) => x.imageUrl)].filter(Boolean);
    expect(shown).toEqual(["/destinations/himachal.jpg"]);
  });

  it("Shimla and Manali: each city is searched, every slot gets its own photo", async () => {
    const f = fakeFetch({ Shimla: [21, 22, 23], Manali: [31, 32, 33], "Shimla India": [24, 25], "Manali India": [34, 35] });
    const out = await attachTripPhotos(himachal(), "Shimla and Manali", { deps: deps(f) });
    const urls = [out.coverImageUrl, ...out.days.map((x) => x.imageUrl)];
    expect(urls.every((u) => u?.startsWith("https://cdn.test/photos/pixabay/"))).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
    // The cover searched the first place instead of "Shimla and Manali" as one phrase.
    expect(calls).toContain("Shimla");
    // Days 4–6 are in Manali (day 4 only by its title) and get Manali photos.
    expect(out.days.slice(3).map((x) => x.imageUrl)).toEqual(
      ["https://cdn.test/photos/pixabay/34.jpg", "https://cdn.test/photos/pixabay/35.jpg", "https://cdn.test/photos/pixabay/31.jpg"]
    );
  });

  it("two bundled photos for a two-region trip are each used once", async () => {
    const days = [
      { title: "Day 1", city: "Kochi" },
      { title: "Day 2", city: "Munnar" },
      { title: "Day 3", city: "Goa" },
      { title: "Day 4", city: "Goa" },
    ];
    const out = await attachTripPhotos({ summary: "", days }, "Kerala and Goa", { deps: deps(fakeFetch({}), null) });
    expect(out.days.map((x) => x.imageUrl ?? null)).toEqual([null, null, "/destinations/goa.jpg", null]);
  });

  it("refuses files that aren't JPEG or PNG", async () => {
    const f = fakeFetch({ Thailand: [1], "Bangkok Thailand": [2] }, { image: Buffer.from("<html>nope</html>") });
    const out = await attachTripPhotos({ summary: "", days: [{ title: "1", city: "Bangkok" }] }, "Thailand", { deps: deps(f) });
    expect(out.coverImageUrl ?? null).toBeNull();
    expect(out.days[0].imageUrl ?? null).toBeNull();
    expect([...store.keys()].some((k) => k.endsWith(".jpg"))).toBe(false);
  });

  it("falls back to the 960 px copy when the full-size download is refused", async () => {
    const seen: string[] = [];
    const f = (async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.hostname === "pixabay.com" && url.pathname === "/api/") {
        return Response.json({
          hits: [{ id: 9, largeImageURL: "https://pixabay.com/get/abc_1280.jpg", webformatURL: "https://pixabay.com/get/abc_640.jpg", imageWidth: 4000, imageHeight: 2600 }],
        });
      }
      seen.push(url.pathname);
      expect(new Headers(init?.headers).get("user-agent")).toMatch(/^tripOS\//);
      return url.pathname.endsWith("_1280.jpg") ? new Response("blocked", { status: 403 }) : new Response(new Uint8Array(JPEG));
    }) as typeof fetch;
    const out = await attachTripPhotos({ summary: "", days: [] }, "Goa", { deps: deps(f) });
    expect(out.coverImageUrl).toBe("https://cdn.test/photos/pixabay/9.jpg");
    expect(seen).toEqual(["/get/abc_1280.jpg", "/get/abc_960.jpg"]);
  });

  it("checks the live service without storing anything or returning URLs", async () => {
    expect(await checkStockPhotos("Shimla", deps(fakeFetch({}), null))).toMatchObject({ keySet: false, search: { status: null } });
    const ok = await checkStockPhotos("Shimla", deps(fakeFetch({ Shimla: [5] })));
    expect(ok).toMatchObject({ keySet: true, search: { status: 200, hits: 1 }, downloads: [{ size: "large", status: 200, image: true }] });
    expect(JSON.stringify(ok)).not.toMatch(/https?:|test-key/);
    expect(store.size).toBe(0);
    const refused = await checkStockPhotos("Shimla", deps(fakeFetch({}, { status: 400 })));
    expect(refused.search).toEqual({ status: 400, hits: 0 });
  });

  it("swaps in a photo not already on the trip", async () => {
    const f = fakeFetch({ "Agra India": [10, 11], Agra: [12] });
    const url = await anotherPhoto(
      { kind: "day", destination: "Agra", city: "Agra", activities: [] },
      ["https://cdn.test/photos/pixabay/10.jpg"],
      deps(f)
    );
    expect(url).toBe("https://cdn.test/photos/pixabay/11.jpg");
  });
});
