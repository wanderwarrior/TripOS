// Display faces for the design templates. Loaded only on routes that render a
// template (preview, client link, gallery, marketing showcase).
import { Caveat, Cormorant_Garamond, Space_Grotesk } from "next/font/google";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-cormorant",
  display: "swap",
});

const grotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-grotesk",
  display: "swap",
});

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-caveat",
  display: "swap",
});

/** Class names that define the template font CSS variables. */
export const templateFontVars = `${cormorant.variable} ${grotesk.variable} ${caveat.variable}`;
