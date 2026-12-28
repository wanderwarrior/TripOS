"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/brand";
import { cn } from "@/lib/utils";

// Shared button geometry so the demo + trial actions read as a matched pair.
const BTN_BASE =
  "rounded-full px-4 py-2 text-sm font-medium transition-colors duration-200";
// Primary is the same gold in both states — clean, brand-forward, consistent.
const btnPrimary = `${BTN_BASE} bg-[#e3c98f] text-[#1a1205] hover:bg-[#ecd6a4]`;

const NAV_LINKS = [
  { label: "How it works", href: "/#how-it-works" },
  { label: "Supplier quotes", href: "/supplier-quote-to-proposal" },
  { label: "Features", href: "/#features" },
  { label: "Pricing", href: "/pricing" },
  { label: "Guides", href: "/blog" },
  { label: "Help", href: "/help" },
];

// Scroll- and hover-aware marketing header. Over the landing hero it floats
// transparent with light text; it turns solid once you scroll past the hero,
// on hover, or on any page that doesn't have the dark hero (pricing, legal…).
export function MarketingNav({ isAuthed }: { isAuthed: boolean }) {
  const pathname = usePathname();
  // Only the landing page renders the dark full-viewport hero.
  const hasHero = pathname === "/";

  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile menu on navigation and on Escape.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  useEffect(() => {
    if (!hasHero) return;
    // Flip to solid once we've scrolled past the hero (the element marked
    // data-nav-hero, else roughly a viewport).
    const onScroll = () => {
      const hero = document.querySelector<HTMLElement>("[data-nav-hero]");
      const end = hero ? hero.offsetTop + hero.offsetHeight : window.innerHeight;
      setScrolledPastHero(window.scrollY > end - 72);
    };
    onScroll(); // sync on mount in case we load already scrolled / via #hash
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [hasHero]);

  // Solid whenever there's no hero, we've scrolled past it, or it's hovered.
  const solid = !hasHero || scrolledPastHero || hovered || menuOpen;

  return (
    <header
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "inset-x-0 top-0 z-30 px-3 pt-3 md:px-6",
        // Over the hero we overlay (fixed, no reserved space) so the hero shows
        // through. Elsewhere we stay sticky so content flows below normally.
        hasHero ? "fixed" : "sticky"
      )}
    >
      <div className="relative isolate mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 rounded-2xl px-3 md:px-5">
        {/* Glass pill: a dark tint over the hero, solid canvas elsewhere. Each
            layer fades on its own so the blur never pops. */}
        <div
          aria-hidden
          className={cn(
            "absolute inset-0 -z-10 rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl transition-opacity duration-300",
            solid ? "opacity-0" : "opacity-100"
          )}
        />
        <div
          aria-hidden
          className={cn(
            "absolute inset-0 -z-10 rounded-2xl border border-line bg-canvas/85 shadow-[0_10px_40px_-20px_rgb(0_0_0/0.35)] backdrop-blur-xl transition-opacity duration-300",
            solid ? "opacity-100" : "opacity-0"
          )}
        />
        {/* Left: logo */}
        <div className="flex justify-start">
          <Link
            href="/"
            className={cn(
              "flex items-center transition-colors duration-200",
              solid ? "text-ink" : "text-white"
            )}
          >
            <Logo size={28} wordClassName="text-xl" />
          </Link>
        </div>

        {/* Center: nav */}
        <nav
          className={cn(
            "hidden items-center justify-center gap-5 text-sm transition-colors duration-200 lg:flex",
            solid ? "text-ink/70" : "text-white/80"
          )}
        >
          {NAV_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "transition-colors",
                solid ? "hover:text-ink" : "hover:text-white"
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        {/* Right: actions — text link + matched secondary/primary buttons */}
        <div className="flex items-center justify-end gap-2">
          {isAuthed ? (
            <Link href="/dashboard" className={btnPrimary}>
              Go to dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className={cn(
                  "whitespace-nowrap px-1 text-sm transition-colors duration-200",
                  solid
                    ? "text-ink/70 hover:text-ink"
                    : "text-white/85 hover:text-white"
                )}
              >
                Sign in
              </Link>
              <Link href="/#practice" className={cn(BTN_BASE,"hidden sm:inline-flex border",solid ? "border-line text-ink" : "border-white/30 text-white")}>Try the demo</Link>
              <Link href="/signup" className={btnPrimary}>
                <span className="sm:hidden">Try free</span><span className="hidden sm:inline">Start free</span>
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-controls="marketing-mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className={cn(
              "-mr-1 inline-flex h-9 w-9 items-center justify-center rounded-[8px] transition-colors duration-200 lg:hidden",
              solid ? "text-ink hover:bg-ink/5" : "text-white hover:bg-white/10"
            )}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="marketing-mobile-menu"
          aria-label="Site"
          className="relative mx-auto mt-2 max-w-6xl rounded-2xl border border-line bg-canvas px-3 pb-4 pt-1 shadow-lift lg:hidden"
        >
          <ul className="mx-auto flex max-w-6xl flex-col">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-[8px] px-2 py-3 text-[15px] text-ink/80 hover:bg-ink/5 hover:text-ink"
                >
                  {l.label}
                </Link>
              </li>
            ))}
            {!isAuthed && (
              <li className="mt-2 grid grid-cols-2 gap-2 border-t border-line pt-3">
                <Link
                  href="/#practice"
                  onClick={() => setMenuOpen(false)}
                  className={cn(BTN_BASE, "border border-line text-center text-ink")}
                >
                  Try the demo
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMenuOpen(false)}
                  className={cn(btnPrimary, "text-center")}
                >
                  Start free
                </Link>
              </li>
            )}
          </ul>
        </nav>
      )}
    </header>
  );
}
