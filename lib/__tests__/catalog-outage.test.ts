import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getAppleMusicAlbumDetails,
  getAppleMusicArtistDetails,
  getAppleMusicSongDetails,
} from "../apple-music";
import { getYouTubeVideoInfo } from "../youtube";

const answer = (status: number) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status })));

afterEach(() => vi.unstubAllGlobals());

describe.each([
  ["Apple Music song", () => getAppleMusicSongDetails("token", "1")],
  ["Apple Music album", () => getAppleMusicAlbumDetails("token", "1")],
  ["Apple Music artist", () => getAppleMusicArtistDetails("token", "1")],
  ["YouTube video", () => getYouTubeVideoInfo("abc123")],
])("%s lookup", (_name, lookup) => {
  it("gives null for an item that doesn't exist", async () => {
    answer(404);
    expect(await lookup()).toBeNull();
  });

  it("throws during an outage", async () => {
    answer(500);
    await expect(lookup()).rejects.toThrow();
  });
});
