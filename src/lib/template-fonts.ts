// Display faces for the design templates. Loaded only on routes that render a
// template (preview, client link, gallery, marketing showcase). Not preloaded:
// on the homepage the showcase is below the fold, and four high-priority font
// files (~150 KB) delayed the hero on phones. Elsewhere the browser still
// fetches them as soon as the CSS asks for them.
import { Caveat, Cormorant_Garamond, Space_Grotesk } from "next/font/google";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
  preload: false,
});

const grotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-grotesk",
  display: "swap",
  preload: false,
});

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-caveat",
  display: "swap",
  preload: false,
});

/** Class names that define the template font CSS variables. */
export const templateFontVars = `${cormorant.variable} ${grotesk.variable} ${caveat.variable}`;
