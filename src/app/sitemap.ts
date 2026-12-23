import type { MetadataRoute } from "next";
import { HELP_ARTICLES } from "@/lib/help-content";
import { listBlogPosts } from "@/lib/blog-content";
import { SEO_LANDING_SLUGS } from "@/lib/seo-landings";
import { USE_CASES } from "@/lib/use-cases";

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  process.env.APP_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");

// lastModified only where we know it (blog posts). Stamping every URL with
// "now" on each crawl teaches Google to ignore our lastmod values.
export default function sitemap(): MetadataRoute.Sitemap {

  const staticPaths: { path: string; priority: number; freq: MetadataRoute.Sitemap[number]["changeFrequency"] }[] = [
    { path: "/", priority: 1, freq: "weekly" },
    { path: "/pricing", priority: 0.9, freq: "weekly" },
    { path: "/compare", priority: 0.8, freq: "weekly" },
    { path: "/security", priority: 0.7, freq: "monthly" },
    { path: "/about", priority: 0.6, freq: "monthly" },
    { path: "/contact", priority: 0.7, freq: "monthly" },
    { path: "/changelog", priority: 0.6, freq: "weekly" },
    { path: "/blog", priority: 0.8, freq: "weekly" },
    { path: "/help", priority: 0.6, freq: "weekly" },
    { path: "/legal/terms", priority: 0.3, freq: "yearly" },
    { path: "/legal/privacy", priority: 0.3, freq: "yearly" },
    { path: "/legal/refund", priority: 0.3, freq: "yearly" },
    { path: "/login", priority: 0.4, freq: "yearly" },
    { path: "/signup", priority: 0.8, freq: "monthly" },
    { path: "/tools", priority: 0.7, freq: "monthly" },
    { path: "/academy", priority: 0.6, freq: "monthly" },
    { path: "/roadmap", priority: 0.5, freq: "monthly" },
    { path: "/status", priority: 0.3, freq: "daily" },
    { path: "/tools/package-cost-calculator", priority: 0.7, freq: "monthly" },
    { path: "/tools/markup-margin-calculator", priority: 0.6, freq: "monthly" },
    { path: "/tools/quotation-template", priority: 0.6, freq: "monthly" },
  ];

  const staticEntries: MetadataRoute.Sitemap = staticPaths.map((p) => ({
    url: `${APP_URL}${p.path}`,
    changeFrequency: p.freq,
    priority: p.priority,
  }));

  const helpEntries: MetadataRoute.Sitemap = HELP_ARTICLES.map((a) => ({
    url: `${APP_URL}/help/${a.slug}`,
    changeFrequency: "monthly",
    priority: 0.4,
  }));

  const blogEntries: MetadataRoute.Sitemap = listBlogPosts().map((p) => ({
    url: `${APP_URL}/blog/${p.slug}`,
    lastModified: new Date(`${p.updated ?? p.date}T00:00:00Z`),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  // Keyword-targeted SEO landing pages — high priority, they're conversion-led.
  const landingEntries: MetadataRoute.Sitemap = SEO_LANDING_SLUGS.map((slug) => ({
    url: `${APP_URL}/${slug}`,
    changeFrequency: "weekly",
    priority: 0.9,
  }));

  const useCaseEntries: MetadataRoute.Sitemap = USE_CASES.map((u) => ({
    url: `${APP_URL}/for/${u.slug}`,
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  return [...staticEntries, ...landingEntries, ...useCaseEntries, ...blogEntries, ...helpEntries];
}
