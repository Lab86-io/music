import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const jar = new Map<string, string>();
const setCookie = vi.fn((name: string, value: string) => void jar.set(name, value));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: setCookie,
  }),
}));

import { normalizeReturnUrl } from "../auth-return";
import { describeConnectError } from "../connect-errors";
import { addSongsToDeezerPlaylist, createDeezerPlaylist, validateArl } from "../deezer-arl";
import { encodeTidalSession, readTidalSession, TIDAL_COOKIE } from "../tidal-auth";
import { GET as spotifyCallback } from "@/app/api/spotify/callback/route";
import { GET as tidalCallback } from "@/app/api/tidal/callback/route";

const ORIGIN = "https://music.lab86.io";

function json(body: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(body), init);
}

function callback(path: string) {
  return new NextRequest(`${ORIGIN}${path}`, {
    headers: { "x-forwarded-host": "music.lab86.io", "x-forwarded-proto": "https" },
  });
}

beforeEach(() => {
  jar.clear();
  setCookie.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Deezer gateway session", () => {
  /** Mimics Deezer: the token is only valid with the sid it was issued with. */
  function stubGateway() {
    const calls: { method: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
      const params = new URL(input).searchParams;
      const method = params.get("method")!;
      const cookie = (init.headers as Record<string, string>).Cookie;
      calls.push({ method, body: JSON.parse(String(init.body)) });
      if (method === "deezer.getUserData") {
        const headers = new Headers();
        headers.append("Set-Cookie", "sid=session-1; path=/; HttpOnly");
        headers.append("Set-Cookie", "dzr_uniq_id=u1; path=/");
        return json(
          { error: [], results: { USER: { USER_ID: 7, BLOG_NAME: "Sam" }, checkForm: "csrf" } },
          { headers }
        );
      }
      if (!cookie.includes("arl=my-arl") || !cookie.includes("sid=session-1")) {
        return json({ error: { VALID_TOKEN_REQUIRED: "Invalid CSRF token" }, results: {} });
      }
      return json({ error: [], results: method === "playlist.create" ? 123 : true });
    });
    return calls;
  }

  it("creates a private playlist and adds songs in the session the token belongs to", async () => {
    const calls = stubGateway();
    const session = await validateArl("my-arl");
    expect(session).toMatchObject({ apiToken: "csrf", userName: "Sam" });
    await expect(createDeezerPlaylist(session!, "Mix", "")).resolves.toEqual({ id: "123" });
    await expect(addSongsToDeezerPlaylist(session!, "123", ["1", "2"])).resolves.toEqual({
      added: ["1", "2"],
    });
    expect(calls[1].body.status).toBe(1);
    expect(calls[2].body).toMatchObject({ PLAYLIST_ID: "123", songs: [["1", 0], ["2", 0]] });
  });

  it("reports Deezer's reason instead of hiding it", async () => {
    stubGateway();
    const session = { cookie: "arl=my-arl", apiToken: "csrf", userId: "7", userName: "Sam" };
    await expect(createDeezerPlaylist(session, "Mix", "")).resolves.toEqual({
      id: null,
      error: "VALID_TOKEN_REQUIRED",
    });
  });
});

describe("Spotify callback", () => {
  function signIn(profile: () => Response) {
    jar.set("spotify_auth_state", "s");
    jar.set("spotify_code_verifier", "v");
    vi.stubGlobal("fetch", async (url: string) =>
      url.includes("/api/token")
        ? json({ access_token: "a", refresh_token: "r", expires_in: 3600 })
        : profile()
    );
    return spotifyCallback(callback("/api/spotify/callback?code=c&state=s"));
  }

  it("says when the account is not on the app's user list", async () => {
    jar.set("spotify_return_url", `${ORIGIN}/share/abc`);
    const response = await signIn(() => new Response("not registered", { status: 403 }));
    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/share/abc?error=spotify_not_allowed`
    );
  });

  it("keeps other profile failures separate", async () => {
    const response = await signIn(() => new Response("", { status: 503 }));
    expect(response.headers.get("location")).toBe(`${ORIGIN}/?error=spotify_profile_failed`);
  });

  it("never redirects a signed-in user to another site", async () => {
    jar.set("spotify_return_url", "https://attacker.example/steal");
    const response = await signIn(() => json({ id: "u" }));
    expect(response.headers.get("location")).toBe(`${ORIGIN}/dashboard`);
  });
});

describe("TIDAL sign-in", () => {
  it("passes on an error returned by TIDAL", async () => {
    jar.set("tidal_return_to", "/share/abc");
    const denied = await tidalCallback(callback("/api/tidal/callback?error=access_denied"));
    expect(denied.headers.get("location")).toMatch(/\/share\/abc\?error=tidal_denied$/);
    const failed = await tidalCallback(callback("/api/tidal/callback?error=invalid_scope"));
    expect(failed.headers.get("location")).toMatch(/\/share\/abc\?error=tidal_auth_failed$/);
  });

  it("refreshes with the client id and saves the new session", async () => {
    vi.stubEnv("TIDAL_CLIENT_ID", "client-1");
    jar.set(
      TIDAL_COOKIE,
      encodeTidalSession({ accessToken: "old", refreshToken: "r1", expiresAt: 0, countryCode: "US" })
    );
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () =>
      json({ access_token: "new", refresh_token: "r2", expires_in: 3600 })
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(readTidalSession()).resolves.toMatchObject({ accessToken: "new" });
    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.get("client_id")).toBe("client-1");

    await expect(readTidalSession()).resolves.toMatchObject({
      accessToken: "new",
      refreshToken: "r2",
      countryCode: "US",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("connect error helpers", () => {
  it("accepts same-origin URLs only", () => {
    expect(normalizeReturnUrl(`${ORIGIN}/share/abc?x=1`, ORIGIN)).toBe("/share/abc?x=1");
    expect(normalizeReturnUrl(`${ORIGIN}.attacker.example/`, ORIGIN)).toBe("/dashboard");
    expect(normalizeReturnUrl(`${ORIGIN}//attacker.example`, ORIGIN)).toBe("/dashboard");
  });

  it("describes known codes and ignores everything else", () => {
    expect(describeConnectError("spotify_not_allowed")?.description).toContain("public playlist");
    expect(describeConnectError("toString")).toBeNull();
    expect(describeConnectError(null)).toBeNull();
  });
});
