// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { streamImport } from "../import-client";
import { runImport } from "../import/engine";
import { respondWithImport } from "../import/http";
import {
  ImportError,
  QuotaExceededError,
  type AddResult,
  type FoundTrack,
  type ImportDestination,
  type ImportEvent,
} from "../import/types";

const song = (id: string, name: string, artist = "The Harbour"): FoundTrack => ({
  id,
  name,
  artist,
});

function fakeDestination(overrides: Partial<ImportDestination> = {}) {
  return {
    service: "tidal" as const,
    concurrency: 2,
    minConfidence: 70,
    allowJev: false,
    findByIsrc: vi.fn(async () => null),
    search: vi.fn(async () => []),
    createPlaylist: vi.fn(async () => "playlist-1"),
    addTracks: vi.fn(async (_id: string, ids: string[]) => ({ added: ids }) as AddResult),
    playlistUrl: (id: string) => `https://example.com/${id}`,
    ...overrides,
  } satisfies ImportDestination;
}

const tracks = [
  { name: "Northern Lights", artist: "The Harbour", isrc: "usabc2600001" },
  { name: "Second Song", artist: "The Harbour" },
  { name: "Nowhere To Be Found", artist: "The Harbour" },
];

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("runImport", () => {
  it("adds matches in playlist order and reports the rest", async () => {
    const destination = fakeDestination({
      findByIsrc: vi.fn(async () => song("1", "Northern Lights")),
      search: vi.fn(async (query: string) =>
        query.startsWith("Second") ? [song("2", "Second Song")] : [song("9", "Different", "Other")]
      ),
    });
    const events: ImportEvent[] = [];
    const result = await runImport(destination, { name: "Mix", tracks }, (e) => events.push(e));

    expect(destination.addTracks).toHaveBeenCalledExactlyOnceWith("playlist-1", ["1", "2"]);
    expect(result).toMatchObject({
      total: 3,
      added: 2,
      notFound: 1,
      isrcMatches: 1,
      fuzzyMatches: 1,
      playlistUrl: "https://example.com/playlist-1",
    });
    expect(result.warning).toBeUndefined();
    expect(result.matches.map((match) => match.added)).toEqual([true, true, false]);
    expect(events[0]).toEqual({ event: "init", data: { total: 3 } });
    expect(events.at(-1)).toMatchObject({ event: "progress", data: { current: 3, total: 3 } });
  });

  it("cleans up ISRCs before it uses them, and searches by title without one", async () => {
    const destination = fakeDestination({ search: vi.fn(async () => [song("1", "Northern Lights")]) });
    const [track] = tracks;
    await runImport(destination, { name: "Mix", tracks: [track, { ...track, isrc: "n/a" }] });
    expect(destination.findByIsrc).toHaveBeenCalledExactlyOnceWith({ ...track, isrc: "USABC2600001" });
    expect(destination.addTracks).toHaveBeenCalledWith("playlist-1", ["1", "1"]);
  });

  it("doesn't trust an ISRC that belongs to another artist", async () => {
    const destination = fakeDestination({
      findByIsrc: vi.fn(async () => song("cover", "Northern Lights", "Karaoke Kings")),
      search: vi.fn(async () => [song("1", "Northern Lights")]),
    });
    const result = await runImport(destination, { name: "Mix", tracks: [tracks[0]] });
    expect(destination.addTracks).toHaveBeenCalledWith("playlist-1", ["1"]);
    expect(result.matches[0].matchMethod).toBe("fuzzy");
  });

  it("doesn't leave an empty playlist behind when nothing matches", async () => {
    const destination = fakeDestination();
    await expect(runImport(destination, { name: "Mix", tracks })).rejects.toThrow(
      "None of these songs were found on TIDAL"
    );
    expect(destination.createPlaylist).not.toHaveBeenCalled();
  });

  it("says the service is down instead of claiming the songs don't exist", async () => {
    const destination = fakeDestination({
      search: vi.fn(async () => {
        throw new Error("503");
      }),
    });
    await expect(runImport(destination, { name: "Mix", tracks })).rejects.toMatchObject({
      message: expect.stringContaining("isn't answering"),
      status: 502,
    });
  });

  it("keeps what it added when the daily quota runs out", async () => {
    let searches = 0;
    const destination = fakeDestination({
      service: "youtube",
      concurrency: 1,
      addAsYouGo: true,
      findByIsrc: undefined,
      search: vi.fn(async () => {
        if (++searches > 1) throw new QuotaExceededError();
        return [song("1", "Northern Lights")];
      }),
    });
    const result = await runImport(destination, { name: "Mix", tracks });
    expect(result).toMatchObject({ added: 1, total: 3, quotaExceeded: true });
    expect(result.warning).toContain("daily limit");
    expect(destination.search).toHaveBeenCalledTimes(2);
  });

  it("creates nothing once the visitor has left", async () => {
    const abort = new AbortController();
    const destination = fakeDestination({
      search: vi.fn(async () => {
        abort.abort();
        return [song("1", "Northern Lights")];
      }),
    });
    await expect(
      runImport(destination, { name: "Mix", tracks }, undefined, abort.signal)
    ).rejects.toThrow();
    expect(destination.createPlaylist).not.toHaveBeenCalled();
  });
});

describe("songs the service turns down", () => {
  const findAll = vi.fn(async (query: string) => [song(query[0], query.replace(" The Harbour", ""))]);

  it.each([true, false])("are reported as not added (addAsYouGo: %s)", async (addAsYouGo) => {
    const destination = fakeDestination({
      addAsYouGo,
      concurrency: 1,
      search: findAll,
      addTracks: vi.fn(async (_id: string, ids: string[]) => ({
        added: ids.filter((id) => id !== "S"),
        error: ids.includes("S") ? "blocked" : undefined,
      })),
    });
    const events: ImportEvent[] = [];
    const result = await runImport(destination, { name: "Mix", tracks }, (e) => events.push(e));
    expect(result).toMatchObject({ added: 2, notFound: 1, fuzzyMatches: 2 });
    expect(result.warning).toContain("didn't accept 1 of the matched songs (blocked)");
    expect(result.matches.map(({ added, rejected }) => [added, rejected])).toEqual([
      [true, undefined],
      [false, true],
      [true, undefined],
    ]);
    expect(result.matches[1].matchConfidence).toBe(100);
    if (addAsYouGo) expect(events[2]).toMatchObject({ data: { track: { status: "rejected" } } });
  });

  it.each([true, false])("fail the import when it is all of them (%s)", async (addAsYouGo) => {
    const destination = fakeDestination({
      addAsYouGo,
      concurrency: 1,
      search: findAll,
      addTracks: vi.fn(async () => ({ added: [], error: "blocked" })),
    });
    await expect(runImport(destination, { name: "Mix", tracks })).rejects.toThrow(
      "didn't accept any songs (blocked)"
    );
    expect(destination.createPlaylist).toHaveBeenCalledOnce();
  });

  it("counts each copy of a repeated song", async () => {
    const destination = fakeDestination({
      search: findAll,
      addTracks: vi.fn(async () => ({ added: ["S"] })),
    });
    const result = await runImport(destination, { name: "Mix", tracks: [tracks[1], tracks[1]] });
    expect(result.matches.map((match) => match.added)).toEqual([true, false]);
  });
});

describe("cancelling an import that adds as it goes", () => {
  const cancelIn = async (step: "search" | "createPlaylist") => {
    const abort = new AbortController();
    const destination = fakeDestination({
      addAsYouGo: true,
      concurrency: 1,
      search: vi.fn(async () => {
        if (step === "search") abort.abort();
        return [song("1", "Northern Lights")];
      }),
      createPlaylist: vi.fn(async () => {
        abort.abort();
        return "playlist-1";
      }),
    });
    await expect(
      runImport(destination, { name: "Mix", tracks }, undefined, abort.signal)
    ).rejects.toThrow();
    expect(destination.search).toHaveBeenCalledOnce();
    expect(destination.addTracks).not.toHaveBeenCalled();
    return destination;
  };

  it("creates no playlist when the visitor leaves during a search", async () => {
    expect((await cancelIn("search")).createPlaylist).not.toHaveBeenCalled();
  });

  it("adds nothing when the visitor leaves while the playlist is made", async () => {
    await cancelIn("createPlaylist");
  });
});

describe("streaming an import to the browser", () => {
  /** Connects the browser's reader to the server's stream. */
  const connect = (destination: ImportDestination) =>
    vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
      respondWithImport(new Request(new URL(url, "https://music.test"), init), destination, {
        name: "Mix",
        tracks,
      })
    );

  it("delivers progress and then the result", async () => {
    connect(fakeDestination({ findByIsrc: vi.fn(async () => song("1", "Northern Lights")) }));
    const progress: number[] = [];
    const result = await streamImport("/api/tidal/import", {}, ({ current }) =>
      progress.push(current)
    );
    expect(progress).toEqual([0, 1, 2, 3]);
    expect(result).toMatchObject({ service: "tidal", added: 1, playlistId: "playlist-1" });
  });

  it("rejects with the service's explanation", async () => {
    connect(
      fakeDestination({
        findByIsrc: vi.fn(async () => song("1", "Northern Lights")),
        createPlaylist: vi.fn(async () => {
          throw new ImportError("TIDAL couldn't create the playlist: 403", 502);
        }),
      })
    );
    await expect(streamImport("/api/tidal/import", {}, () => {})).rejects.toThrow(
      "TIDAL couldn't create the playlist: 403"
    );
  });

  it("notices when the connection ends without a result", async () => {
    vi.stubGlobal("fetch", async () => new Response('event: init\ndata: {"total":3}\n\n'));
    await expect(streamImport("/api/tidal/import", {}, () => {})).rejects.toThrow(
      "connection was lost"
    );
  });
});
