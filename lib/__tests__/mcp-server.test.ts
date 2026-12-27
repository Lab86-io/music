import { beforeEach, describe, expect, it, vi } from "vitest";

const convertMusicLink = vi.hoisted(() => vi.fn());
const createShare = vi.hoisted(() => vi.fn());
const recordUniversalLink = vi.hoisted(() => vi.fn());
const resolveDeezerShortLink = vi.hoisted(() => vi.fn());
const searchSongs = vi.hoisted(() => vi.fn());
vi.mock("@/lib/link-converter", () => ({
  convertMusicLink,
  LinkConversionError: class LinkConversionError extends Error {},
}));
vi.mock("@/lib/universal-links", () => ({ recordUniversalLink }));
vi.mock("@/lib/deezer", () => ({ resolveDeezerShortLink }));
vi.mock("@/lib/search-songs", () => ({ searchSongs }));
vi.mock("@/lib/share", () => ({
  ShareError: class ShareError extends Error {},
  createShareFromParsedUrl: createShare,
}));

import { GET, POST } from "@/app/mcp/route";
import { LinkConversionError } from "@/lib/link-converter";
import { ShareError } from "@/lib/share";

async function rpc(method: string, params: object = {}) {
  const response = await POST(
    new Request("https://music.lab86.io/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    })
  );
  const text = await response.text();
  const data = text.startsWith("{") ? text : text.match(/^data: (\{.*)$/m)![1];
  return JSON.parse(data).result;
}

const call = (name: string, args: object) => rpc("tools/call", { name, arguments: args });

const SONG = "https://open.spotify.com/track/abc";
const PLAYLIST = "https://open.spotify.com/playlist/abc";

describe("MCP server", () => {
  beforeEach(() => vi.resetAllMocks());

  it("lists the tools", async () => {
    const { tools } = await rpc("tools/list");
    expect(tools.map((tool: { name: string }) => tool.name).sort()).toEqual([
      "convert_music_link",
      "search_songs",
      "share_playlist",
    ]);
  });

  it("states what each tool does to data, as the app directories require", async () => {
    const { tools } = await rpc("tools/list");
    for (const tool of tools) {
      expect(tool.title).toBeTruthy();
      expect(tool.annotations).toEqual({
        readOnlyHint: tool.name !== "share_playlist",
        destructiveHint: false,
        openWorldHint: true,
      });
    }
  });

  it("converts a link and keeps only the service the agent asks for", async () => {
    convertMusicLink.mockResolvedValue({
      type: "track",
      source: { title: "Song", artist: "Artist" },
      links: [
        { service: "apple", url: "https://music.apple.com/1", kind: "direct", confidence: 100 },
        { service: "amazon", url: "https://music.amazon.com/s", kind: "search" },
      ],
    });
    const all = await call("convert_music_link", { url: SONG });
    expect(all.structuredContent.matches).toHaveLength(2);
    const one = await call("convert_music_link", { url: SONG, to: "apple" });
    expect(one.structuredContent).toMatchObject({
      title: "Song",
      matches: [{ service: "apple", confidence: 100 }],
      pageUrl: "https://music.lab86.io/link/spotify/track/abc",
    });
    // The tool says that it is read-only, so it must not write a record.
    expect(recordUniversalLink).not.toHaveBeenCalled();
  });

  it("does not make a share page when the wrong tool gets a playlist", async () => {
    resolveDeezerShortLink.mockResolvedValue("https://www.deezer.com/playlist/123");
    for (const url of [PLAYLIST, "https://link.deezer.com/s/abc"]) {
      const result = await call("convert_music_link", { url });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain("share_playlist");
    }
    expect(createShare).not.toHaveBeenCalled();
  });

  it("makes a playlist transfer page", async () => {
    createShare.mockResolvedValue({
      playlistName: "Mix",
      trackCount: 3,
      shareUrl: "https://music.lab86.io/share/x",
    });
    const result = await call("share_playlist", { url: PLAYLIST });
    expect(result.structuredContent).toEqual({
      playlistName: "Mix",
      trackCount: 3,
      shareUrl: "https://music.lab86.io/share/x",
      expiresInHours: 48,
    });
  });

  it("shows our messages but not internal errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    createShare.mockRejectedValueOnce(new ShareError("Make sure it's public.", 403));
    expect((await call("share_playlist", { url: PLAYLIST })).content[0].text).toBe("Make sure it's public.");
    convertMusicLink.mockRejectedValueOnce(new LinkConversionError("Couldn't find that track.", 404));
    expect((await call("convert_music_link", { url: SONG })).content[0].text).toBe("Couldn't find that track.");
    searchSongs.mockRejectedValueOnce(new Error("secret token 123"));
    const failed = await call("search_songs", { query: "song" });
    expect(failed.isError).toBe(true);
    expect(JSON.stringify(failed)).not.toContain("secret");
  });

  it("sends a browser to the instructions", async () => {
    const response = await GET(
      new Request("https://music.lab86.io/mcp", { headers: { Accept: "text/html" } })
    );
    expect(response.headers.get("location")).toBe("https://music.lab86.io/mcp-server");
  });
});
