import type { Metadata } from "next";
import { Text } from "@astryxdesign/core/Text";
import { SeoLanding, SeoSection } from "@/components/seo-landing";
import { OFFER, pageMetadata, SITE_URL, type FaqItem } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Music MCP Server: Free, No Account, No Ads",
  description: `${OFFER} An MCP server that lets Claude and other AI agents convert Spotify, Apple Music, Deezer, TIDAL, and YouTube Music links.`,
  path: "/mcp-server",
});

const ENDPOINT = `${SITE_URL}/mcp`;

const FAQ: FaqItem[] = [
  {
    question: "What is the address of the MCP server?",
    answer: `The address is ${ENDPOINT}. It is a remote server that uses Streamable HTTP. You do not install anything.`,
  },
  {
    question: "Do I need an account or an API key?",
    answer:
      "No. The server is completely free and needs no account, no API key, and no sign in.",
  },
  {
    question: "Can an AI agent move a playlist for me?",
    answer:
      "It can do most of the work. The agent gives you a transfer page for the playlist. You open the page, sign in to your own music service, and start the import. The agent never gets access to your music account.",
  },
  {
    question: "Which music services does it support?",
    answer:
      "It reads links from Spotify, Apple Music, Deezer, TIDAL, and YouTube Music, and finds matches on all of them. For Amazon Music it gives a search link, because Amazon has no public catalog API.",
  },
];

function Code({ children }: { children: string }) {
  return (
    <code className="block overflow-x-auto whitespace-pre rounded-lg border border-border bg-card px-4 py-3 text-xs text-primary">
      {children}
    </code>
  );
}

export default function McpServerPage() {
  return (
    <SeoLanding
      slug="mcp-server"
      h1="Let your AI convert music links"
      sub={`Connect Claude or a different AI agent to this converter. ${OFFER}`}
      faq={FAQ}
    >
      <SeoSection heading="Connect it">
        <Text as="p">In an app that supports remote MCP servers, add a server with this address:</Text>
        <Code>{ENDPOINT}</Code>
        <Text as="p">In Claude Code, run this command:</Text>
        <Code>{`claude mcp add --transport http lab86-music ${ENDPOINT}`}</Code>
        <Text as="p">In an app that uses a JSON file, add this server:</Text>
        <Code>{JSON.stringify({ mcpServers: { "lab86-music": { type: "http", url: ENDPOINT } } }, null, 2)}</Code>
      </SeoSection>
      <SeoSection heading="Then ask">
        <Text as="p">&ldquo;Give me the Apple Music link for this Spotify song.&rdquo;</Text>
        <Text as="p">&ldquo;Find this album on every service, and give me one link to share.&rdquo;</Text>
        <Text as="p">&ldquo;Help me move this Spotify playlist to TIDAL.&rdquo;</Text>
      </SeoSection>
      <SeoSection heading="The tools">
        <Text as="p">
          <Text className="font-medium text-primary">convert_music_link</Text> finds a song, album,
          or artist on the other services.
        </Text>
        <Text as="p">
          <Text className="font-medium text-primary">share_playlist</Text> makes a transfer page
          from a public playlist. The page stays available for 48 hours.
        </Text>
        <Text as="p">
          <Text className="font-medium text-primary">search_songs</Text> finds a song by its name.
        </Text>
      </SeoSection>
    </SeoLanding>
  );
}
