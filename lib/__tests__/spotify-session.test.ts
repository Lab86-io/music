// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
  }),
}));

import { encodeSpotifySession, readSpotifySession, SPOTIFY_COOKIE } from "../spotify-session";

const inSeconds = (seconds: number) => Math.floor(Date.now() / 1000) + seconds;

beforeEach(() => {
  jar.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("readSpotifySession", () => {
  it("renews an expired sign-in and saves it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ access_token: "new", expires_in: 3600 }))
    );
    jar.set(
      SPOTIFY_COOKIE,
      encodeSpotifySession({ accessToken: "old", refreshToken: "refresh", expiresAt: inSeconds(-5) })
    );
    expect(await readSpotifySession()).toMatchObject({ accessToken: "new", refreshToken: "refresh" });
    // Read back from the saved cookie, without asking Spotify again.
    expect(await readSpotifySession()).toMatchObject({ accessToken: "new" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("is signed out when Spotify refuses to renew", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 400 })));
    jar.set(
      SPOTIFY_COOKIE,
      encodeSpotifySession({ accessToken: "old", refreshToken: "refresh", expiresAt: inSeconds(-5) })
    );
    expect(await readSpotifySession()).toBeNull();
  });
});
