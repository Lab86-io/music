import { cache } from "react";
import { unstable_cache } from "next/cache";
import {
  convertMusicLink,
  convertStoredItem,
  LinkConversionError,
  type LinkConversionResult,
} from "@/lib/link-converter";
import {
  getRelatedLinks,
  getStoredUniversalLink,
  recordUniversalLink,
  setUniversalLinkRemoved,
} from "@/lib/universal-links";
import type { MusicService, MusicLinkType } from "@/lib/url-parser";

// A service answers a malformed ID with an error, which would look like an outage.
const VALID_ID = {
  spotify: /^[A-Za-z0-9]{22}$/,
  apple: /^\d{1,15}$/,
  deezer: /^\d{1,15}$/,
  tidal: /^\d{1,15}$/,
  youtube: /^[\w-]{6,20}$/,
} as const;
const VALID_TYPES = ["track", "album", "artist"] as const;

export interface PageParams {
  service: string;
  type: string;
  id: string;
}

export function validateParams(params: PageParams) {
  if (!Object.hasOwn(VALID_ID, params.service)) return null;
  const service = params.service as keyof typeof VALID_ID;
  const type = params.type as (typeof VALID_TYPES)[number];
  if (!VALID_TYPES.includes(type)) return null;
  if (!VALID_ID[service].test(params.id)) return null;
  // We only read videos there, so any other type would show the same page twice.
  if (service === "youtube" && type !== "track") return null;
  return { service: service as MusicService, type: type as MusicLinkType, id: params.id };
}

/** A day: conversions are deterministic enough. */
const CACHE_SECONDS = 60 * 60 * 24;

/**
 * Null means the service has no such item. Anything else that goes wrong
 * throws, and a throw is never cached: Next keeps serving the last good answer.
 */
const getCachedConversion = unstable_cache(
  async (service: MusicService, type: MusicLinkType, id: string) => {
    try {
      return await convertMusicLink({ service, type, id });
    } catch (error) {
      if (error instanceof LinkConversionError && error.status === 404) return null;
      throw error;
    }
  },
  // v3: bumped to flush outages that were cached as missing items
  ["universal-link-conversion-v3"],
  { revalidate: CACHE_SECONDS }
);

/** No match, but a service that could have one didn't answer. Thrown so it's never cached. */
class InconclusiveError extends Error {
  constructor(readonly result: LinkConversionResult) {
    super(`Can't tell if another service has this: ${result.failed?.join(", ")}`);
  }
}

const getCachedStoredConversion = unstable_cache(
  async (service: MusicService, type: MusicLinkType, id: string) => {
    const stored = await getStoredUniversalLink(service, type, id);
    if (!stored) return null;
    const result = await convertStoredItem({ service, type, id }, stored);
    // Don't call a song gone for a day because the place that has it was busy.
    if (!withoutSource(result) && result.failed?.some((name) => CATALOGS.includes(name))) {
      throw new InconclusiveError(result);
    }
    return result;
  },
  ["universal-link-stored-v2"],
  { revalidate: CACHE_SECONDS }
);

/** Not YouTube: it runs out of its daily quota, and dead pages would be errors until the next day. */
const CATALOGS: MusicService[] = ["spotify", "apple", "deezer", "tidal"];

// A saved item has only a title and an artist to compare, so ask for a match on both.
const MIN_STORED_CONFIDENCE = 70;

export interface PageConversion extends LinkConversionResult {
  /** The service the link came from no longer has the item. */
  sourceGone?: boolean;
}

/** The page for an item its own service removed, if another service has it. */
function withoutSource(result: LinkConversionResult): PageConversion | null {
  const links = result.links.filter(
    (link) => link.kind === "search" || (link.confidence ?? 0) >= MIN_STORED_CONFIDENCE
  );
  const matches = links.filter((link) => link.kind === "direct");
  if (!matches.length) return null;
  // The removed item's cover can go away with it.
  const artworkUrl = matches.map((link) => link.metadata?.artworkUrl).find(Boolean);
  return {
    ...result,
    links,
    source: { ...result.source, artworkUrl },
    sourceGone: true,
  };
}

/**
 * Null means there is nothing to show, and the page is a 404. Throws when we
 * can't tell, so search engines try again later instead of dropping the page.
 */
export const loadConversion = cache(
  async ({ service, type, id }: PageParams): Promise<PageConversion | null> => {
    const valid = validateParams({ service, type, id });
    if (!valid) return null;
    const key = [valid.service, valid.type, valid.id] as const;

    const startedAt = new Date();
    let result: LinkConversionResult | null;
    try {
      result = await getCachedConversion(...key);
    } catch (error) {
      // The song may well still be there, so show what we saved even with no matches.
      const stored = await getCachedStoredConversion(...key).catch((failure) => {
        if (failure instanceof InconclusiveError) return failure.result;
        throw failure;
      });
      if (!stored) throw error;
      if (withoutSource(stored)) setUniversalLinkRemoved(...key, null).catch(() => {});
      return stored;
    }
    if (!result) {
      const stored = await getCachedStoredConversion(...key);
      const page = stored && withoutSource(stored);
      if (stored) setUniversalLinkRemoved(...key, page ? null : startedAt).catch(() => {});
      return page;
    }
    // Bookkeeping for the sitemap; never blocks or fails the render
    recordUniversalLink(...key, result).catch(() => {});
    return result;
  }
);

const getCachedRelatedLinks = unstable_cache(getRelatedLinks, ["universal-link-related-v1"], {
  revalidate: CACHE_SECONDS,
});

/** Extra links at the end of the page, which must never take the page down. */
export async function loadRelatedLinks(
  { service, type, id }: PageParams,
  { title, artist }: { title: string; artist: string }
) {
  const valid = validateParams({ service, type, id });
  if (!valid) return [];
  try {
    return await getCachedRelatedLinks(valid.service, valid.type, valid.id, { title, artist });
  } catch (error) {
    console.error("Failed to load related links:", error);
    return [];
  }
}
