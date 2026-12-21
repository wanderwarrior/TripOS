import type { City, Region, RegionKind } from "./types";

// Destinations Indian agents sell most, as agents name them. Cities are
// defined once under their own state or country; multi-country packages
// ("Europe", "Singapore & Malaysia") only reference city ids.
//
// Row: [id, name, aliases?] — aliases are comma-separated alternative
// spellings and old names, matched by the autocomplete.
type CityRow = [id: string, name: string, aliases?: string];

const REGIONS: Region[] = [];
const CITIES = new Map<string, City>();

function region(
  id: string,
  name: string,
  kind: RegionKind,
  rows: (CityRow | string)[],
  opts: { aliases?: string; country?: string } = {}
) {
  const country =
    opts.country ?? (kind === "india" ? "India" : kind === "multi" ? "Multi-country" : name);
  const cities: string[] = [];
  for (const row of rows) {
    if (typeof row === "string") {
      cities.push(row);
      continue;
    }
    const [cityId, cityName, aliases] = row;
    if (CITIES.has(cityId)) throw new Error(`Duplicate city id ${cityId}`);
    CITIES.set(cityId, {
      id: cityId,
      name: cityName,
      region: id,
      label: kind === "india" ? (cityName === name ? "India" : `${name}, India`) : country,
      aliases: split(aliases),
    });
    cities.push(cityId);
  }
  REGIONS.push({ id, name, kind, country, aliases: split(opts.aliases), cities });
}

function split(list?: string): string[] | undefined {
  const out = list
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return out && out.length > 0 ? out : undefined;
}

// --- India ------------------------------------------------------------------

region("delhi", "Delhi", "india", [["delhi", "Delhi", "New Delhi, NCR"]]);
region("uttar-pradesh", "Uttar Pradesh", "india", [
  ["agra", "Agra"],
  ["varanasi", "Varanasi", "Banaras, Benares, Kashi"],
  ["ayodhya", "Ayodhya"],
  ["mathura-vrindavan", "Mathura & Vrindavan", "Mathura, Vrindavan, Vrindaban, Govardhan"],
  ["prayagraj", "Prayagraj", "Allahabad"],
]);
region("rajasthan", "Rajasthan", "india", [
  ["jaipur", "Jaipur", "Pink City"],
  ["udaipur", "Udaipur", "City of Lakes"],
  ["jodhpur", "Jodhpur", "Blue City"],
  ["jaisalmer", "Jaisalmer", "Golden City, Sam Sand Dunes"],
  ["pushkar", "Pushkar", "Ajmer"],
  ["ranthambore", "Ranthambore", "Sawai Madhopur, Ranthambhore"],
  ["mount-abu", "Mount Abu"],
  ["bikaner", "Bikaner"],
]);
region("punjab", "Punjab", "india", [["amritsar", "Amritsar"]]);
region("himachal", "Himachal Pradesh", "india", [
  ["shimla", "Shimla", "Simla, Kufri"],
  ["manali", "Manali", "Kullu, Kullu Manali, Solang"],
  ["dharamshala", "Dharamshala", "McLeod Ganj, Mcleodganj, Dharamsala"],
  ["dalhousie", "Dalhousie", "Khajjiar"],
  ["kasol", "Kasol", "Manikaran, Parvati Valley"],
  ["spiti", "Spiti Valley", "Kaza, Spiti"],
], { aliases: "Himachal, HP" });
region("kashmir", "Jammu & Kashmir", "india", [
  ["srinagar", "Srinagar"],
  ["gulmarg", "Gulmarg"],
  ["pahalgam", "Pahalgam"],
  ["sonamarg", "Sonamarg", "Sonmarg, Sonemarg"],
  ["katra", "Katra", "Vaishno Devi"],
], { aliases: "Kashmir, J&K" });
region("ladakh", "Ladakh", "india", [
  ["leh", "Leh"],
  ["nubra", "Nubra Valley", "Nubra, Hunder, Diskit"],
  ["pangong", "Pangong Lake", "Pangong Tso, Pangong"],
], { aliases: "Leh Ladakh" });
region("uttarakhand", "Uttarakhand", "india", [
  ["rishikesh", "Rishikesh"],
  ["haridwar", "Haridwar", "Hardwar"],
  ["mussoorie", "Mussoorie", "Dehradun"],
  ["nainital", "Nainital", "Bhimtal"],
  ["jim-corbett", "Jim Corbett", "Corbett, Ramnagar"],
  ["auli", "Auli", "Joshimath"],
], { aliases: "Uttaranchal, Char Dham" });
region("goa", "Goa", "india", [
  ["goa", "Goa", "North Goa, South Goa, Panaji, Panjim, Calangute, Baga, Candolim, Anjuna, Palolem"],
]);
region("maharashtra", "Maharashtra", "india", [
  ["mumbai", "Mumbai", "Bombay"],
  ["lonavala", "Lonavala", "Khandala"],
  ["mahabaleshwar", "Mahabaleshwar", "Panchgani"],
  ["aurangabad", "Chhatrapati Sambhajinagar", "Aurangabad, Ajanta, Ellora"],
]);
region("gujarat", "Gujarat", "india", [
  ["ahmedabad", "Ahmedabad", "Amdavad, Gandhinagar"],
  ["kutch", "Kutch", "Rann of Kutch, Bhuj, Dhordo, Kachchh"],
  ["kevadia", "Ekta Nagar (Statue of Unity)", "Kevadia, Statue of Unity"],
  ["dwarka", "Dwarka"],
  ["somnath", "Somnath", "Veraval"],
  ["sasan-gir", "Sasan Gir", "Gir, Gir National Park"],
]);
region("madhya-pradesh", "Madhya Pradesh", "india", [
  ["khajuraho", "Khajuraho"],
  ["ujjain", "Ujjain", "Mahakal, Omkareshwar"],
  ["bandhavgarh", "Bandhavgarh"],
  ["kanha", "Kanha"],
], { aliases: "MP" });
region("kerala", "Kerala", "india", [
  ["kochi", "Kochi", "Cochin, Fort Kochi, Ernakulam"],
  ["munnar", "Munnar"],
  ["thekkady", "Thekkady", "Periyar, Kumily"],
  ["alleppey", "Alleppey", "Alappuzha, Backwaters"],
  ["kumarakom", "Kumarakom"],
  ["kovalam", "Kovalam", "Trivandrum, Thiruvananthapuram, Poovar"],
  ["varkala", "Varkala"],
  ["wayanad", "Wayanad"],
], { aliases: "God's Own Country" });
region("karnataka", "Karnataka", "india", [
  ["bengaluru", "Bengaluru", "Bangalore"],
  ["mysuru", "Mysuru", "Mysore"],
  ["coorg", "Coorg", "Kodagu, Madikeri"],
  ["hampi", "Hampi"],
  ["chikmagalur", "Chikkamagaluru", "Chikmagalur"],
]);
region("tamil-nadu", "Tamil Nadu", "india", [
  ["chennai", "Chennai", "Madras"],
  ["mahabalipuram", "Mahabalipuram", "Mamallapuram"],
  ["ooty", "Ooty", "Udhagamandalam, Coonoor"],
  ["kodaikanal", "Kodaikanal", "Kodai"],
  ["madurai", "Madurai"],
  ["rameswaram", "Rameswaram", "Dhanushkodi"],
  ["kanyakumari", "Kanyakumari", "Cape Comorin"],
], { aliases: "TN" });
region("puducherry", "Puducherry", "india", [
  ["pondicherry", "Pondicherry", "Puducherry, Pondy, Auroville"],
]);
region("andaman", "Andaman Islands", "india", [
  ["port-blair", "Port Blair", "Sri Vijaya Puram"],
  ["havelock", "Havelock Island", "Swaraj Dweep, Havelock"],
  ["neil", "Neil Island", "Shaheed Dweep, Neil"],
], { aliases: "Andaman & Nicobar, Andamans" });
region("odisha", "Odisha", "india", [
  ["puri", "Puri", "Konark, Chilika"],
  ["bhubaneswar", "Bhubaneswar"],
], { aliases: "Orissa" });
region("west-bengal", "West Bengal", "india", [
  ["kolkata", "Kolkata", "Calcutta"],
  ["darjeeling", "Darjeeling"],
]);
region("sikkim", "Sikkim", "india", [
  ["gangtok", "Gangtok"],
  ["pelling", "Pelling"],
  ["lachung", "Lachung", "Yumthang, Lachen"],
]);
region("meghalaya", "Meghalaya", "india", [
  ["shillong", "Shillong", "Dawki, Mawlynnong"],
  ["cherrapunji", "Cherrapunji", "Sohra, Cherrapunjee"],
]);
region("assam", "Assam", "india", [
  ["guwahati", "Guwahati"],
  ["kaziranga", "Kaziranga"],
]);

region("golden-triangle", "Golden Triangle", "multi", ["delhi", "agra", "jaipur"], {
  aliases: "Delhi Agra Jaipur",
  country: "India",
});
region("north-east", "North East India", "multi", [
  "gangtok", "pelling", "lachung", "darjeeling", "shillong", "cherrapunji", "guwahati", "kaziranga",
], { aliases: "Northeast, NE India, Seven Sisters", country: "India" });

// --- Southeast Asia -----------------------------------------------------------

region("thailand", "Thailand", "country", [
  ["bangkok", "Bangkok", "BKK"],
  ["pattaya", "Pattaya"],
  ["phuket", "Phuket", "Patong"],
  ["krabi", "Krabi", "Ao Nang, Railay"],
  ["koh-samui", "Koh Samui", "Ko Samui, Samui"],
  ["chiang-mai", "Chiang Mai", "Chiangmai, Chiang Rai"],
]);
region("singapore", "Singapore", "country", [["singapore", "Singapore", "Sentosa"]]);
region("malaysia", "Malaysia", "country", [
  ["kuala-lumpur", "Kuala Lumpur", "KL"],
  ["genting", "Genting Highlands", "Genting"],
  ["langkawi", "Langkawi"],
  ["penang", "Penang", "George Town"],
]);
region("vietnam", "Vietnam", "country", [
  ["hanoi", "Hanoi", "Ha Noi, Ninh Binh"],
  ["ha-long", "Ha Long Bay", "Halong Bay, Halong, Ha Long"],
  ["da-nang", "Da Nang", "Danang"],
  ["hoi-an", "Hoi An", "Hoian"],
  ["ho-chi-minh", "Ho Chi Minh City", "Saigon, HCMC"],
  ["phu-quoc", "Phu Quoc", "Phuquoc"],
], { aliases: "Viet Nam" });
region("bali", "Bali", "country", [
  ["ubud", "Ubud"],
  ["seminyak", "Seminyak", "Kuta, Legian, Canggu"],
  ["nusa-dua", "Nusa Dua", "Jimbaran, Uluwatu, Tanjung Benoa"],
  ["nusa-penida", "Nusa Penida"],
], { aliases: "Indonesia", country: "Indonesia" });
region("cambodia", "Cambodia", "country", [["siem-reap", "Siem Reap", "Angkor Wat"]]);
region("singapore-malaysia", "Singapore & Malaysia", "multi", [
  "singapore", "kuala-lumpur", "genting", "langkawi", "penang",
]);

// --- Middle East, Caucasus & Central Asia ----------------------------------------

region("uae", "United Arab Emirates", "country", [
  ["dubai", "Dubai"],
  ["abu-dhabi", "Abu Dhabi", "Yas Island"],
], { aliases: "UAE, Emirates, Dubai" });
region("oman", "Oman", "country", [["muscat", "Muscat"]]);
region("turkey", "Turkey", "country", [
  ["istanbul", "Istanbul"],
  ["cappadocia", "Cappadocia", "Goreme, Göreme"],
  ["pamukkale", "Pamukkale"],
  ["kusadasi", "Kusadasi", "Selcuk, Ephesus, Kuşadası"],
  ["antalya", "Antalya"],
], { aliases: "Türkiye, Turkiye" });
region("azerbaijan", "Azerbaijan", "country", [
  ["baku", "Baku"],
  ["gabala", "Gabala", "Qabala"],
]);
region("georgia", "Georgia", "country", [
  ["tbilisi", "Tbilisi"],
  ["kazbegi", "Kazbegi", "Stepantsminda, Gudauri"],
]);
region("kazakhstan", "Kazakhstan", "country", [["almaty", "Almaty", "Alma-Ata"]]);
region("uzbekistan", "Uzbekistan", "country", [
  ["tashkent", "Tashkent"],
  ["samarkand", "Samarkand", "Samarqand"],
]);

// --- South Asia & islands -------------------------------------------------------

region("maldives", "Maldives", "country", [["maldives", "Maldives", "Male, Malé"]]);
region("sri-lanka", "Sri Lanka", "country", [
  ["colombo", "Colombo"],
  ["kandy", "Kandy", "Pinnawala"],
  ["sigiriya", "Sigiriya", "Dambulla, Habarana"],
  ["nuwara-eliya", "Nuwara Eliya"],
  ["ella", "Ella"],
  ["bentota", "Bentota", "Beruwala"],
  ["galle", "Galle", "Unawatuna"],
]);
region("nepal", "Nepal", "country", [
  ["kathmandu", "Kathmandu", "Bhaktapur, Patan"],
  ["pokhara", "Pokhara"],
  ["chitwan", "Chitwan", "Sauraha"],
]);
region("bhutan", "Bhutan", "country", [
  ["thimphu", "Thimphu"],
  ["paro", "Paro"],
  ["punakha", "Punakha"],
]);
region("mauritius", "Mauritius", "country", [["mauritius", "Mauritius", "Port Louis, Grand Baie, Flic en Flac"]]);
region("seychelles", "Seychelles", "country", [["seychelles", "Seychelles", "Mahé, Mahe, Praslin, La Digue"]]);

// --- Europe ------------------------------------------------------------------------

region("france", "France", "country", [
  ["paris", "Paris"],
  ["nice", "Nice", "French Riviera, Côte d'Azur, Cannes"],
]);
region("switzerland", "Switzerland", "country", [
  ["zurich", "Zurich", "Zürich"],
  ["lucerne", "Lucerne", "Luzern, Engelberg"],
  ["interlaken", "Interlaken", "Grindelwald, Lauterbrunnen, Jungfrau"],
  ["zermatt", "Zermatt", "Matterhorn"],
  ["geneva", "Geneva", "Genève"],
  ["montreux", "Montreux", "Lausanne"],
], { aliases: "Swiss" });
region("italy", "Italy", "country", [
  ["rome", "Rome", "Roma, Vatican"],
  ["florence", "Florence", "Firenze, Pisa, Tuscany"],
  ["venice", "Venice", "Venezia"],
  ["milan", "Milan", "Milano, Lake Como"],
]);
region("uk", "United Kingdom", "country", [
  ["london", "London"],
  ["edinburgh", "Edinburgh", "Scotland"],
], { aliases: "UK, England, Britain, Great Britain" });
region("netherlands", "Netherlands", "country", [["amsterdam", "Amsterdam"]], { aliases: "Holland" });
region("belgium", "Belgium", "country", [["brussels", "Brussels", "Bruges, Brugge"]]);
region("germany", "Germany", "country", [
  ["munich", "Munich", "München"],
  ["berlin", "Berlin"],
  ["black-forest", "Black Forest", "Titisee, Freiburg, Schwarzwald"],
]);
region("austria", "Austria", "country", [
  ["vienna", "Vienna", "Wien"],
  ["salzburg", "Salzburg", "Hallstatt"],
  ["innsbruck", "Innsbruck", "Wattens"],
]);
region("czechia", "Czech Republic", "country", [["prague", "Prague", "Praha"]], { aliases: "Czechia" });
region("hungary", "Hungary", "country", [["budapest", "Budapest"]]);
region("spain", "Spain", "country", [
  ["barcelona", "Barcelona"],
  ["madrid", "Madrid", "Toledo"],
]);
region("greece", "Greece", "country", [
  ["athens", "Athens"],
  ["santorini", "Santorini", "Oia, Fira"],
  ["mykonos", "Mykonos"],
]);
region("norway", "Norway", "country", [["oslo", "Oslo"], ["bergen", "Bergen", "Flam, Flåm"]]);
region("europe", "Europe", "multi", [
  "paris", "nice", "zurich", "lucerne", "interlaken", "zermatt", "geneva", "montreux",
  "rome", "florence", "venice", "milan", "london", "edinburgh", "amsterdam", "brussels",
  "munich", "berlin", "black-forest", "vienna", "salzburg", "innsbruck", "prague", "budapest",
  "barcelona", "madrid", "athens", "santorini", "mykonos", "oslo", "bergen",
], { aliases: "Eurotrip, Schengen, Western Europe, Eastern Europe" });

// --- East Asia & Oceania ------------------------------------------------------------

region("japan", "Japan", "country", [
  ["tokyo", "Tokyo", "Hakone, Mount Fuji"],
  ["kyoto", "Kyoto", "Nara"],
  ["osaka", "Osaka"],
]);
region("hong-kong", "Hong Kong", "country", [["hong-kong", "Hong Kong", "HK, Macau, Macao"]]);
region("south-korea", "South Korea", "country", [
  ["seoul", "Seoul", "Nami Island"],
  ["jeju", "Jeju", "Jeju Island"],
], { aliases: "Korea" });
region("australia", "Australia", "country", [
  ["sydney", "Sydney", "Blue Mountains"],
  ["melbourne", "Melbourne", "Phillip Island"],
  ["gold-coast", "Gold Coast", "Brisbane, Surfers Paradise"],
  ["cairns", "Cairns", "Great Barrier Reef"],
]);
region("new-zealand", "New Zealand", "country", [
  ["auckland", "Auckland"],
  ["rotorua", "Rotorua", "Hobbiton, Matamata, Waitomo"],
  ["queenstown", "Queenstown", "Milford Sound"],
], { aliases: "NZ" });

// --- Africa ---------------------------------------------------------------------------

region("south-africa", "South Africa", "country", [
  ["cape-town", "Cape Town"],
  ["johannesburg", "Johannesburg", "Sun City, Pilanesberg"],
]);
region("kenya", "Kenya", "country", [
  ["nairobi", "Nairobi"],
  ["masai-mara", "Masai Mara", "Maasai Mara, Mara"],
]);
region("egypt", "Egypt", "country", [
  ["cairo", "Cairo", "Giza"],
  ["luxor", "Luxor", "Aswan, Nile cruise"],
]);

export const regions: readonly Region[] = REGIONS;
export const cities: ReadonlyMap<string, City> = CITIES;
