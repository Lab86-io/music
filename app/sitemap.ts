import type { MetadataRoute } from "next";
import { getRecentUniversalLinks } from "@/lib/universal-links";
import { CONVERSION_PAIRS } from "@/lib/seo-pairs";
import { SEO_PAGES } from "@/lib/seo-pages";
import { LEGAL_ROUTES } from "@/lib/legal";

const BASE = "https://music.lab86.io";

// Never at build time: the database isn't reachable there, and a saved copy
// without the song pages would stay up for an hour after each deploy.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/convert`, changeFrequency: "weekly", priority: 0.9 },
    ...LEGAL_ROUTES.map((route) => ({
      url: `${BASE}${route}`,
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];

  const pairRoutes: MetadataRoute.Sitemap = [
    ...CONVERSION_PAIRS.map((pair) => ({ url: `${BASE}/${pair.slug}` })),
    ...SEO_PAGES.map((page) => ({ url: `${BASE}/${page.slug}` })),
  ].map((entry) => ({
    ...entry,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));

  const links = await getRecentUniversalLinks();
  // No lastModified: updatedAt changes on each visit, and search engines ignore dates that are not correct.
  const linkRoutes: MetadataRoute.Sitemap = links.map((link) => ({
    url: `${BASE}/link/${link.service}/${link.type}/${link.itemId}`,
    changeFrequency: "yearly",
    priority: 0.6,
  }));

  return [...staticRoutes, ...pairRoutes, ...linkRoutes];
}
