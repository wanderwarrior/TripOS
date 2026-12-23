import type { Metadata } from "next";
import { toAbsoluteUrl } from "@/lib/asset-url";

// Metadata for pages an agency sends to its own client (proposal and voucher
// links). WhatsApp, Gmail and iMessage build the link preview from these tags,
// so they must carry the agency's name and the trip — never tripOS's marketing
// title, description or image, which the root layout would otherwise supply.
export function clientLinkMetadata(input: {
  title: string;
  description: string;
  siteName: string;
  image?: string | null;
}): Metadata {
  const image = toAbsoluteUrl(input.image ?? null);
  const images = image ? [{ url: image, alt: input.title }] : [];
  return {
    // Absolute: skip the "· tripOS" title template.
    title: { absolute: input.title },
    description: input.description,
    robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
    openGraph: {
      type: "website",
      siteName: input.siteName,
      title: input.title,
      description: input.description,
      locale: "en_IN",
      images,
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title: input.title,
      description: input.description,
      images,
    },
  };
}

/** "6-day Kerala trip proposal for 2 travellers" — the preview's description. */
export function proposalLinkDescription(input: {
  destination: string;
  days: number;
  travelers: number;
  agencyName: string;
}): string {
  const days = input.days > 0 ? `${input.days}-day ` : "";
  const who = input.travelers > 0 ? ` for ${input.travelers} ${input.travelers === 1 ? "traveller" : "travellers"}` : "";
  return `Your ${days}${input.destination} trip proposal${who} from ${input.agencyName}. Open it to see the day-by-day plan and price.`;
}
