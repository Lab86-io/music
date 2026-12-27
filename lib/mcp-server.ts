import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { linkPageUrl, readMusicUrl, sharePlaylist } from "@/lib/convert-url";
import { convertMusicLink, LinkConversionError } from "@/lib/link-converter";
import { searchSongs } from "@/lib/search-songs";
import { SITE_URL } from "@/lib/seo";
import { ShareError } from "@/lib/share";

const SERVICE_IDS = ["spotify", "apple", "deezer", "tidal", "youtube", "amazon"] as const;

const urlInput = z
  .url()
  .max(2048)
  .describe("A public link from Spotify, Apple Music, Deezer, TIDAL, or YouTube Music");

const linkOutput = z.object({
  title: z.string(),
  artist: z.string(),
  type: z.enum(["track", "album", "artist"]),
  matches: z.array(
    z.object({
      service: z.enum(SERVICE_IDS),
      url: z.string(),
      kind: z.enum(["direct", "search"]).describe("search = a search page, not an exact match"),
      confidence: z.number().optional().describe("0 to 100, for direct matches"),
    })
  ),
  pageUrl: z.string().describe("One page that lists every service. Good to share."),
});

const playlistOutput = z.object({
  playlistName: z.string(),
  trackCount: z.number(),
  shareUrl: z.string(),
  expiresInHours: z.number(),
});

const searchOutput = z.object({
  songs: z.array(
    z.object({ title: z.string(), artist: z.string(), album: z.string().optional(), url: z.string() })
  ),
});

function success<T extends Record<string, unknown>>(data: T) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

/** Give the agent our own messages. Keep the details of other errors in the server log. */
function failure(error: unknown) {
  const isOurs = error instanceof ShareError || error instanceof LinkConversionError;
  if (!isOurs) console.error("MCP tool error:", error);
  const text = isOurs
    ? error.message
    : "The music service did not answer. Try again later.";
  return { content: [{ type: "text" as const, text }], isError: true };
}

/** The tools that AI assistants get at /mcp. No tool can touch a person's music account. */
export function createMusicMcpServer(): McpServer {
  const server = new McpServer(
    { name: "lab86-music", title: "Lab86 Music", version: "1.0.0", websiteUrl: SITE_URL },
    {
      instructions:
        "Converts music links between Spotify, Apple Music, Deezer, TIDAL, YouTube Music, and Amazon Music. For a song, album, or artist link, use convert_music_link. For a playlist link, use share_playlist. If the user gives only a song name, use search_songs first, then convert the URL it returns.",
    }
  );

  server.registerTool(
    "convert_music_link",
    {
      title: "Convert a music link",
      description:
        "Convert a song, album, or artist link to the same item on other music services. Returns a link for each service and one page that lists them all. For playlists, use share_playlist.",
      inputSchema: z.object({
        url: urlInput,
        to: z.enum(SERVICE_IDS).optional().describe("Return only this service. Omit for all."),
      }),
      outputSchema: linkOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    },
    async ({ url, to }) => {
      try {
        const parsed = await readMusicUrl(url);
        if (parsed.type === "playlist") {
          throw new ShareError("This is a playlist link. Use the share_playlist tool.", 400);
        }
        const result = await convertMusicLink(parsed);
        return success({
          title: result.source.title,
          artist: result.source.artist,
          type: result.type,
          matches: result.links
            .filter((link) => !to || link.service === to)
            .map(({ service, url, kind, confidence }) => ({ service, url, kind, confidence })),
          pageUrl: linkPageUrl(parsed, SITE_URL),
        });
      } catch (error) {
        return failure(error);
      }
    }
  );

  server.registerTool(
    "share_playlist",
    {
      title: "Make a playlist transfer page",
      description:
        "Make a page from a public playlist link. The user opens the page, signs in to their own music service, and imports the playlist. The page expires after 48 hours. Spotify imports work only for accounts that Lab86 approved. This tool does not add songs to an account itself, so give the user the shareUrl.",
      inputSchema: z.object({ url: urlInput }),
      outputSchema: playlistOutput,
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    async ({ url }) => {
      try {
        const parsed = await readMusicUrl(url);
        if (parsed.type !== "playlist") {
          throw new ShareError("This is not a playlist link. Use the convert_music_link tool.", 400);
        }
        const { playlistName, trackCount, shareUrl } = await sharePlaylist(parsed, SITE_URL);
        return success({ playlistName, trackCount, shareUrl, expiresInHours: 48 });
      } catch (error) {
        return failure(error);
      }
    }
  );

  server.registerTool(
    "search_songs",
    {
      title: "Search for a song",
      description:
        "Find a song by name, artist, or both. Returns up to five songs with links that convert_music_link accepts.",
      inputSchema: z.object({ query: z.string().trim().min(1).max(200) }),
      outputSchema: searchOutput,
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    },
    async ({ query }) => {
      try {
        const songs = await searchSongs(query);
        return success({
          songs: songs.map(({ title, artist, album, url }) => ({ title, artist, album, url })),
        });
      } catch (error) {
        return failure(error);
      }
    }
  );

  return server;
}
