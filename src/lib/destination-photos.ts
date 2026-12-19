// A small library of free-licence destination photos (Pexels licence:
// https://www.pexels.com/license/ — free for commercial use, no attribution
// required) used to make trip cards, the dashboard and the trip page feel
// alive. Files live in public/destinations/<slug>.jpg (1600×1000) with a
// <slug>-sm.jpg thumbnail (640×400); the
// source photo IDs are listed in public/destinations/manifest.json.
//
// Matching is by keyword on the trip's destination text, so "Kerala
// backwaters", "Munnar & Alleppey" and "KERALA" all find the Kerala photo.

/** Slug → keywords (lowercase). First match wins, so specific places first. */
const KEYWORDS: [slug: string, words: string[]][] = [
  ["bali", ["bali", "ubud", "seminyak", "nusa penida", "kuta", "uluwatu"]],
  ["maldives", ["maldives", "maldive"]],
  ["dubai", ["dubai", "abu dhabi", "uae", "emirates"]],
  ["thailand", ["thailand", "phuket", "krabi", "bangkok", "pattaya", "phi phi", "koh samui", "chiang mai"]],
  ["singapore", ["singapore", "sentosa"]],
  ["vietnam", ["vietnam", "hanoi", "ha long", "halong", "ho chi minh", "saigon", "da nang", "hoi an"]],
  ["kerala", ["kerala", "munnar", "alleppey", "alappuzha", "kochi", "cochin", "kumarakom", "thekkady", "wayanad", "varkala"]],
  ["goa", ["goa"]],
  ["rajasthan", ["rajasthan", "jaipur", "udaipur", "jodhpur", "jaisalmer", "pushkar", "ranthambore"]],
  ["kashmir", ["kashmir", "srinagar", "gulmarg", "pahalgam", "sonmarg"]],
  ["ladakh", ["ladakh", "leh", "nubra", "pangong"]],
  ["himachal", ["himachal", "manali", "shimla", "dharamshala", "kasol", "spiti", "dalhousie", "kullu"]],
  ["andaman", ["andaman", "havelock", "port blair", "neil island", "swaraj dweep"]],
  ["sri-lanka", ["sri lanka", "srilanka", "colombo", "kandy", "ella", "sigiriya", "bentota"]],
  ["switzerland", ["switzerland", "swiss", "zurich", "interlaken", "lucerne", "zermatt", "geneva"]],
  ["paris", ["paris", "france"]],
  ["london", ["london", "england", "united kingdom"]],
  ["japan", ["japan", "tokyo", "kyoto", "osaka"]],
  ["bhutan", ["bhutan", "paro", "thimphu", "punakha"]],
  ["nepal", ["nepal", "kathmandu", "pokhara"]],
  ["malaysia", ["malaysia", "kuala lumpur", "langkawi", "penang"]],
  ["mauritius", ["mauritius"]],
  ["turkey", ["turkey", "türkiye", "turkiye", "istanbul", "cappadocia"]],
  ["egypt", ["egypt", "cairo", "giza", "luxor"]],
  ["australia", ["australia", "sydney", "melbourne"]],
  ["uttarakhand", ["uttarakhand", "rishikesh", "nainital", "mussoorie", "auli", "kedarnath", "badrinath", "char dham"]],
  ["sikkim", ["sikkim", "gangtok", "darjeeling", "pelling"]],
  ["europe", ["europe", "european"]],
];

/** Slugs that have a photo on disk (kept in sync with public/destinations). */
export const DESTINATION_PHOTO_SLUGS = new Set<string>([
  "bali",
  "maldives",
  "dubai",
  "thailand",
  "singapore",
  "vietnam",
  "kerala",
  "goa",
  "rajasthan",
  "kashmir",
  "ladakh",
  "himachal",
  "andaman",
  "sri-lanka",
  "switzerland",
  "paris",
  "london",
  "japan",
  "bhutan",
  "nepal",
  "malaysia",
  "mauritius",
  "turkey",
  "egypt",
  "australia",
  "uttarakhand",
  "sikkim",
  "europe",
]);

function matches(text: string, word: string): boolean {
  // Whole-word match so "leh" doesn't fire inside "Lehmann" or "goa" in "Goalpara".
  const i = text.indexOf(word);
  if (i < 0) return false;
  const before = i === 0 ? " " : text[i - 1];
  const after = text[i + word.length] ?? " ";
  return !/[a-z]/.test(before) && !/[a-z]/.test(after);
}

/** Which library photo fits this destination, if any. */
export function destinationPhotoSlug(destination: string | null | undefined): string | null {
  const text = (destination ?? "").toLowerCase();
  if (!text.trim()) return null;
  for (const [slug, words] of KEYWORDS) {
    if (DESTINATION_PHOTO_SLUGS.has(slug) && words.some((w) => matches(text, w))) return slug;
  }
  return null;
}

/**
 * Public URL of the library photo for this destination, or null. "sm" is a
 * 640×400 thumbnail for cards and lists; "lg" the full 1600×1000 photo.
 */
export function destinationPhoto(
  destination: string | null | undefined,
  size: "sm" | "lg" = "lg",
): string | null {
  const slug = destinationPhotoSlug(destination);
  if (!slug) return null;
  return size === "sm" ? `/destinations/${slug}-sm.jpg` : `/destinations/${slug}.jpg`;
}

/**
 * A warm two-tone gradient that's stable per destination, for when there's
 * no photo. Same input → same colours, so a trip keeps its look.
 */
export function destinationGradient(destination: string | null | undefined): string {
  const palettes = [
    ["#1f3b4d", "#c8a96a"],
    ["#22333b", "#739c8c"],
    ["#2b2d42", "#c2856a"],
    ["#1d3557", "#7b8fb2"],
    ["#283618", "#bc9a5a"],
    ["#3d2c3e", "#9180a6"],
  ];
  let h = 0;
  for (const ch of (destination ?? "").toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [a, b] = palettes[h % palettes.length];
  return `linear-gradient(135deg, ${a} 0%, ${a} 35%, ${b} 140%)`;
}
