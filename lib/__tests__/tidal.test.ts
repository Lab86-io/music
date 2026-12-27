// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchWithRetry } from "../http";
import {
  getTidalTracksByIsrc,
  getTidalTracksByIsrcs,
  isPreferredTidalRelease,
  pickTidalRelease,
  searchTidal,
  type TidalItem,
} from "../tidal";

const release = (id: string, overrides: Partial<TidalItem> = {}): TidalItem => ({
  id,
  type: "track",
  title: "Broken Wings",
  artist: "Mr. Mister",
  album: "Welcome To The Real World",
  available: true,
  popularity: 0.1,
  url: `https://tidal.com/browse/track/${id}`,
  ...overrides,
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("choosing a TIDAL release", () => {
  const source = { artist: "Mr. Mister", album: "Welcome To The Real World" };
  const compilation = release("compilation", { album: "80s Hits", popularity: 0.9 });
  const original = release("original");

  it("prefers the source track's album over a popular compilation", () => {
    expect(pickTidalRelease(source, [compilation, original])?.id).toBe("original");
    expect(isPreferredTidalRelease(source, compilation)).toBe(false);
    expect(isPreferredTidalRelease(source, original)).toBe(true);
  });

  it("prefers a compilation that plays over an album that doesn't", () => {
    const blocked = release("blocked", { available: false });
    expect(pickTidalRelease(source, [blocked, compilation])?.id).toBe("compilation");
  });

  it("ignores another artist's recording", () => {
    expect(pickTidalRelease(source, [release("x", { artist: "Karaoke Kings" })])).toBeNull();
  });
});

describe("TIDAL search", () => {
  beforeEach(() => {
    vi.stubEnv("TIDAL_CLIENT_ID", "id");
    vi.stubEnv("TIDAL_CLIENT_SECRET", "secret");
  });

  const stubTidal = (respond: () => Response) => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes("oauth2/token")
        ? Response.json({ access_token: "token", expires_in: 3600 })
        : respond()
    );
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  it("returns tracks in TIDAL's order with their version, artists and album", async () => {
    const track = (id: string, attributes: object) => ({
      id,
      type: "tracks",
      attributes: { title: "Song", duration: "PT3M5S", availability: ["STREAM"], ...attributes },
      relationships: {
        artists: { data: [{ id: "a2", type: "artists" }, { id: "a1", type: "artists" }] },
        albums: { data: [{ id: "al", type: "albums" }] },
      },
    });
    const fetchMock = stubTidal(() =>
      Response.json({
        data: [
          {
            relationships: {
              tracks: { data: [{ id: "2", type: "tracks" }, { id: "1", type: "tracks" }] },
            },
          },
        ],
        included: [
          track("1", {}),
          track("2", { version: "Live" }),
          { id: "a1", type: "artists", attributes: { name: "Guest" } },
          { id: "a2", type: "artists", attributes: { name: "Main" } },
          { id: "al", type: "albums", attributes: { title: "Album" } },
        ],
      })
    );
    const results = await searchTidal("song", "track", "DK");
    expect(results.map(({ id, title }) => [id, title])).toEqual([
      ["2", "Song (Live)"],
      ["1", "Song"],
    ]);
    expect(results[0]).toMatchObject({ artist: "Main, Guest", album: "Album", duration: 185_000 });
    expect(fetchMock.mock.calls.at(-1)?.[0]).toContain("countryCode=DK");
  });

  it("leaves out tracks that can't be played, unless there is nothing else", async () => {
    const search = async (availability: (string[] | undefined)[]) => {
      const refs = availability.map((_, index) => ({ id: String(index), type: "tracks" }));
      stubTidal(() =>
        Response.json({
          data: [{ relationships: { tracks: { data: refs } } }],
          included: refs.map((ref, index) => ({
            ...ref,
            attributes: { title: "Song", availability: availability[index] },
          })),
        })
      );
      return (await searchTidal("song", "track", "DK", 2)).map(({ id }) => id);
    };
    expect(await search([undefined, ["DJ"], ["STREAM"], ["STREAM"], ["STREAM"]])).toEqual(["2", "3"]);
    expect(await search([undefined, undefined])).toEqual(["0", "1"]);
  });

  // Answers like TIDAL: 400 for the whole request when one ISRC is malformed.
  const stubCatalog = (isBroken: (isrcs: string[]) => boolean = () => false) => {
    const asked: string[][] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("oauth2/token")) return Response.json({ access_token: "t", expires_in: 3600 });
      const isrcs = new URL(url).searchParams.get("filter[isrc]")!.split(",");
      asked.push(isrcs);
      if (isBroken(isrcs) || !isrcs.every((isrc) => /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc))) {
        return new Response("", { status: 400 });
      }
      return Response.json({
        data: isrcs.map((isrc) => ({ id: isrc, type: "tracks", attributes: { title: "Song", isrc } })),
      });
    });
    return asked;
  };

  it("finds songs whose ISRC is typed in lower case or with dashes", async () => {
    const asked = stubCatalog();
    const found = await getTidalTracksByIsrcs(["usabc2600001", "US-ABC-26-00002", "US ABC 2600003", "unknown"]);
    expect([...found.keys()]).toEqual(["USABC2600001", "USABC2600002", "USABC2600003"]);
    expect(await getTidalTracksByIsrc("us-abc-26-00001")).toHaveLength(1);
    expect(await getTidalTracksByIsrc("unknown")).toEqual([]);
    expect(asked).toHaveLength(2);
  });

  it("keeps the other batches when one fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubCatalog((isrcs) => isrcs.includes("USABC2600000"));
    const isrcs = Array.from({ length: 45 }, (_, i) => `USABC26${String(i).padStart(5, "0")}`);
    expect((await getTidalTracksByIsrcs(isrcs)).size).toBe(25);
  });

  it("throws when TIDAL is down, so it isn't mistaken for no results", async () => {
    stubTidal(() => new Response("", { status: 500 }));
    await expect(searchTidal("song", "track")).rejects.toThrow("TIDAL API error 500");
  });
});

describe("fetchWithRetry", () => {
  it("waits as long as the service asks, then tries again", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 429, headers: { "Retry-After": "2" } }))
      .mockResolvedValueOnce(new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
    const pending = fetchWithRetry("https://example.com");
    await vi.advanceTimersByTimeAsync(1999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await pending).status).toBe(200);
  });

  it("doesn't repeat a write that may have worked", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => new Response("", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    const write = { method: "POST", body: "{}" };
    expect((await fetchWithRetry("https://example.com", write)).status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const safe = fetchWithRetry("https://example.com", {
      ...write,
      headers: { "Idempotency-Key": "a" },
    });
    await vi.runAllTimersAsync();
    await safe;
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("gives up right away when the wait would be too long", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 429, headers: { "Retry-After": "3600" } }))
    );
    expect((await fetchWithRetry("https://example.com")).status).toBe(429);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
