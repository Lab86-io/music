/**
 * YouTube (Google) OAuth for playlist import. Requires a Google OAuth web
 * client — set YOUTUBE_OAUTH_CLIENT_ID / YOUTUBE_OAUTH_CLIENT_SECRET and add
 * {origin}/api/youtube/callback as an authorized redirect URI.
 */

import { cookies } from "next/headers";
import type { ImportTrack } from "./import/types";
import type { LibraryPlaylist } from "./services";
import { parseYouTubeTitle } from "./youtube";

const SCOPE = "https://www.googleapis.com/auth/youtube";
export const YT_COOKIE = "youtube_session";

export interface YouTubeSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

export function isYouTubeOAuthConfigured(): boolean {
  return Boolean(
    process.env.YOUTUBE_OAUTH_CLIENT_ID && process.env.YOUTUBE_OAUTH_CLIENT_SECRET
  );
}

export function buildYouTubeAuthUrl(origin: string, state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.YOUTUBE_OAUTH_CLIENT_ID!,
    redirect_uri: `${origin}/api/youtube/callback/`,
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export async function exchangeYouTubeCode(
  origin: string,
  code: string
): Promise<YouTubeSession | null> {
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.YOUTUBE_OAUTH_CLIENT_ID!,
        client_secret: process.env.YOUTUBE_OAUTH_CLIENT_SECRET!,
        redirect_uri: `${origin}/api/youtube/callback/`,
        grant_type: "authorization_code",
        code,
      }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data.access_token) return null;
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
    };
  } catch {
    return null;
  }
}

async function refreshYouTubeSession(
  session: YouTubeSession
): Promise<YouTubeSession | null> {
  if (!session.refreshToken) return null;
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.YOUTUBE_OAUTH_CLIENT_ID!,
        client_secret: process.env.YOUTUBE_OAUTH_CLIENT_SECRET!,
        grant_type: "refresh_token",
        refresh_token: session.refreshToken,
      }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data.access_token) return null;
    return {
      accessToken: data.access_token,
      refreshToken: session.refreshToken,
      expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
    };
  } catch {
    return null;
  }
}

export function encodeSession(session: YouTubeSession): string {
  return Buffer.from(JSON.stringify(session)).toString("base64url");
}

export function youTubeCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  };
}

/** Read the session, refreshing and re-saving it when the token has expired. */
export async function readYouTubeSession(): Promise<YouTubeSession | null> {
  try {
    const store = await cookies();
    const raw = store.get(YT_COOKIE)?.value;
    if (!raw) return null;
    const session: YouTubeSession = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8")
    );
    if (Date.now() < session.expiresAt - 60_000) return session;
    const refreshed = await refreshYouTubeSession(session);
    if (refreshed) {
      store.set(
        YT_COOKIE,
        encodeSession(refreshed),
        youTubeCookieOptions(process.env.NODE_ENV === "production")
      );
    }
    return refreshed;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// YouTube Data API helpers (user context)
// ---------------------------------------------------------------------------

/* eslint-disable @typescript-eslint/no-explicit-any */

async function ytFetch(
  session: YouTubeSession,
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: any }> {
  const response = await fetch(`https://www.googleapis.com/youtube/v3${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data };
}

/** Google answers 403 both for a used-up daily quota and for missing access. */
function isQuotaError(status: number, data: any): boolean {
  const reasons: string[] = (data?.error?.errors ?? []).map((error: any) => error?.reason);
  return (
    status === 429 ||
    reasons.some((reason) => /quotaExceeded|dailyLimitExceeded|rateLimitExceeded/i.test(reason ?? ""))
  );
}

export async function createYouTubePlaylist(
  session: YouTubeSession,
  title: string,
  description: string
): Promise<{ id: string | null; quotaExceeded: boolean; error?: string }> {
  const { ok, status, data } = await ytFetch(session, "/playlists?part=snippet,status", {
    method: "POST",
    body: JSON.stringify({
      snippet: { title: title.slice(0, 150), description },
      status: { privacyStatus: "private" },
    }),
  });
  if (ok && data?.id) return { id: data.id, quotaExceeded: false };
  return {
    id: null,
    quotaExceeded: isQuotaError(status, data),
    error: data?.error?.message ?? `error ${status}`,
  };
}

export interface YouTubeVideoHit {
  videoId: string;
  title: string;
  channel: string;
  image?: string;
}

/** Search music videos. Costs 100 quota units, so callers should cache. */
export async function searchYouTubeVideos(
  session: YouTubeSession,
  query: string,
  limit = 5
): Promise<{ hits: YouTubeVideoHit[]; quotaExceeded: boolean }> {
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoCategoryId: "10",
    maxResults: String(limit),
    q: query,
  });
  const { ok, status, data } = await ytFetch(session, `/search?${params}`);
  if (!ok) {
    if (isQuotaError(status, data)) return { hits: [], quotaExceeded: true };
    throw new Error(`YouTube search failed (${data?.error?.message ?? status})`);
  }
  const items: any[] = data?.items ?? [];
  return {
    hits: items
      .filter((item) => item.id?.videoId)
      .map((item) => ({
        videoId: item.id.videoId,
        title: decodeEntities(item.snippet?.title ?? ""),
        channel: decodeEntities(item.snippet?.channelTitle ?? ""),
        image: item.snippet?.thumbnails?.default?.url,
      })),
    quotaExceeded: false,
  };
}

/** YouTube's search endpoint returns titles HTML-escaped ("Rock &amp; Roll"). */
function decodeEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export async function addVideoToPlaylist(
  session: YouTubeSession,
  playlistId: string,
  videoId: string
): Promise<{ ok: boolean; quotaExceeded: boolean }> {
  const { ok, status, data } = await ytFetch(session, "/playlistItems?part=snippet", {
    method: "POST",
    body: JSON.stringify({
      snippet: {
        playlistId,
        resourceId: { kind: "youtube#video", videoId },
      },
    }),
  });
  return { ok, quotaExceeded: !ok && isQuotaError(status, data) };
}

/** Follow nextPageToken. Each page costs 1 quota unit. */
async function ytList(session: YouTubeSession, path: string): Promise<any[]> {
  const items: any[] = [];
  let pageToken = "";
  do {
    const { ok, status, data } = await ytFetch(
      session,
      `${path}&maxResults=50${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`
    );
    if (!ok) throw new Error(`YouTube request failed (${data?.error?.message ?? status})`);
    items.push(...(data?.items ?? []));
    pageToken = data?.nextPageToken ?? "";
  } while (pageToken);
  return items;
}

export async function getYouTubeLibraryPlaylists(
  session: YouTubeSession
): Promise<LibraryPlaylist[]> {
  const items = await ytList(session, "/playlists?part=snippet,contentDetails&mine=true");
  return items.map((item) => ({
    id: item.id,
    service: "youtube",
    name: item.snippet?.title ?? "Untitled playlist",
    description: item.snippet?.description || undefined,
    image: item.snippet?.thumbnails?.high?.url ?? item.snippet?.thumbnails?.default?.url,
    trackCount: item.contentDetails?.itemCount,
  }));
}

export async function getYouTubeLibraryTracks(
  session: YouTubeSession,
  playlistId: string
): Promise<ImportTrack[]> {
  const items = await ytList(
    session,
    `/playlistItems?part=snippet&playlistId=${encodeURIComponent(playlistId)}`
  );
  return items.flatMap((item) => {
    const snippet = item.snippet;
    // Deleted and private videos stay in the list without an owner.
    if (!snippet?.title || !snippet.videoOwnerChannelTitle) return [];
    const { title, artist } = parseYouTubeTitle({
      videoId: snippet.resourceId?.videoId ?? "",
      title: snippet.title,
      channel: snippet.videoOwnerChannelTitle,
    });
    return [{ name: title, artist, image: snippet.thumbnails?.default?.url }];
  });
}
