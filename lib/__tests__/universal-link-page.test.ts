import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getTidalTrack: vi.fn(),
  searchSpotifyCatalog: vi.fn(),
  getStoredUniversalLink: vi.fn(),
  recordUniversalLink: vi.fn(),
  setUniversalLinkRemoved: vi.fn(),
  getRelatedLinks: vi.fn(),
}));

// Run the cached functions directly, and note what would have been cached.
const cached = vi.hoisted(() => [] as unknown[]);
vi.mock("next/cache", () => ({
  unstable_cache:
    <A extends unknown[], R>(fn: (...args: A) => Promise<R>) =>
    async (...args: A) => {
      const value = await fn(...args);
      cached.push(value);
      return value;
    },
}));
vi.mock("@/lib/universal-links", () => ({
  getStoredUniversalLink: mocks.getStoredUniversalLink,
  recordUniversalLink: mocks.recordUniversalLink,
  setUniversalLinkRemoved: mocks.setUniversalLinkRemoved,
  getRelatedLinks: mocks.getRelatedLinks,
}));
vi.mock("../tidal", async (original) => ({
  ...(await original<typeof import("../tidal")>()),
  getTidalTrack: mocks.getTidalTrack,
}));
vi.mock("../spotify", () => ({ searchSpotifyCatalog: mocks.searchSpotifyCatalog }));
vi.mock("../apple-music", () => ({
  getCachedAppleMusicToken: async () => "token",
  searchAppleMusicCatalog: async () => [],
  getAppleMusicSongsByIsrc: async () => [],
}));
vi.mock("../deezer", () => ({
  searchDeezerTracks: async () => [],
  getDeezerTrackByIsrc: async () => null,
}));
vi.mock("../youtube", async (original) => ({
  ...(await original<typeof import("../youtube")>()),
  searchYouTubeMusicCandidates: async () => [],
}));

import { loadConversion, loadRelatedLinks } from "@/app/link/[service]/[type]/[id]/conversion";

const params = { service: "tidal", type: "track", id: "551400834" };
const stored = { title: "Here Comes the Good", artist: "Ondusk", artworkUrl: "https://tidal/old.jpg" };
const spotifyTrack = (name: string, artist: string) => ({
  id: "sp1",
  name,
  artists: [{ name: artist }],
  album: { name, images: [{ url: "https://spotify/cover.jpg" }] },
  external_urls: { spotify: "https://open.spotify.com/track/sp1" },
});

beforeEach(() => {
  vi.resetAllMocks();
  cached.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.recordUniversalLink.mockResolvedValue(undefined);
  mocks.setUniversalLinkRemoved.mockResolvedValue(undefined);
  mocks.getStoredUniversalLink.mockResolvedValue(stored);
  mocks.searchSpotifyCatalog.mockResolvedValue([spotifyTrack(stored.title, stored.artist)]);
});

describe("a song page", () => {
  it("shows the song from its own service and saves it", async () => {
    mocks.getTidalTrack.mockResolvedValue({
      id: params.id, type: "track", title: stored.title, artist: stored.artist, url: "https://tidal.com/t",
    });
    const result = await loadConversion(params);
    expect(result?.sourceGone).toBeUndefined();
    expect(result?.source.url).toBe("https://tidal.com/t");
    expect(mocks.recordUniversalLink).toHaveBeenCalledOnce();
    expect(mocks.getStoredUniversalLink).not.toHaveBeenCalled();
  });

  it("stays up when the service removes the song and another one has it", async () => {
    mocks.getTidalTrack.mockResolvedValue(null);
    const result = await loadConversion(params);
    expect(result).toMatchObject({
      sourceGone: true,
      source: { title: stored.title, artist: stored.artist, artworkUrl: "https://spotify/cover.jpg" },
      primary: { service: "spotify", url: "https://open.spotify.com/track/sp1" },
    });
    expect(mocks.recordUniversalLink).not.toHaveBeenCalled();
    expect(mocks.setUniversalLinkRemoved).toHaveBeenCalledWith("tidal", "track", params.id, null);
  });

  it("is missing, and leaves the sitemap, when the song is removed and no service has it", async () => {
    mocks.getTidalTrack.mockResolvedValue(null);
    mocks.searchSpotifyCatalog.mockResolvedValue([]);
    expect(await loadConversion(params)).toBeNull();
    expect(mocks.setUniversalLinkRemoved).toHaveBeenCalledWith("tidal", "track", params.id, expect.any(Date));
  });

  it("fails instead of dropping a removed song while the service that has it is down", async () => {
    mocks.getTidalTrack.mockResolvedValue(null);
    mocks.searchSpotifyCatalog.mockRejectedValue(new Error("503"));
    await expect(loadConversion(params)).rejects.toThrow("Can't tell");
    expect(mocks.setUniversalLinkRemoved).not.toHaveBeenCalled();
  });

  it("does not swap a removed song for a different one by the same artist", async () => {
    mocks.getTidalTrack.mockResolvedValue(null);
    mocks.searchSpotifyCatalog.mockResolvedValue([spotifyTrack("Midnight Train", stored.artist)]);
    expect(await loadConversion(params)).toBeNull();
  });

  it("is missing when we never saw the song", async () => {
    mocks.getTidalTrack.mockResolvedValue(null);
    mocks.getStoredUniversalLink.mockResolvedValue(null);
    expect(await loadConversion(params)).toBeNull();
  });

  // The ID has 400 in it, which used to read as "bad request, so no such song".
  const busy = new Error(`TIDAL API error 429 for /tracks/${params.id}`);

  it("uses the saved song while the service is busy, with its original link", async () => {
    mocks.getTidalTrack.mockRejectedValue(busy);
    const result = await loadConversion(params);
    expect(result?.sourceGone).toBeUndefined();
    expect(result?.source).toMatchObject({
      title: stored.title,
      url: `https://tidal.com/browse/track/${params.id}`,
    });
    expect(cached).not.toContain(null);
    // Another service has it, so the page belongs in the sitemap either way.
    expect(mocks.setUniversalLinkRemoved).toHaveBeenCalledWith("tidal", "track", params.id, null);
  });

  it("still uses the saved song when the other services are down too, but doesn't cache that", async () => {
    mocks.getTidalTrack.mockRejectedValue(busy);
    mocks.searchSpotifyCatalog.mockRejectedValue(new Error("503"));
    const result = await loadConversion(params);
    expect(result?.source.title).toBe(stored.title);
    expect(result?.sourceGone).toBeUndefined();
    expect(cached).toEqual([]);
    expect(mocks.setUniversalLinkRemoved).not.toHaveBeenCalled();
  });

  it("fails instead of reporting a missing song when it can't tell", async () => {
    mocks.getTidalTrack.mockRejectedValue(busy);
    mocks.getStoredUniversalLink.mockResolvedValue(null);
    await expect(loadConversion(params)).rejects.toThrow("isn't answering");
  });
});

describe("invalid links", () => {
  it.each([
    { service: "napster" },
    { service: "toString" },
    { id: "abc" },
    { service: "spotify", id: "short" },
    { service: "youtube", type: "album", id: "dQw4w9WgXcQ" },
  ])("are missing without asking any service: %o", async (change) => {
    expect(await loadConversion({ ...params, ...change })).toBeNull();
    expect(mocks.getTidalTrack).not.toHaveBeenCalled();
    expect(mocks.getStoredUniversalLink).not.toHaveBeenCalled();
  });
});

describe("related songs", () => {
  it("never take the page down", async () => {
    mocks.getRelatedLinks.mockRejectedValue(new Error("database down"));
    expect(await loadRelatedLinks(params, stored)).toEqual([]);
  });
});
