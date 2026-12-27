import type { MusicService } from "@/lib/url-parser";

/** How to get a playlist link that this converter can read. */
export const PLAYLIST_LINK_STEP: Partial<Record<MusicService, string>> = {
  spotify: "In Spotify, make the playlist public. Then select Share and copy the playlist link. Playlists that Spotify made do not work.",
  apple:
    "In Apple Music, turn on \"Share on Web and in Search\" for the playlist. Then copy the playlist link.",
  deezer: "In Deezer, make the playlist public. Then select Share and copy the playlist link.",
  tidal: "In TIDAL, make the playlist public. Then select Share and copy the playlist link.",
  youtube:
    "In YouTube Music, set the playlist to Public. Then select Share and copy the playlist link.",
};

/** Spotify lets an app in development mode connect only the accounts on its list. */
export const SPOTIFY_IMPORT_LIMIT =
  "Spotify lets only approved accounts connect to this site. If your account cannot connect, use the import tool in the Spotify mobile app.";

/** The import tool that each service offers. Checked against the linked help pages on 2026-12-26. */
export const BUILT_IN_IMPORT: Partial<
  Record<MusicService, { description: string; helpUrl: string }>
> = {
  spotify: {
    description:
      "The Spotify mobile app has an import tool that uses Tune My Music. In Your Library, select \"Import your music from other apps\".",
    helpUrl: "https://support.spotify.com/us/article/importing-your-playlists-to-spotify/",
  },
  apple: {
    description:
      "Apple Music has a transfer tool for subscribers. In the settings for Music, select \"Transfer Music from Other Music Services\".",
    helpUrl: "https://support.apple.com/en-us/118249",
  },
  deezer: {
    description:
      "Deezer has an import tool that uses Tune My Music. In the Music settings, select \"Import my music\".",
    helpUrl:
      "https://support.deezer.com/hc/en-gb/articles/360020762638-Transfer-Music-To-Deezer-From-Another-Service",
  },
  tidal: {
    description: "TIDAL has a help page that shows how to import playlists.",
    helpUrl: "https://support.tidal.com/hc/en-us/articles/360004689717-Import-playlists",
  },
  youtube: {
    description:
      "The YouTube Music app has a transfer option. In Settings, open \"Privacy & data\" and select \"Transfer playlists from other apps\".",
    helpUrl: "https://support.google.com/youtubemusic/answer/14729358",
  },
};
