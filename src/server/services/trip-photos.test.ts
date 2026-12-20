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
}));

const { attachTripPhotos, anotherPhoto, searchPhotos } = await import("./trip-photos");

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

const deps = (f: typeof fetch, apiKey: string | undefined = "test-key") => ({ fetch: f, apiKey, now: () => now });

const trip = () => ({
  summary: "",
  days: [
    { title: "Day 1", city: "Bangkok", activities: ["Chao Phraya dinner cruise"] },
    { title: "Day 2", city: "Bangkok", activities: ["Grand Palace & Wat Phra Kaew"] },
    { title: "Day 3", city: "Pattaya", activities: [], imageUrl: "https://agency.test/own.jpg" },
    { title: "Day 4", city: "Pattaya", activities: [] },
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

  it("falls back to bundled photos without a key or when Pixabay fails", async () => {
    for (const d of [deps(fakeFetch({}), undefined), deps(fakeFetch({}, { status: 429 }))]) {
      const out = await attachTripPhotos(trip(), "Thailand", { deps: d });
      expect(out.coverImageUrl ?? null).toBeNull();
      expect(out.days[0].imageUrl).toBe("/destinations/thailand.jpg");
      expect(out.days[2].imageUrl).toBe("https://agency.test/own.jpg");
    }
  });

  it("refuses files that aren't JPEG or PNG", async () => {
    const f = fakeFetch({ Thailand: [1], "Bangkok Thailand": [2] }, { image: Buffer.from("<html>nope</html>") });
    const out = await attachTripPhotos({ summary: "", days: [{ title: "1", city: "Bangkok" }] }, "Thailand", { deps: deps(f) });
    expect(out.coverImageUrl ?? null).toBeNull();
    expect(out.days[0].imageUrl).toBe("/destinations/thailand.jpg");
    expect([...store.keys()].some((k) => k.endsWith(".jpg"))).toBe(false);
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
