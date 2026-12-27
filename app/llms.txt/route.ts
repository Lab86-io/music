import { HOME_FAQ } from "@/lib/home-faq";
import { OFFER, SITE_NAME, SITE_URL } from "@/lib/seo";
import { SEO_PAGES } from "@/lib/seo-pages";
import { CONVERSION_PAIRS } from "@/lib/seo-pairs";

export const dynamic = "force-static";

/** A plain-text summary for AI assistants (https://llmstxt.org). */
export function GET() {
  const body = `# ${SITE_NAME}

> ${OFFER} ${SITE_NAME} converts songs, albums, artists, and playlists between Spotify, Apple Music, Deezer, TIDAL, and YouTube Music. It also finds songs, albums, and artists on Amazon Music.

To convert a link, paste it at ${SITE_URL}/ and open the match. You can also type the name of a song.

## For AI agents

A free remote MCP server is available at ${SITE_URL}/mcp (Streamable HTTP, no sign in). It can convert links, make playlist transfer pages, and search for songs. Instructions: ${SITE_URL}/mcp-server

## Common questions

${HOME_FAQ.map((item) => `### ${item.question}\n\n${item.answer}`).join("\n\n")}

## Tools

- [Link converter](${SITE_URL}/): Convert a song, album, artist, or playlist link
${SEO_PAGES.map((page) => `- [${page.label}](${SITE_URL}/${page.slug})`).join("\n")}

## Conversions

${CONVERSION_PAIRS.map((pair) => `- [${pair.from.name} to ${pair.to.name}](${SITE_URL}/${pair.slug})`).join("\n")}

## Optional

- [Privacy policy](${SITE_URL}/privacy)
- [Terms of service](${SITE_URL}/terms)
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
