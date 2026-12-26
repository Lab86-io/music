/**
 * Deezer public API client. No authentication required.
 * https://developers.deezer.com/api
 */

const DEEZER_API_BASE = "https://api.deezer.com";

export interface DeezerTrack {
  id: number;
  title: string;
  isrc?: string;
  link: string;
  duration: number; // seconds
  preview?: string;
  release_date?: string;
  artist: { id: number; name: string };
  album: { id: number; title: string; cover_xl?: string; cover_medium?: string };
}

export interface DeezerAlbum {
  id: number;
  title: string;
  link: string;
  cover_xl?: string;
  cover_medium?: string;
  release_date?: string;
  genres?: { data: { name: string }[] };
  artist: { id: number; name: string };
}

export interface DeezerArtist {
  id: number;
  name: string;
  link: string;
  picture_xl?: string;
  picture_medium?: string;
}

export interface DeezerPlaylist {
  id: number;
  title: string;
  description?: string;
  link: string;
  picture_xl?: string;
  picture_medium?: string;
  creator?: { name: string };
  nb_tracks?: number;
  tracks: { data: DeezerTrack[] };
}

const QUOTA_EXCEEDED = 4;
const SERVICE_BUSY = 700;

/**
 * GET from the public API. Null means Deezer has no such item. Deezer reports
 * errors with a 200, including its limit of 50 requests per 5 seconds, so a
 * busy answer is retried and then thrown instead of looking like "not found".
 */
async function deezerFetch<T>(endpoint: string): Promise<T | null> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${DEEZER_API_BASE}${endpoint}`);
    const data = response.ok ? await response.json() : null;
    const code = data?.error?.code;
    const busy = !response.ok || code === QUOTA_EXCEEDED || code === SERVICE_BUSY;
    if (!busy) return data?.error ? null : (data as T);
    if (attempt >= 3) throw new Error(`Deezer API is busy (${code ?? response.status})`);
    await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
  }
}

export async function getDeezerTrack(id: string): Promise<DeezerTrack | null> {
  return deezerFetch<DeezerTrack>(`/track/${id}`);
}

export async function getDeezerTrackByIsrc(isrc: string): Promise<DeezerTrack | null> {
  return deezerFetch<DeezerTrack>(`/track/isrc:${encodeURIComponent(isrc)}`);
}

export async function getDeezerAlbum(id: string): Promise<DeezerAlbum | null> {
  return deezerFetch<DeezerAlbum>(`/album/${id}`);
}

export async function getDeezerArtist(id: string): Promise<DeezerArtist | null> {
  return deezerFetch<DeezerArtist>(`/artist/${id}`);
}

export async function getDeezerPlaylist(id: string): Promise<DeezerPlaylist | null> {
  const playlist = await deezerFetch<DeezerPlaylist>(`/playlist/${id}`);
  // The playlist itself carries at most 400 tracks; page through longer ones.
  const PAGE = 400;
  if (playlist && (playlist.nb_tracks ?? 0) > PAGE) {
    for (let index = PAGE; index < playlist.nb_tracks!; index += PAGE) {
      const page = await deezerFetch<{ data: DeezerTrack[] }>(
        `/playlist/${id}/tracks?index=${index}&limit=${PAGE}`
      );
      if (!page?.data) throw new Error(`Deezer playlist ${id} is missing songs from ${index}`);
      playlist.tracks.data.push(...page.data);
    }
  }
  return playlist;
}

export async function searchDeezerTracks(query: string, limit = 10): Promise<DeezerTrack[]> {
  const data = await deezerFetch<{ data: DeezerTrack[] }>(
    `/search/track?q=${encodeURIComponent(query)}&limit=${limit}`
  );
  return data?.data ?? [];
}

export async function searchDeezerAlbums(query: string, limit = 10): Promise<DeezerAlbum[]> {
  const data = await deezerFetch<{ data: DeezerAlbum[] }>(
    `/search/album?q=${encodeURIComponent(query)}&limit=${limit}`
  );
  return data?.data ?? [];
}

export async function searchDeezerArtists(query: string, limit = 10): Promise<DeezerArtist[]> {
  const data = await deezerFetch<{ data: DeezerArtist[] }>(
    `/search/artist?q=${encodeURIComponent(query)}&limit=${limit}`
  );
  return data?.data ?? [];
}

/**
 * Resolve a Deezer short link (link.deezer.com / deezer.page.link) to its
 * canonical URL by following redirects. Server-side only.
 */
export async function resolveDeezerShortLink(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { method: "HEAD", redirect: "follow" });
    return response.url || null;
  } catch {
    return null;
  }
}
