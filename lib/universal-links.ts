import { and, desc, eq, isNotNull, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { db, universalLinks } from "@/lib/db";
import type { LinkConversionResult } from "@/lib/link-converter";
import type { MusicLinkType, MusicService } from "@/lib/url-parser";

/**
 * Record a rendered universal link page so the sitemap can enumerate it.
 * Fire-and-forget: page rendering must never fail because of bookkeeping.
 */
export async function recordUniversalLink(
  service: MusicService,
  type: MusicLinkType,
  itemId: string,
  result: LinkConversionResult
): Promise<void> {
  try {
    await db
      .insert(universalLinks)
      .values({
        service,
        type,
        itemId,
        title: result.source.title.slice(0, 500),
        artist: result.source.artist?.slice(0, 500) ?? null,
        artworkUrl: result.source.artworkUrl ?? null,
      })
      .onConflictDoUpdate({
        target: [universalLinks.service, universalLinks.type, universalLinks.itemId],
        set: {
          title: result.source.title.slice(0, 500),
          artist: result.source.artist?.slice(0, 500) ?? null,
          artworkUrl: result.source.artworkUrl ?? null,
          updatedAt: sql`now()`,
          removedAt: null,
        },
      });
  } catch (error) {
    console.error("Failed to record universal link:", error);
  }
}

function isLink(service: MusicService, type: MusicLinkType, itemId: string) {
  return and(
    eq(universalLinks.service, service),
    eq(universalLinks.type, type),
    eq(universalLinks.itemId, itemId)
  );
}

/**
 * Keep pages that are 404s out of the sitemap, and put them back if they return.
 * `missingSince` is when the request that found it missing started, or null if the
 * page is up. A page that was saved after that has returned, so it stays.
 */
export async function setUniversalLinkRemoved(
  service: MusicService,
  type: MusicLinkType,
  itemId: string,
  missingSince: Date | null
): Promise<void> {
  try {
    await db
      .update(universalLinks)
      .set({ removedAt: missingSince ? sql`now()` : null })
      .where(
        and(
          isLink(service, type, itemId),
          missingSince
            ? and(isNull(universalLinks.removedAt), lte(universalLinks.updatedAt, missingSince))
            : isNotNull(universalLinks.removedAt)
        )
      );
  } catch (error) {
    console.error("Failed to update universal link:", error);
  }
}

/** What we saved the last time this link worked. Throws if the database is down. */
export async function getStoredUniversalLink(
  service: MusicService,
  type: MusicLinkType,
  itemId: string
) {
  const [row] = await db
    .select({
      title: universalLinks.title,
      artist: universalLinks.artist,
      artworkUrl: universalLinks.artworkUrl,
    })
    .from(universalLinks)
    .where(isLink(service, type, itemId))
    .limit(1);
  return row ?? null;
}

export interface RelatedLink {
  path: string;
  title: string;
  artist: string | null;
}

const RELATED_COUNT = 6;

/**
 * Other song pages to link to: the artist's songs, then the ones saved just
 * before this one. Without these, only the sitemap leads to a song page.
 */
export async function getRelatedLinks(
  service: MusicService,
  type: MusicLinkType,
  itemId: string,
  { title, artist }: { title: string; artist: string }
): Promise<RelatedLink[]> {
  const pages = (where: ReturnType<typeof and>) =>
    db
      .select({
        service: universalLinks.service,
        itemId: universalLinks.itemId,
        title: universalLinks.title,
        artist: universalLinks.artist,
      })
      .from(universalLinks)
      .where(
        and(
          eq(universalLinks.type, "track"),
          isNull(universalLinks.removedAt),
          or(ne(universalLinks.service, service), ne(universalLinks.itemId, itemId)),
          where
        )
      )
      .orderBy(desc(universalLinks.createdAt))
      // Some are the same song on another service.
      .limit(RELATED_COUNT * 3);

  const [self] = await db
    .select({ createdAt: universalLinks.createdAt })
    .from(universalLinks)
    .where(isLink(service, type, itemId))
    .limit(1);
  const [byArtist, earlier] = await Promise.all([
    artist ? pages(eq(universalLinks.artist, artist)) : [],
    pages(self && lt(universalLinks.createdAt, self.createdAt)),
  ]);

  const key = (name: string, by: string | null) => `${name}|${by ?? ""}`.toLowerCase();
  const seen = new Set([key(title, artist)]);
  const related: RelatedLink[] = [];
  for (const row of [...byArtist, ...earlier]) {
    if (related.length === RELATED_COUNT) break;
    if (seen.has(key(row.title, row.artist))) continue;
    seen.add(key(row.title, row.artist));
    related.push({
      path: `/link/${row.service}/track/${row.itemId}`,
      title: row.title,
      artist: row.artist,
    });
  }
  return related;
}

/**
 * Newest-first universal links for the sitemap (Google's per-sitemap cap is 50k).
 * Throws when the database is down: crawlers retry a failed sitemap, but take an
 * empty one as the truth.
 */
export async function getRecentUniversalLinks(limit = 45_000) {
  return db
    .select({
      service: universalLinks.service,
      type: universalLinks.type,
      itemId: universalLinks.itemId,
    })
    .from(universalLinks)
    .where(isNull(universalLinks.removedAt))
    .orderBy(desc(universalLinks.updatedAt))
    .limit(limit);
}
