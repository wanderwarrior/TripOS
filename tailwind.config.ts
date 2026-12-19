import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1.5rem",
      screens: { "2xl": "1280px" },
    },
    extend: {
      // Colours resolve to the theme channels in globals.css (light/dark),
      // so every utility follows the active theme. Keep names stable.
      colors: {
        // Legacy navy/sand scales (older screens). Background navy is the
        // brand dark surface; *text* navy is primary ink (see textColor).
        navy: {
          DEFAULT: "rgb(var(--c-inkwash) / <alpha-value>)",
          50: "rgb(var(--c-navy-50) / <alpha-value>)",
          100: "rgb(var(--c-navy-100) / <alpha-value>)",
          200: "rgb(var(--c-navy-200) / <alpha-value>)",
          300: "rgb(var(--c-navy-300) / <alpha-value>)",
          400: "rgb(var(--c-navy-400) / <alpha-value>)",
          500: "rgb(var(--c-inkwash) / <alpha-value>)",
          600: "rgb(var(--c-inkwash-2) / <alpha-value>)",
          700: "rgb(var(--c-sidebar) / <alpha-value>)",
          800: "rgb(var(--c-sidebar) / <alpha-value>)",
          900: "rgb(var(--c-sidebar) / <alpha-value>)",
        },
        sand: {
          DEFAULT: "rgb(var(--c-gold) / <alpha-value>)",
          50: "rgb(var(--c-sand-50) / <alpha-value>)",
          100: "rgb(var(--c-sand-100) / <alpha-value>)",
          200: "rgb(var(--c-sand-200) / <alpha-value>)",
          300: "rgb(var(--c-sand-300) / <alpha-value>)",
          400: "rgb(var(--c-gold) / <alpha-value>)",
          500: "rgb(var(--c-sand-500) / <alpha-value>)",
          600: "rgb(var(--c-sand-600) / <alpha-value>)",
          700: "rgb(var(--c-sand-700) / <alpha-value>)",
          800: "rgb(var(--c-sand-800) / <alpha-value>)",
          900: "rgb(var(--c-sand-900) / <alpha-value>)",
        },
        // --- Atelier Pro tokens (channels live in globals.css) ---
        canvas: "rgb(var(--c-canvas) / <alpha-value>)",
        paper: { DEFAULT: "rgb(var(--c-paper) / <alpha-value>)", 2: "rgb(var(--c-paper-2) / <alpha-value>)" },
        inkwash: { DEFAULT: "rgb(var(--c-inkwash) / <alpha-value>)", 2: "rgb(var(--c-inkwash-2) / <alpha-value>)" },
        sidebar: "rgb(var(--c-sidebar) / <alpha-value>)",
        gold: {
          DEFAULT: "rgb(var(--c-gold) / <alpha-value>)",
          deep: "rgb(var(--c-gold-deep) / <alpha-value>)",
          soft: "rgb(var(--c-gold-soft) / <alpha-value>)",
        },
        // muted data-viz palette — use in series order (same in both themes)
        dv: {
          gold: "#C8A96A",
          sage: "#739C8C",
          slate: "#7B8FB2",
          clay: "#C2856A",
          plum: "#9180A6",
        },
        ok: { DEFAULT: "rgb(var(--c-ok) / <alpha-value>)", soft: "rgb(var(--c-ok-soft) / <alpha-value>)", ink: "rgb(var(--c-ok-ink) / <alpha-value>)" },
        warn: { DEFAULT: "rgb(var(--c-warn) / <alpha-value>)", soft: "rgb(var(--c-warn-soft) / <alpha-value>)", ink: "rgb(var(--c-warn-ink) / <alpha-value>)" },
        bad: { DEFAULT: "rgb(var(--c-bad) / <alpha-value>)", soft: "rgb(var(--c-bad-soft) / <alpha-value>)", ink: "rgb(var(--c-bad-ink) / <alpha-value>)" },
        info: { DEFAULT: "rgb(var(--c-info) / <alpha-value>)", soft: "rgb(var(--c-info-soft) / <alpha-value>)", ink: "rgb(var(--c-info-ink) / <alpha-value>)" },
        ivory: "rgb(var(--c-ivory) / <alpha-value>)",
        track: "rgb(var(--c-track) / <alpha-value>)",
        ink: {
          DEFAULT: "rgb(var(--c-ink) / <alpha-value>)",
          2: "rgb(var(--c-ink-2) / <alpha-value>)",
        },
        line: { DEFAULT: "rgb(var(--c-line) / <alpha-value>)", 2: "rgb(var(--c-line-2) / <alpha-value>)" },
        faint: "rgb(var(--c-faint) / <alpha-value>)",
        // Text on dark surfaces; supports opacity (text-on-dark/60).
        "on-dark": "rgb(var(--c-on-dark) / <alpha-value>)",
        // Labels / secondary text — clears WCAG AA on paper and canvas.
        muted: {
          DEFAULT: "rgb(var(--c-muted) / <alpha-value>)",
          foreground: "rgb(var(--c-muted) / <alpha-value>)",
        },
      },
      textColor: {
        // text-navy reads as primary ink in both themes.
        navy: {
          DEFAULT: "rgb(var(--c-ink) / <alpha-value>)",
          500: "rgb(var(--c-ink) / <alpha-value>)",
          600: "rgb(var(--c-ink-2) / <alpha-value>)",
          700: "rgb(var(--c-ink) / <alpha-value>)",
          800: "rgb(var(--c-ink) / <alpha-value>)",
          900: "rgb(var(--c-ink) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-playfair)", "Georgia", "serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        // Tighter than the old 2xl/3xl for a precision "pro tool" feel.
        sm: "8px",
        DEFAULT: "10px",
        lg: "14px",
        xl: "18px",
        "2xl": "1rem",
        "3xl": "1.5rem",
      },
      // Elevation scale — very soft, layered (mirrors --sh-* in globals.css).
      boxShadow: {
        soft: "var(--sh-1)",
        lift: "var(--sh-2)",
        pop: "var(--sh-pop)",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0", transform: "translateY(6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        screen: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "none" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.5s ease-out both",
        screen: "screen 0.42s cubic-bezier(0.2,0.7,0.3,1) both",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
