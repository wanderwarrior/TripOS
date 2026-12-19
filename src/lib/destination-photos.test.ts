import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  DESTINATION_PHOTO_SLUGS,
  destinationGradient,
  destinationPhoto,
  destinationPhotoSlug,
} from "./destination-photos";

describe("destination photos", () => {
  it("matches destinations the way agents type them", () => {
    expect(destinationPhotoSlug("Bali")).toBe("bali");
    expect(destinationPhotoSlug("Kerala backwaters")).toBe("kerala");
    expect(destinationPhotoSlug("Munnar & Alleppey")).toBe("kerala");
    expect(destinationPhotoSlug("JAIPUR - UDAIPUR")).toBe("rajasthan");
    expect(destinationPhotoSlug("Leh Ladakh")).toBe("ladakh");
    expect(destinationPhotoSlug("Srinagar, Gulmarg")).toBe("kashmir");
    expect(destinationPhotoSlug("Phuket and Krabi")).toBe("thailand");
    expect(destinationPhotoSlug("Swiss Alps")).toBe("switzerland");
  });

  it("matches whole words only", () => {
    expect(destinationPhotoSlug("Goalpara")).toBeNull();
    expect(destinationPhotoSlug("Lehmann Hall")).toBeNull();
    expect(destinationPhotoSlug("")).toBeNull();
    expect(destinationPhotoSlug(null)).toBeNull();
    expect(destinationPhotoSlug("Atlantis")).toBeNull();
  });

  it("returns the full photo or the thumbnail", () => {
    expect(destinationPhoto("Maldives")).toBe("/destinations/maldives.jpg");
    expect(destinationPhoto("Maldives", "sm")).toBe("/destinations/maldives-sm.jpg");
    expect(destinationPhoto("Nowhere")).toBeNull();
  });

  it("ships a photo and thumbnail for every slug, listed in the manifest", () => {
    const dir = join(process.cwd(), "public/destinations");
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as {
      photos: { slug: string; pexelsId: string }[];
    };
    const listed = new Set(manifest.photos.map((p) => p.slug));
    for (const slug of DESTINATION_PHOTO_SLUGS) {
      expect(existsSync(join(dir, `${slug}.jpg`)), slug).toBe(true);
      expect(existsSync(join(dir, `${slug}-sm.jpg`)), `${slug}-sm`).toBe(true);
      expect(listed.has(slug), `${slug} in manifest`).toBe(true);
    }
  });

  it("gives each destination a stable fallback gradient", () => {
    expect(destinationGradient("Atlantis")).toBe(destinationGradient("atlantis"));
    expect(destinationGradient("Atlantis")).toMatch(/^linear-gradient/);
  });
});
