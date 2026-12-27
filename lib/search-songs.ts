import { mapSpotifyTrackMeta } from "@/lib/link-converter";
import { searchSpotifyCatalog } from "@/lib/spotify";

/** Find songs by name. Each result has a Spotify link that the converter can use. */
export async function searchSongs(query: string) {
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  const items = (await searchSpotifyCatalog(query, "track", 5)) as any[];
  return items.filter(Boolean).map((track) => {
    const { title, artist, album, artworkUrl, url } = mapSpotifyTrackMeta(track);
    return { title, artist, album, artworkUrl, url };
  });
}
