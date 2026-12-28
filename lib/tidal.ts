import { fetchWithRetry } from "./http";
import { normalizeIsrc } from "./isrc";
import { artistMatches, titleSimilarity } from "./similarity";

/**
 * TIDAL API v2 client (openapi.tidal.com) using client credentials.
 * JSON:API format: resources in `data`, related resources in `included`.
 */

const TIDAL_AUTH_URL = "https://auth.tidal.com/v1/oauth2/token";
const TIDAL_API_BASE = "https://openapi.tidal.com/v2";
/** Used when we don't know where the listener is. */
const COUNTRY = "US";

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getTidalToken(): Promise<string | null> {
  const clientId = process.env.TIDAL_CLIENT_ID;
  const clientSecret = process.env.TIDAL_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.token;
  try {
    const response = await fetch(TIDAL_AUTH_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data.access_token) return null;
    cachedToken = {
      token: data.access_token,
      // refresh a minute before expiry
      expiresAt: Date.now() + Math.max(60, (data.expires_in ?? 3600) - 60) * 1000,
    };
    return cachedToken.token;
  } catch {
    return null;
  }
}

export function isTidalConfigured(): boolean {
  return Boolean(process.env.TIDAL_CLIENT_ID && process.env.TIDAL_CLIENT_SECRET);
}

/* eslint-disable @typescript-eslint/no-explicit-any */

interface JsonApiDoc {
  data?: any;
  included?: any[];
  links?: { next?: string };
}

/**
 * GET from the catalog. Null means TIDAL has no such item (or isn't configured);
 * anything else that goes wrong throws, so an outage never looks like "not found".
 */
async function tidalFetch(
  path: string,
  params: Record<string, string> = {}
): Promise<JsonApiDoc | null> {
  const token = await getTidalToken();
  if (!token) {
    if (!isTidalConfigured()) return null;
    throw new Error("TIDAL did not issue a catalog token");
  }
  const query = new URLSearchParams(params).toString();
  const response = await fetchWithRetry(
    `${TIDAL_API_BASE}${path}${query ? `${path.includes("?") ? "&" : "?"}${query}` : ""}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.api+json",
      },
    }
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`TIDAL API error ${response.status} for ${path.split("?")[0]}`);
  }
  return response.json();
}

/** Normalized TIDAL item used by the converter engine. */
export interface TidalItem {
  id: string;
  type: "track" | "album" | "artist";
  title: string;
  artist: string;
  album?: string;
  isrc?: string;
  artworkUrl?: string;
  releaseDate?: string;
  duration?: number; // ms
  /** Tracks only: whether it can be streamed in the country it was looked up for. */
  available?: boolean;
  popularity?: number;
  url: string;
}

function iso8601DurationToMs(value?: string): number | undefined {
  if (!value) return undefined;
  const match = value.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return undefined;
  const [, h, m, s] = match;
  return ((Number(h) || 0) * 3600 + (Number(m) || 0) * 60 + (Number(s) || 0)) * 1000;
}

function tidalUrl(type: string, id: string): string {
  return `https://tidal.com/browse/${type}/${id}`;
}

function pickArtwork(included: any[], resource: any): string | undefined {
  const artworkRef =
    resource?.relationships?.coverArt?.data?.[0]?.id ??
    resource?.relationships?.profileArt?.data?.[0]?.id;
  const art = artworkRef
    ? (included ?? []).find((i) => i.type === "artworks" && i.id === artworkRef)
    : undefined;
  const files: any[] = art?.attributes?.files ?? [];
  // Prefer ~640px, fall back to the largest available
  const sorted = [...files].sort(
    (a, b) => (a.meta?.width ?? 0) - (b.meta?.width ?? 0)
  );
  const mid = sorted.find((f) => (f.meta?.width ?? 0) >= 600) ?? sorted[sorted.length - 1];
  return mid?.href;
}

function relatedNames(
  doc: JsonApiDoc,
  resource: any,
  relationship: string,
  type: string
): string[] {
  const refs: any[] = resource?.relationships?.[relationship]?.data ?? [];
  // In the order TIDAL credits them: the main artist comes first.
  return refs
    .map((ref) => (doc.included ?? []).find((i) => i.type === type && i.id === ref.id))
    .map((i) => i?.attributes?.name ?? i?.attributes?.title)
    .filter(Boolean);
}

/** A track has no cover of its own; it is on the album. */
function trackArtwork(doc: JsonApiDoc, resource: any): string | undefined {
  const albumId = resource?.relationships?.albums?.data?.[0]?.id;
  const album = (doc.included ?? []).find((i) => i.type === "albums" && i.id === albumId);
  return pickArtwork(doc.included ?? [], album);
}

function mapTrack(doc: JsonApiDoc, resource: any): TidalItem {
  const attr = resource.attributes ?? {};
  const artists = relatedNames(doc, resource, "artists", "artists");
  const albums = relatedNames(doc, resource, "albums", "albums");
  const title: string = attr.title ?? "";
  // TIDAL keeps "Live", "Remix" and the like out of the title.
  const version: string | undefined = attr.version ?? undefined;
  return {
    id: resource.id,
    type: "track",
    title:
      version && !title.toLowerCase().includes(version.toLowerCase())
        ? `${title} (${version})`
        : title,
    artist: artists.join(", "),
    album: albums[0],
    isrc: attr.isrc,
    duration: iso8601DurationToMs(attr.duration),
    // TIDAL leaves the field out when the track can't be played there.
    available: (attr.availability ?? []).includes("STREAM"),
    popularity: attr.popularity,
    artworkUrl: trackArtwork(doc, resource),
    url: tidalUrl("track", resource.id),
  };
}

function mapAlbum(doc: JsonApiDoc, resource: any): TidalItem {
  const attr = resource.attributes ?? {};
  const artists = relatedNames(doc, resource, "artists", "artists");
  return {
    id: resource.id,
    type: "album",
    title: attr.title ?? "",
    artist: artists.join(", "),
    releaseDate: attr.releaseDate,
    artworkUrl: pickArtwork(doc.included ?? [], resource),
    url: tidalUrl("album", resource.id),
  };
}

function mapArtist(doc: JsonApiDoc, resource: any): TidalItem {
  const attr = resource.attributes ?? {};
  return {
    id: resource.id,
    type: "artist",
    title: attr.name ?? "",
    artist: attr.name ?? "",
    artworkUrl: pickArtwork(doc.included ?? [], resource),
    url: tidalUrl("artist", resource.id),
  };
}

export async function getTidalTrack(
  id: string,
  countryCode = COUNTRY
): Promise<TidalItem | null> {
  const doc = await tidalFetch(`/tracks/${encodeURIComponent(id)}`, {
    countryCode,
    include: "artists,albums,albums.coverArt",
  });
  return doc?.data ? mapTrack(doc, doc.data) : null;
}

export async function getTidalAlbum(
  id: string,
  countryCode = COUNTRY
): Promise<TidalItem | null> {
  const doc = await tidalFetch(`/albums/${encodeURIComponent(id)}`, {
    countryCode,
    include: "artists,coverArt",
  });
  return doc?.data ? mapAlbum(doc, doc.data) : null;
}

export async function getTidalArtist(
  id: string,
  countryCode = COUNTRY
): Promise<TidalItem | null> {
  const doc = await tidalFetch(`/artists/${encodeURIComponent(id)}`, {
    countryCode,
    include: "profileArt",
  });
  return doc?.data ? mapArtist(doc, doc.data) : null;
}

export async function getTidalTracksByIsrc(
  isrc: string,
  countryCode = COUNTRY
): Promise<TidalItem[]> {
  const valid = normalizeIsrc(isrc);
  if (!valid) return [];
  const doc = await tidalFetch("/tracks", {
    "filter[isrc]": valid,
    countryCode,
    include: "artists,albums,albums.coverArt",
  });
  return ((doc?.data as any[]) ?? []).map((r) => mapTrack(doc!, r));
}

/**
 * Look up many recordings at once, 20 per request. TIDAL answers with a single
 * release per ISRC, which may be a compilation: check it with
 * `isPreferredTidalRelease` and use `getTidalTracksByIsrc` to see the others.
 * Only a shortcut: a batch that fails is left out of the result.
 */
export async function getTidalTracksByIsrcs(
  isrcs: string[],
  countryCode = COUNTRY
): Promise<Map<string, TidalItem>> {
  const found = new Map<string, TidalItem>();
  const unique = [...new Set(isrcs.flatMap((isrc) => normalizeIsrc(isrc) ?? []))];
  for (let i = 0; i < unique.length; i += 20) {
    let doc: JsonApiDoc | null;
    try {
      doc = await tidalFetch("/tracks", {
        "filter[isrc]": unique.slice(i, i + 20).join(","),
        countryCode,
        include: "artists,albums,albums.coverArt",
      });
    } catch (error) {
      // Keep the other batches: looking up every song alone takes too long.
      console.error("TIDAL bulk lookup failed:", error);
      continue;
    }
    for (const resource of (doc?.data as any[]) ?? []) {
      const item = mapTrack(doc!, resource);
      const isrc = normalizeIsrc(item.isrc);
      if (isrc) found.set(isrc, item);
    }
  }
  return found;
}

const MIN_ALBUM_SIMILARITY = 0.6;

function isSameAlbum(sourceAlbum: string | undefined, item: TidalItem): boolean {
  return !sourceAlbum || titleSimilarity(sourceAlbum, item.album ?? "") >= MIN_ALBUM_SIMILARITY;
}

/** Playable where the listener is, and from the album the source track is on. */
export function isPreferredTidalRelease(
  source: { artist: string; album?: string },
  item: TidalItem
): boolean {
  return (
    item.available === true &&
    artistMatches(source.artist, item.artist) &&
    isSameAlbum(source.album, item)
  );
}

/**
 * The same recording is often on dozens of compilations, many of them not
 * available everywhere. Prefer one that plays in the listener's country, then
 * the source track's own album, then the most popular release.
 */
export function pickTidalRelease(
  source: { artist: string; album?: string },
  items: TidalItem[]
): TidalItem | null {
  const rank = (item: TidalItem) =>
    (item.available ? 4 : 0) +
    (source.album && isSameAlbum(source.album, item) ? 2 : 0) +
    (item.popularity ?? 0);
  return (
    items
      .filter((item) => artistMatches(source.artist, item.artist))
      .sort((a, b) => rank(b) - rank(a))[0] ?? null
  );
}

const SEARCH_INCLUDE = {
  track: "tracks,tracks.artists,tracks.albums,tracks.albums.coverArt",
  album: "albums,albums.artists,albums.coverArt",
  artist: "artists,artists.profileArt",
} as const;

/**
 * Search the catalog. Results are in TIDAL's own ranking order, without the
 * tracks that can't be played in the country unless there is nothing else.
 */
export async function searchTidal(
  query: string,
  type: "track" | "album" | "artist",
  countryCode = COUNTRY,
  limit = 10
): Promise<TidalItem[]> {
  const doc = await tidalFetch("/searchResults", {
    "filter[query]": query,
    countryCode,
    include: SEARCH_INCLUDE[type],
  });
  if (!doc) return [];
  const result = Array.isArray(doc.data) ? doc.data[0] : doc.data;
  const refs: any[] = result?.relationships?.[`${type}s`]?.data ?? [];
  const map = type === "track" ? mapTrack : type === "album" ? mapAlbum : mapArtist;
  const items: TidalItem[] = refs
    .map((ref) => (doc.included ?? []).find((i) => i.type === ref.type && i.id === ref.id))
    .filter(Boolean)
    .map((resource) => map(doc, resource));
  const playable = items.filter((item) => item.available);
  return (playable.length ? playable : items).slice(0, limit);
}

// ---------------------------------------------------------------------------
// Playlists (public, readable with client credentials)
// ---------------------------------------------------------------------------

export interface TidalPlaylist {
  name: string;
  description: string | null;
  image: string | null;
  trackIds: string[];
}

export async function getTidalPlaylist(uuid: string): Promise<TidalPlaylist | null> {
  const doc = await tidalFetch(`/playlists/${encodeURIComponent(uuid)}`, {
    countryCode: COUNTRY,
    include: "coverArt",
  });
  if (!doc?.data) return null;
  const attr = doc.data.attributes ?? {};

  const trackIds: string[] = [];
  let next: string | null =
    `/playlists/${uuid}/relationships/items?countryCode=${COUNTRY}`;
  // 20 tracks per page
  for (let n = 0; next && n < 100; n++) {
    const page: JsonApiDoc | null = await tidalFetch(next);
    if (!page?.data) break;
    for (const ref of page.data as any[]) {
      if (ref?.id) trackIds.push(String(ref.id));
    }
    next = page.links?.next ?? null;
  }

  return {
    name: attr.name ?? "TIDAL Playlist",
    description: attr.description ?? null,
    image: pickArtwork(doc.included ?? [], doc.data) ?? null,
    trackIds,
  };
}

/** Fetch full track details (artists, ISRC) for a list of track IDs, batched. */
export async function getTidalTracksByIds(ids: string[]): Promise<TidalItem[]> {
  const results: TidalItem[] = [];
  for (let i = 0; i < ids.length; i += 20) {
    const batch = ids.slice(i, i + 20);
    const doc = await tidalFetch("/tracks", {
      "filter[id]": batch.join(","),
      countryCode: COUNTRY,
      include: "artists,albums,albums.coverArt",
    });
    if (doc?.data) {
      for (const r of doc.data as any[]) results.push(mapTrack(doc, r));
    }
  }
  // Preserve playlist order
  const byId = new Map(results.map((t) => [t.id, t]));
  return ids.map((id) => byId.get(id)).filter(Boolean) as TidalItem[];
}
