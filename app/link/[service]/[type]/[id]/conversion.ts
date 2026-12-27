import { cache } from "react";
import { unstable_cache } from "next/cache";
import {
  convertMusicLink,
  convertStoredItem,
  LinkConversionError,
  type LinkConversionResult,
} from "@/lib/link-converter";
import { getStoredUniversalLink, recordUniversalLink } from "@/lib/universal-links";
import type { MusicService, MusicLinkType } from "@/lib/url-parser";

const VALID_SERVICES = ["spotify", "apple", "deezer", "tidal", "youtube"] as const;
const VALID_TYPES = ["track", "album", "artist"] as const;

export interface PageParams {
  service: string;
  type: string;
  id: string;
}

export function validateParams(params: PageParams) {
  const service = params.service as (typeof VALID_SERVICES)[number];
  const type = params.type as (typeof VALID_TYPES)[number];
  if (!VALID_SERVICES.includes(service)) return null;
  if (!VALID_TYPES.includes(type)) return null;
  if (!/^[\w.-]{1,64}$/.test(params.id)) return null;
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

const getCachedStoredConversion = unstable_cache(
  async (service: MusicService, type: MusicLinkType, id: string) => {
    const stored = await getStoredUniversalLink(service, type, id);
    return stored ? convertStoredItem({ service, type, id }, stored) : null;
  },
  ["universal-link-stored-v1"],
  { revalidate: CACHE_SECONDS }
);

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

    let result: LinkConversionResult | null;
    try {
      result = await getCachedConversion(...key);
    } catch (error) {
      const stored = await getCachedStoredConversion(...key);
      if (stored) return stored;
      throw error;
    }
    if (!result) {
      const stored = await getCachedStoredConversion(...key);
      return stored && withoutSource(stored);
    }
    // Bookkeeping for the sitemap; never blocks or fails the render
    recordUniversalLink(...key, result).catch(() => {});
    return result;
  }
);
