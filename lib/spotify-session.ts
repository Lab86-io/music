import { cookies } from "next/headers";

export const SPOTIFY_COOKIE = "spotify_session";

export interface SpotifySession {
  user?: { id: string; name: string; email: string; image?: string };
  accessToken: string;
  refreshToken?: string;
  /** Unix seconds. */
  expiresAt: number;
}

export function encodeSpotifySession(session: SpotifySession): string {
  return Buffer.from(JSON.stringify(session)).toString("base64");
}

export const spotifyCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  maxAge: 30 * 24 * 60 * 60, // 30 days
  path: "/",
};

async function refreshSpotifySession(session: SpotifySession): Promise<SpotifySession | null> {
  if (!session.refreshToken) return null;
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${Buffer.from(
        `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
      ).toString("base64")}`,
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: session.refreshToken,
    }),
  });
  if (!response.ok) {
    console.error("Spotify token refresh failed with status:", response.status);
    return null;
  }
  const tokens = await response.json();
  if (!tokens.access_token) return null;
  return {
    ...session,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token ?? session.refreshToken,
    expiresAt: Math.floor(Date.now() / 1000) + (tokens.expires_in ?? 3600),
  };
}

/**
 * Read the session, refreshing and re-saving it when the token has expired.
 * Spotify tokens last an hour. Call this before a streaming response starts:
 * cookies can't be saved after that.
 */
export async function readSpotifySession(): Promise<SpotifySession | null> {
  try {
    const store = await cookies();
    const raw = store.get(SPOTIFY_COOKIE)?.value;
    if (!raw) return null;
    const session: SpotifySession = JSON.parse(Buffer.from(raw, "base64").toString("utf-8"));
    if (!session?.accessToken) return null;
    if (Date.now() / 1000 < session.expiresAt - 60) return session;
    const refreshed = await refreshSpotifySession(session);
    if (refreshed) store.set(SPOTIFY_COOKIE, encodeSpotifySession(refreshed), spotifyCookieOptions);
    return refreshed;
  } catch {
    return null;
  }
}
