// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

const { openDestination, respondWithImport, rows } = vi.hoisted(() => ({
  openDestination: vi.fn(),
  respondWithImport: vi.fn(),
  rows: [] as unknown[],
}));
vi.mock("@/lib/db", () => ({
  db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => rows }) }) }) },
  sharedPlaylists: {},
}));
vi.mock("@/lib/import/destinations", () => ({ openDestination }));
vi.mock("@/lib/import/http", async (original) => ({
  ...(await original<object>()),
  respondWithImport,
}));

import { POST } from "@/app/api/share/[id]/route";
import { getDeezerPlaylist } from "../deezer";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("importing a shared playlist", () => {
  it.each([
    ["youtube", false],
    ["spotify", true],
  ])("from %s lets the AI reviewer see it: %s", async (sourceService, allowed) => {
    rows.splice(0, 1, { sourceService, playlistName: "Mix", tracks: "[]" });
    openDestination.mockResolvedValue({ allowJev: true });
    respondWithImport.mockResolvedValue(new Response());
    await POST(
      new Request("https://music.test", {
        method: "POST",
        body: JSON.stringify({ targetService: "deezer" }),
      }),
      { params: Promise.resolve({ id: "share" }) }
    );
    expect(respondWithImport.mock.lastCall?.[1]).toEqual({ allowJev: allowed });
  });
});

describe("reading a long Deezer playlist", () => {
  it("fails instead of leaving a gap", async () => {
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(
        url.includes("index=400")
          ? { error: { code: 800, message: "no data" } }
          : { id: 1, title: "Long", nb_tracks: 1000, tracks: { data: [] }, data: [] }
      )
    );
    await expect(getDeezerPlaylist("1")).rejects.toThrow("missing songs from 400");
  });
});
