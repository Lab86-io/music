/**
 * Deezer playlist reads and writes via the private gateway API, authenticated with a
 * user-supplied ARL session cookie.
 *
 * CAVEATS (surfaced in the UI as an "advanced" connection): Deezer closed
 * their developer program, so there is no official write API. This uses the
 * same unofficial gateway the deemix ecosystem relies on. It is against
 * Deezer's ToS, may break without notice, and the ARL is a full session
 * token — it is stored ONLY in the user's httpOnly cookie and never logged
 * or persisted server-side.
 */

import { cookies } from "next/headers";
import type { ImportTrack } from "./import/types";
import type { LibraryPlaylist } from "./services";

const GW_URL = "https://www.deezer.com/ajax/gw-light.php";
export const DEEZER_ARL_COOKIE = "deezer_arl";

/* eslint-disable @typescript-eslint/no-explicit-any */

interface GatewayResult {
  results: any | null;
  /** Deezer's own error code, e.g. VALID_TOKEN_REQUIRED. */
  error?: string;
  /** `name=value` pairs Deezer set on this response. */
  setCookies: string[];
}

async function gwCall(
  cookie: string,
  method: string,
  apiToken: string,
  payload: unknown
): Promise<GatewayResult> {
  const fail = (error: string): GatewayResult => {
    // Method and error code only: never log the cookie or token.
    console.error(`Deezer gateway ${method} failed: ${error}`);
    return { results: null, error, setCookies: [] };
  };
  try {
    const params = new URLSearchParams({
      method,
      input: "3",
      api_version: "1.0",
      api_token: apiToken,
    });
    const response = await fetch(`${GW_URL}?${params}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      },
      body: JSON.stringify(payload ?? {}),
    });
    if (!response.ok) return fail(`HTTP_${response.status}`);
    const data = await response.json();
    if (data?.error && Object.keys(data.error).length > 0) {
      return fail(Object.keys(data.error).join(","));
    }
    return {
      results: data?.results ?? null,
      setCookies: response.headers.getSetCookie().map((value) => value.split(";")[0]),
    };
  } catch {
    return fail("NETWORK_ERROR");
  }
}

export interface DeezerArlSession {
  /**
   * Cookie header for follow-up calls: the ARL plus the session cookies from
   * getUserData. The api_token is only valid with the `sid` it was issued for.
   */
  cookie: string;
  apiToken: string;
  userId: string;
  userName: string;
}

/** Validate an ARL and fetch the CSRF api_token needed for writes. */
export async function validateArl(arl: string): Promise<DeezerArlSession | null> {
  const arlCookie = `arl=${arl}`;
  const { results, setCookies } = await gwCall(arlCookie, "deezer.getUserData", "null", {});
  const userId = results?.USER?.USER_ID;
  if (!userId || String(userId) === "0") return null;
  return {
    cookie: [arlCookie, ...setCookies.filter((pair) => !pair.startsWith("arl="))].join("; "),
    apiToken: results.checkForm,
    userId: String(userId),
    userName: results.USER?.BLOG_NAME ?? "Deezer user",
  };
}

export async function readDeezerArl(): Promise<string | null> {
  try {
    const store = await cookies();
    return store.get(DEEZER_ARL_COOKIE)?.value ?? null;
  } catch {
    return null;
  }
}

export async function createDeezerPlaylist(
  session: DeezerArlSession,
  title: string,
  description: string
): Promise<{ id: string | null; error?: string }> {
  const { results, error } = await gwCall(session.cookie, "playlist.create", session.apiToken, {
    title,
    description,
    songs: [],
    status: 1, // 0 public, 1 private, 2 collaborative
  });
  // playlist.create returns the new playlist id (number or {PLAYLIST_ID})
  const id = typeof results === "object" ? results?.PLAYLIST_ID : results;
  return id ? { id: String(id) } : { id: null, error: error ?? "NO_PLAYLIST_ID" };
}

export async function addSongsToDeezerPlaylist(
  session: DeezerArlSession,
  playlistId: string,
  trackIds: string[]
): Promise<{ added: number; error?: string }> {
  let added = 0;
  for (let i = 0; i < trackIds.length; i += 500) {
    const batch = trackIds.slice(i, i + 500);
    const { error } = await gwCall(session.cookie, "playlist.addSongs", session.apiToken, {
      PLAYLIST_ID: playlistId,
      songs: batch.map((id) => [id, 0]),
      offset: -1, // append
    });
    if (error) return { added, error: `Deezer rejected part of the playlist (${error})` };
    added += batch.length;
  }
  return { added };
}

/** The user's own playlists, private ones included. */
export async function getDeezerLibraryPlaylists(
  session: DeezerArlSession
): Promise<LibraryPlaylist[]> {
  const { results, error } = await gwCall(session.cookie, "deezer.pageProfile", session.apiToken, {
    USER_ID: session.userId,
    tab: "playlists",
    nb: 2000,
  });
  if (error) throw new Error(`Deezer playlists failed (${error})`);
  const playlists: any[] = results?.TAB?.playlists?.data ?? [];
  return playlists.map((playlist) => ({
    id: String(playlist.PLAYLIST_ID),
    service: "deezer",
    name: playlist.TITLE ?? "Untitled playlist",
    image: playlist.PLAYLIST_PICTURE
      ? `https://cdn-images.dzcdn.net/images/${playlist.PICTURE_TYPE ?? "cover"}/${playlist.PLAYLIST_PICTURE}/500x500-000000-80-0-0.jpg`
      : undefined,
    trackCount: Number(playlist.NB_SONG) || undefined,
  }));
}

export async function getDeezerLibraryTracks(
  session: DeezerArlSession,
  playlistId: string
): Promise<ImportTrack[]> {
  const { results, error } = await gwCall(session.cookie, "playlist.getSongs", session.apiToken, {
    PLAYLIST_ID: playlistId,
    nb: -1,
  });
  if (error) throw new Error(`Deezer playlist failed (${error})`);
  const songs: any[] = results?.data ?? [];
  return songs.map((song) => ({
    name: [song.SNG_TITLE, song.VERSION].filter(Boolean).join(" "),
    artist: song.ART_NAME ?? "",
    album: song.ALB_TITLE,
    isrc: song.ISRC || undefined,
    duration: Number(song.DURATION) * 1000 || undefined,
    image: song.ALB_PICTURE
      ? `https://cdn-images.dzcdn.net/images/cover/${song.ALB_PICTURE}/250x250-000000-80-0-0.jpg`
      : undefined,
  }));
}

export function deezerPlaylistUrl(id: string): string {
  return `https://www.deezer.com/playlist/${id}`;
}
