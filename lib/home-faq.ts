import type { FaqItem } from "@/lib/seo";
import { SPOTIFY_IMPORT_LIMIT } from "@/lib/transfer-guides";

/** Shown on the home page and in llms.txt. */
export const HOME_FAQ: FaqItem[] = [
  {
    question: "Is Lab86 Music free?",
    answer:
      "Yes. Lab86 Music is completely free. It has no ads, no paid plan, and no trial period.",
  },
  {
    question: "Do I need an account?",
    answer:
      "No. Lab86 Music has no user accounts. Paste a link and you get the match. To import a playlist into your library, you sign in to your own music service, not to Lab86.",
  },
  {
    question: "Which music services can I use?",
    answer:
      "Spotify, Apple Music, Deezer, TIDAL, and YouTube Music work in every direction. Amazon Music has no public catalog API, so you get a search link for that service.",
  },
  {
    question: "Can I convert a full playlist?",
    answer:
      `Yes. Paste a public playlist link to get a share page. The page stays available for 48 hours. A person who opens it can import the playlist into Apple Music, TIDAL, YouTube Music, Deezer, or Spotify. ${SPOTIFY_IMPORT_LIMIT}`,
  },
  {
    question: "How does it find the correct song?",
    answer:
      "It compares the ISRC first. The ISRC is the ID that each recording gets at release. If a service does not give an ISRC, it compares the title, artist, and album, and shows how sure the match is.",
  },
  {
    question: "Can an AI agent use it?",
    answer:
      "Yes. Lab86 Music has a free MCP server at music.lab86.io/mcp. Claude and other AI agents can use it to convert links and make playlist transfer pages for you.",
  },
  {
    question: "Are there limits?",
    answer:
      "Lab86 Music sets no track limit. The YouTube API has a daily quota of approximately 60 added tracks for all visitors together. A long playlist import into YouTube Music can thus take more than one day.",
  },
];
