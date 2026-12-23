// Is a trip's destination outside India? Used for TCS on overseas tour
// packages. Deliberately conservative: only places we recognise count, so an
// Indian destination is never shown a TCS line by mistake. Client-safe.

const OVERSEAS = [
  // Gulf and the Middle East
  "dubai", "abu dhabi", "sharjah", "uae", "united arab emirates", "oman", "muscat", "qatar", "doha", "bahrain",
  "saudi", "riyadh", "jeddah", "kuwait", "jordan", "petra", "israel", "jerusalem", "egypt", "cairo",
  // South-east and East Asia
  "thailand", "bangkok", "phuket", "krabi", "pattaya", "koh samui", "chiang mai", "bali", "indonesia", "lombok",
  "jakarta", "singapore", "malaysia", "kuala lumpur", "langkawi", "penang", "genting", "vietnam", "hanoi",
  "ho chi minh", "saigon", "da nang", "halong", "ha long", "hoi an", "phu quoc", "cambodia", "siem reap",
  "angkor", "phnom penh", "laos", "myanmar", "philippines", "manila", "boracay", "cebu", "palawan", "japan",
  "tokyo", "kyoto", "osaka", "korea", "seoul", "busan", "jeju", "china", "beijing", "shanghai", "hong kong",
  "macau", "taiwan", "taipei",
  // Neighbours and the Indian Ocean
  "nepal", "kathmandu", "pokhara", "bhutan", "thimphu", "sri lanka", "colombo", "kandy", "bentota",
  "maldives", "mauritius", "seychelles", "kailash", "mansarovar", "tibet", "lhasa",
  // Central Asia and the Caucasus
  "azerbaijan", "baku", "georgia", "tbilisi", "armenia", "yerevan", "kazakhstan", "almaty", "uzbekistan",
  "tashkent", "samarkand", "kyrgyzstan", "russia", "moscow", "st petersburg", "saint petersburg", "turkey",
  "turkiye", "istanbul", "cappadocia", "antalya",
  // Europe
  "europe", "schengen", "switzerland", "zurich", "lucerne", "interlaken", "geneva", "france", "paris",
  "italy", "rome", "venice", "florence", "milan", "amalfi", "spain", "barcelona", "madrid", "portugal",
  "lisbon", "greece", "athens", "santorini", "mykonos", "uk", "united kingdom", "england", "london",
  "scotland", "edinburgh", "ireland", "dublin", "germany", "berlin", "munich", "netherlands", "holland",
  "amsterdam", "belgium", "brussels", "austria", "vienna", "salzburg", "innsbruck", "czech", "prague",
  "hungary", "budapest", "poland", "croatia", "dubrovnik", "scandinavia", "norway", "sweden", "stockholm",
  "denmark", "copenhagen", "finland", "helsinki", "lapland", "iceland", "reykjavik",
  // Africa
  "kenya", "nairobi", "masai mara", "maasai mara", "tanzania", "zanzibar", "serengeti", "south africa",
  "cape town", "johannesburg", "morocco", "marrakech", "madagascar",
  // The Americas and Oceania
  "usa", "united states", "america", "new york", "las vegas", "los angeles", "san francisco", "orlando",
  "canada", "toronto", "vancouver", "banff", "mexico", "cancun", "brazil", "peru", "argentina", "chile",
  "australia", "sydney", "melbourne", "gold coast", "brisbane", "perth", "cairns", "new zealand",
  "queenstown", "auckland", "fiji",
] as const;

const PATTERN = new RegExp(
  `(?:^|[^a-z])(?:${[...OVERSEAS].sort((a, b) => b.length - a.length).map((w) => w.replace(/ /g, "\\s+")).join("|")})(?:$|[^a-z])`,
  "i",
);

// Indian places named after overseas ones: Adi Kailash (Uttarakhand), "Mini
// Switzerland" (Khajjiar), "Little Tibet" (Ladakh / Spiti), "Scotland of the
// East" (Coorg, Shillong). Removed before matching so they never get TCS.
const INDIAN_NICKNAMES = /\badi\s+kailash\b|\bmini\s+switzerland\b|\bswitzerland\s+of\s+india\b|\blittle\s+tibet\b|\bscotland\s+of\s+(?:the\s+)?east\b/g;

/** True when the destination names a place outside India we recognise. */
export function isOverseasDestination(destination: string | null | undefined): boolean {
  const text = (destination ?? "").toLowerCase().replace(/[^a-z\s]/g, " ").replace(INDIAN_NICKNAMES, " ");
  return !!text.trim() && PATTERN.test(text);
}
