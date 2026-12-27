import type { Metadata } from "next";

/** Shared search metadata. Every public page builds its title and cards from here. */

export const SITE_URL = "https://music.lab86.io";
export const SITE_NAME = "Lab86 Music";

/** The offer, in the same words in metadata, page text, and llms.txt. */
export const OFFER = "Completely free. No account needed. No ads.";

export const HOME_TITLE = "Free Music Converter: No Account, No Ads";
export const HOME_DESCRIPTION = `${OFFER} Convert music links and playlists between Spotify, Apple Music, Deezer, TIDAL, and YouTube Music.`;

export const OG_SIZE = { width: 1200, height: 630 };

const SITE_CARD = {
  url: "/opengraph-image",
  ...OG_SIZE,
  alt: `${SITE_NAME}. ${OFFER}`,
};

/**
 * Next.js replaces the parent `openGraph` and `twitter` objects as a whole, so a
 * page that sets only a title loses the site name and the image. This sets all of them.
 */
export function pageMetadata({
  title,
  description,
  path,
  isTitleAbsolute = false,
  hasOwnCard = false,
  cardType = "website",
}: {
  title: string;
  description: string;
  path: string;
  /** Leave out the " | Lab86 Music" suffix when the title is already long. */
  isTitleAbsolute?: boolean;
  /** The route has its own opengraph-image file. */
  hasOwnCard?: boolean;
  cardType?: "website" | "music.song" | "music.album";
}): Metadata {
  const images = hasOwnCard ? {} : { images: [SITE_CARD] };
  return {
    title: isTitleAbsolute ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { type: cardType, siteName: SITE_NAME, title, description, url: path, ...images },
    twitter: { card: "summary_large_image", title, description, ...images },
  };
}

export interface FaqItem {
  question: string;
  answer: string;
}

export function faqSchema(items: FaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

export function breadcrumbSchema(label: string, path: string) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: label, item: `${SITE_URL}${path}` },
    ],
  };
}

export const SITE_SCHEMA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: SITE_NAME,
      alternateName: "Lab86 Convert",
      url: `${SITE_URL}/`,
      publisher: { "@id": `${SITE_URL}/#publisher` },
    },
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#publisher`,
      name: "Lab86",
      url: "https://lab86.io/",
      logo: `${SITE_URL}/icon-512.png`,
      founder: { "@type": "Person", name: "Jakob Langtry", url: "https://jakoblangtry.com" },
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#app`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: HOME_DESCRIPTION,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any",
      browserRequirements: "Requires JavaScript",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: [
        "Completely free",
        "No account needed",
        "No ads",
        "Converts song, album, and artist links between six music services",
        "Converts playlists between Spotify, Apple Music, Deezer, TIDAL, and YouTube Music",
        "Finds the same recording by ISRC",
        "Makes one link that works for every service",
      ],
      publisher: { "@id": `${SITE_URL}/#publisher` },
    },
  ],
};
