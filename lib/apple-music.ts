import * as jose from "jose";
import { fetchWithRetry } from "./http";
import { ImportError } from "./import/types";
import type { AppleMusicPlaylist, AppleMusicTrack } from "@/types";

const APPLE_MUSIC_API_BASE = "https://api.music.apple.com/v1";

/**
 * Generate a developer token for Apple Music API
 * This token is used to authenticate API requests server-side
 */
export async function generateAppleMusicToken(): Promise<string> {
  const teamId = process.env.APPLE_TEAM_ID!;
  const keyId = process.env.APPLE_KEY_ID!;
  const privateKey = process.env.APPLE_PRIVATE_KEY!.replace(/\\n/g, "\n");

  const key = await jose.importPKCS8(privateKey, "ES256");
  
  const token = await new jose.SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: keyId })
    .setIssuer(teamId)
    .setIssuedAt()
    .setExpirationTime("180d") // Max 180 days
    .sign(key);

  return token;
}

// Cache the developer token in module scope; it is valid for 180 days but we
// refresh well before expiry to survive long-lived server processes.
let cachedDevToken: { token: string; expiresAt: number } | null = null;

/**
 * Get a (cached) Apple Music developer token.
 */
export async function getCachedAppleMusicToken(): Promise<string> {
  if (cachedDevToken && Date.now() < cachedDevToken.expiresAt) {
    return cachedDevToken.token;
  }
  const token = await generateAppleMusicToken();
  cachedDevToken = { token, expiresAt: Date.now() + 24 * 60 * 60 * 1000 };
  return token;
}

/**
 * Make an authenticated request to the Apple Music API
 */
async function appleMusicFetch(
  endpoint: string,
  developerToken: string,
  userToken?: string,
  options: RequestInit = {}
): Promise<Response> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${developerToken}`,
    "Content-Type": "application/json",
  };

  if (userToken) {
    headers["Music-User-Token"] = userToken;
  }

  const response = await fetchWithRetry(`${APPLE_MUSIC_API_BASE}${endpoint}`, {
    ...options,
    headers: {
      ...headers,
      ...options.headers,
    },
  });

  if (userToken && (response.status === 401 || response.status === 403)) {
    throw new ImportError(
      "Apple Music didn't accept your sign-in. Reconnect Apple Music and check that your subscription is active.",
      401
    );
  }
  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Apple Music API error: ${response.status} - ${error}`);
  }

  return response;
}

/** Whether a catalog lookup failed because Apple Music has no such item. */
function isAppleNotFound(error: unknown): boolean {
  return error instanceof Error && error.message.startsWith("Apple Music API error: 404 ");
}

/**
 * Get user's library playlists from Apple Music
 */
export async function getAppleMusicPlaylists(
  developerToken: string,
  userToken: string
): Promise<AppleMusicPlaylist[]> {
  const playlists: AppleMusicPlaylist[] = [];
  let offset = 0;
  const limit = 100;

  while (true) {
    const response = await appleMusicFetch(
      `/me/library/playlists?limit=${limit}&offset=${offset}`,
      developerToken,
      userToken
    );

    const data = await response.json();
    
    if (data.data) {
      playlists.push(...data.data);
    }

    if (!data.next || data.data?.length < limit) {
      break;
    }
    offset += limit;
  }

  return playlists;
}

type LibrarySong = AppleMusicTrack & {
  relationships?: { catalog?: { data?: AppleMusicTrack[] } };
};

function withCatalogIsrc({ relationships, ...track }: LibrarySong): AppleMusicTrack {
  const isrc = track.attributes?.isrc ?? relationships?.catalog?.data?.[0]?.attributes?.isrc;
  return isrc ? { ...track, attributes: { ...track.attributes, isrc } } : track;
}

/** The two-letter store the user subscribes in; catalog IDs differ per store. */
export async function getAppleMusicStorefront(
  developerToken: string,
  userToken: string
): Promise<string> {
  try {
    const response = await appleMusicFetch("/me/storefront", developerToken, userToken);
    const data = await response.json();
    return data.data?.[0]?.id ?? "us";
  } catch (error) {
    if (error instanceof ImportError) throw error;
    return "us";
  }
}

/**
 * Get tracks from an Apple Music playlist
 */
export async function getAppleMusicPlaylistTracks(
  developerToken: string,
  userToken: string,
  playlistId: string,
  isLibraryPlaylist: boolean = true
): Promise<AppleMusicTrack[]> {
  const tracks: AppleMusicTrack[] = [];
  const baseEndpoint = isLibraryPlaylist
    ? `/me/library/playlists/${playlistId}/tracks`
    : `/catalog/us/playlists/${playlistId}/tracks`;
  
  let offset = 0;
  const limit = 100;
  // Library songs have no ISRC of their own; their catalog entry does.
  const include = isLibraryPlaylist ? "&include=catalog" : "";

  while (true) {
    const response = await appleMusicFetch(
      `${baseEndpoint}?limit=${limit}&offset=${offset}${include}`,
      developerToken,
      userToken
    );

    const data = await response.json();
    
    if (data.data) {
      tracks.push(...(data.data as LibrarySong[]).map(withCatalogIsrc));
    }

    if (!data.next || data.data?.length < limit) {
      break;
    }
    offset += limit;
  }

  return tracks;
}

/**
 * Create a new playlist in user's Apple Music library
 */
export async function createAppleMusicPlaylist(
  developerToken: string,
  userToken: string,
  name: string,
  description?: string
): Promise<string> {
  const response = await appleMusicFetch(
    "/me/library/playlists",
    developerToken,
    userToken,
    {
      method: "POST",
      body: JSON.stringify({
        attributes: {
          name,
          description: description || "",
        },
      }),
    }
  );

  const data = await response.json();
  return data.data[0].id;
}

/**
 * Add tracks to an Apple Music playlist, up to 100 per call
 */
export async function addTracksToAppleMusicPlaylist(
  developerToken: string,
  userToken: string,
  playlistId: string,
  trackIds: { id: string; type: "songs" | "library-songs" }[]
): Promise<void> {
  await appleMusicFetch(
    `/me/library/playlists/${playlistId}/tracks`,
    developerToken,
    userToken,
    { method: "POST", body: JSON.stringify({ data: trackIds }) }
  );
}

/**
 * Get song details by catalog ID (useful for getting ISRC from library songs)
 */
export async function getAppleMusicSongDetails(
  developerToken: string,
  catalogId: string,
  storefront: string = "us"
): Promise<AppleMusicTrack | null> {
  try {
    const response = await appleMusicFetch(
      `/catalog/${storefront}/songs/${catalogId}`,
      developerToken
    );
    const data = await response.json();
    if (data.data && data.data.length > 0) {
      return data.data[0];
    }
  } catch (error) {
    if (isAppleNotFound(error)) return null;
    throw error;
  }
  return null;
}

// Raw Apple Music catalog resource (songs/albums/artists share this shape)
export interface AppleMusicCatalogItem {
  id: string;
  type: string;
  attributes?: Record<string, unknown> & {
    name?: string;
    artistName?: string;
    albumName?: string;
    isrc?: string;
    url?: string;
    releaseDate?: string;
    genreNames?: string[];
    durationInMillis?: number;
    artwork?: { url?: string };
    previews?: { url?: string }[];
  };
}

/**
 * Get album details from the Apple Music catalog by ID
 */
export async function getAppleMusicAlbumDetails(
  developerToken: string,
  catalogId: string,
  storefront: string = "us"
): Promise<AppleMusicCatalogItem | null> {
  try {
    const response = await appleMusicFetch(
      `/catalog/${storefront}/albums/${catalogId}`,
      developerToken
    );
    const data = await response.json();
    return data.data?.[0] ?? null;
  } catch (error) {
    if (isAppleNotFound(error)) return null;
    throw error;
  }
}

/**
 * Get artist details from the Apple Music catalog by ID
 */
export async function getAppleMusicArtistDetails(
  developerToken: string,
  catalogId: string,
  storefront: string = "us"
): Promise<AppleMusicCatalogItem | null> {
  try {
    const response = await appleMusicFetch(
      `/catalog/${storefront}/artists/${catalogId}`,
      developerToken
    );
    const data = await response.json();
    return data.data?.[0] ?? null;
  } catch (error) {
    if (isAppleNotFound(error)) return null;
    throw error;
  }
}

/**
 * Generic Apple Music catalog search. Returns raw items for the given type.
 */
export async function searchAppleMusicCatalog(
  developerToken: string,
  term: string,
  type: "songs" | "albums" | "artists",
  limit: number = 10,
  storefront: string = "us"
): Promise<AppleMusicCatalogItem[]> {
  const response = await appleMusicFetch(
    `/catalog/${storefront}/search?term=${encodeURIComponent(term)}&types=${type}&limit=${limit}`,
    developerToken
  );
  const data = await response.json();
  return data.results?.[type]?.data ?? [];
}

/**
 * Look up Apple Music songs by ISRC. Returns raw song items.
 */
export async function getAppleMusicSongsByIsrc(
  developerToken: string,
  isrc: string,
  storefront: string = "us"
): Promise<AppleMusicCatalogItem[]> {
  try {
    const response = await appleMusicFetch(
      `/catalog/${storefront}/songs?filter[isrc]=${encodeURIComponent(isrc)}`,
      developerToken
    );
    const data = await response.json();
    return data.data ?? [];
  } catch {
    return [];
  }
}

/**
 * Get a public Apple Music playlist from the catalog (no user auth required)
 * Works only for playlists with "Share on Web and in Search" enabled
 */
export async function getPublicAppleMusicPlaylist(
  playlistId: string,
  storefront: string = "us"
): Promise<{
  name: string;
  description: string | null;
  image: string | null;
  curatorName: string | null;
  tracks: AppleMusicTrack[];
}> {
  const developerToken = await generateAppleMusicToken();

  // Get playlist metadata
  const playlistResponse = await appleMusicFetch(
    `/catalog/${storefront}/playlists/${playlistId}`,
    developerToken
  );
  const playlistData = await playlistResponse.json();
  
  if (!playlistData.data || playlistData.data.length === 0) {
    throw new Error("Playlist not found or not publicly accessible");
  }

  const playlist = playlistData.data[0];
  const attributes = playlist.attributes;

  // Get all tracks with pagination
  const tracks: AppleMusicTrack[] = [];
  let offset = 0;
  const limit = 100;

  while (true) {
    const response = await appleMusicFetch(
      `/catalog/${storefront}/playlists/${playlistId}/tracks?limit=${limit}&offset=${offset}`,
      developerToken
    );
    const data = await response.json();

    if (data.data) {
      tracks.push(...data.data);
    }

    if (!data.next || data.data?.length < limit) {
      break;
    }
    offset += limit;
  }

  // Get playlist artwork - replace {w}x{h} placeholders
  const image = attributes.artwork?.url
    ?.replace("{w}", "300")
    .replace("{h}", "300") || null;

  return {
    name: attributes.name,
    description: attributes.description?.standard || null,
    image,
    curatorName: attributes.curatorName || null,
    tracks,
  };
}


