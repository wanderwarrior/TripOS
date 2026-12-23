import type { Metadata, Viewport } from "next";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { Inter, JetBrains_Mono, Playfair_Display } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { AnalyticsProvider } from "@/components/analytics-provider";
import { CookieConsent } from "@/components/cookie-consent";
import { MarketingTags } from "@/components/marketing-tags";
import { JsonLd } from "@/components/seo/json-ld";
import { NotOnClientPages } from "@/components/seo/not-on-client-pages";
import {
  organizationSchema,
  websiteSchema,
  softwareApplicationSchema,
} from "@/lib/structured-data";
import { HOME_DESCRIPTION, HOME_TITLE } from "@/lib/seo-meta";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

// NEW — figures, IDs, codes, deltas. A key part of the "pro tool" character;
// used (with tabular-nums) for every currency value, count, %, code, timestamp.
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  // Figures only, never the largest text: don't let it compete with the
  // page's own fonts and CSS for bandwidth on first load.
  preload: false,
});

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.APP_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");

const TITLE = HOME_TITLE;
const DESCRIPTION = HOME_DESCRIPTION;

// Search-engine site verification — paste the codes into env (no redeploy of
// code needed). Google Search Console feeds Google/Gemini; Bing Webmaster feeds
// Bing, which is the index behind ChatGPT search and Copilot.
const GOOGLE_SITE_VERIFICATION = process.env.GOOGLE_SITE_VERIFICATION;
const BING_SITE_VERIFICATION = process.env.BING_SITE_VERIFICATION;
const verification =
  GOOGLE_SITE_VERIFICATION || BING_SITE_VERIFICATION
    ? {
        ...(GOOGLE_SITE_VERIFICATION
          ? { google: GOOGLE_SITE_VERIFICATION }
          : {}),
        ...(BING_SITE_VERIFICATION
          ? { other: { "msvalidate.01": BING_SITE_VERIFICATION } }
          : {}),
      }
    : undefined;

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: TITLE,
    template: "%s · tripOS",
  },
  description: DESCRIPTION,
  // No canonical here: every page that didn't set its own inherited "/", so
  // Google read /legal/*, /login and /signup as copies of the homepage. Pages
  // set theirs (lib/seo-meta.ts); the homepage sets "/" in app/page.tsx.
  verification,
  applicationName: "tripOS",
  keywords: [
    "travel agency software",
    "travel CRM",
    "AI itinerary builder",
    "travel proposal software",
    "GST invoice travel agency",
    "WhatsApp travel agency",
    "tour operator software India",
  ],
  authors: [{ name: "tripOS" }],
  // Only site-wide fields: a page without its own card falls back to its own
  // <title> and description instead of showing the homepage's.
  openGraph: {
    type: "website",
    siteName: "tripOS",
    locale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
};

export const viewport: Viewport = {
  themeColor: "#0c1620",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${playfair.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Set the workspace theme before first paint (no flash). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans">
        <NotOnClientPages>
          <JsonLd
            data={[
              organizationSchema(),
              websiteSchema(),
              softwareApplicationSchema(),
            ]}
          />
        </NotOnClientPages>
        {children}
        <Toaster />
        <CookieConsent />
        <AnalyticsProvider />
        <MarketingTags />
      </body>
    </html>
  );
}
