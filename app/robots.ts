import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Not /share/ or /dashboard: those pages say noindex, and a crawler
        // that can't open them never sees it and may list the bare URL.
        disallow: ["/api/"],
      },
    ],
    sitemap: "https://music.lab86.io/sitemap.xml",
  };
}
