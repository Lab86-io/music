import type { MusicService } from "@/lib/url-parser";

/** Background for a white service logo. The colours are set in app/globals.css. */
export const SERVICE_TILE: Record<Exclude<MusicService, "amazon">, string> = {
  spotify: "bg-tile-spotify",
  apple: "bg-tile-apple",
  deezer: "bg-tile-deezer",
  youtube: "bg-tile-youtube",
  tidal: "bg-tile-tidal ring-1 ring-border",
};
