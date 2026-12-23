import Link from "next/link";
import { CookieSettingsLink } from "@/components/cookie-settings-link";
import { Instagram, Linkedin } from "lucide-react";
import { MarketingNav } from "@/components/marketing/marketing-nav";
import { WhatsappFab } from "@/components/marketing/whatsapp-fab";
import { Logo } from "@/components/brand";
import { SOCIAL_LINKS } from "@/lib/structured-data";

// Public, logged-out chrome for the marketing surface (landing, pricing,
// legal). Distinct from PageShell (the authenticated app frame with the
// sidebar). Reuses the app's design tokens so the brand reads consistently
// from first touch through to the product.
// No session lookup here: that made every marketing page dynamic (rendered
// per request in a US region, ~0.4-0.6 s before the first byte from India).
// Pages that already know the session (home, pricing) pass `isAuthed`; the
// rest are static and show the signed-out header, whose "Sign in" and "Start
// free trial" send a signed-in user straight to the dashboard.
export function MarketingShell({
  children,
  isAuthed = false,
}: {
  children: React.ReactNode;
  isAuthed?: boolean;
}) {

  return (
    // No splash gate here: visitors (and search engines) see the page at once.
    // The hero carries its own brand animation. The splash now plays only once
    // per device, on a first visit to the app dashboard.
    <>
      <div className="min-h-screen bg-canvas text-ink flex flex-col">
        <MarketingNav isAuthed={isAuthed} />

        <main className="flex-1">{children}</main>

        <WhatsappFab />

        <footer className="border-t border-line bg-paper">
        <div className="mx-auto max-w-6xl px-5 md:px-10 py-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo size={28} wordClassName="text-xl" className="text-ink" />
            <p className="mt-3 text-sm text-muted max-w-xs">
              The all-in-one platform for modern travel agencies — itineraries,
              proposals, payments and operations.
            </p>
            <div className="mt-4 flex items-center gap-3">
              <a
                href={SOCIAL_LINKS.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="tripOS on Instagram"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-line-2 hover:text-ink"
              >
                <Instagram className="h-4 w-4" />
              </a>
              <a
                href={SOCIAL_LINKS.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="tripOS on LinkedIn"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-line-2 hover:text-ink"
              >
                <Linkedin className="h-4 w-4" />
              </a>
            </div>
          </div>

          <FooterCol
            title="Product"
            links={[
              { label: "Features", href: "/#features" },
              { label: "Pricing", href: "/pricing" },
              { label: "Changelog", href: "/changelog" },
              { label: "Roadmap", href: "/roadmap" },
              { label: "System status", href: "/status" },
              { label: "Security", href: "/security" },
              { label: "Start free trial", href: "/signup" },
            ]}
          />
          <FooterCol
            title="Solutions"
            links={[
              { label: "Travel agency software", href: "/travel-agency-software-india" },
              { label: "Travel agency CRM", href: "/travel-agency-crm" },
              { label: "Travel proposal software", href: "/travel-proposal-software" },
              { label: "GST invoicing", href: "/gst-invoicing-for-travel-agents" },
              { label: "For honeymoon specialists", href: "/for/honeymoon-specialists" },
              { label: "For DMC package resellers", href: "/for/dmc-package-resellers" },
              { label: "For group tour operators", href: "/for/group-tour-operators" },
              { label: "Compare tripOS", href: "/compare" },
            ]}
          />
          <FooterCol
            title="Company"
            links={[
              { label: "About", href: "/about" },
              { label: "Guides", href: "/blog" },
              { label: "Contact", href: "/contact" },
              { label: "Help centre", href: "/help" },
              { label: "Academy", href: "/academy" },
              { label: "Free tools", href: "/tools" },
              { label: "Sign in", href: "/login" },
            ]}
          />
          <FooterCol
            title="Legal"
            links={[
              { label: "Terms of Service", href: "/legal/terms" },
              { label: "Privacy Policy", href: "/legal/privacy" },
              { label: "Refund Policy", href: "/legal/refund" },
              { label: "Security", href: "/security" },
            ]}
          />
        </div>
        <div className="border-t border-line/60">
          <div className="mx-auto max-w-6xl px-5 md:px-10 h-14 flex items-center justify-between text-xs text-muted">
            <span>
              © {new Date().getFullYear()} tripOS ·{" "}
              <CookieSettingsLink className="underline-offset-4 hover:text-ink hover:underline" />
            </span>
            <span className="uppercase tracking-[0.2em] hidden sm:inline">
              Crafted for premium travel
            </span>
          </div>
        </div>
      </footer>
      </div>
    </>
  );
}

function FooterCol({
  title,
  links,
}: {
  title: string;
  links: { label: string; href: string }[];
}) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-[0.22em] text-gold-deep mb-3">
        {title}
      </p>
      <ul className="space-y-2">
        {links.map((l) => (
          <li key={l.label}>
            <Link
              href={l.href}
              className="text-sm text-muted hover:text-ink transition-colors"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
