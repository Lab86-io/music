/** The services Lab86 Music can sign in to, read from or write to. */
export const PLAYLIST_SERVICES = ["spotify", "apple", "tidal", "youtube", "deezer"] as const;
export type PlaylistService = (typeof PLAYLIST_SERVICES)[number];

/** Services whose own playlists can be listed on the dashboard. */
export const LIBRARY_SERVICES = ["spotify", "apple", "youtube", "deezer"] as const;
export type LibraryService = (typeof LIBRARY_SERVICES)[number];

export const SERVICE_NAME: Record<PlaylistService, string> = {
  spotify: "Spotify",
  apple: "Apple Music",
  tidal: "TIDAL",
  youtube: "YouTube Music",
  deezer: "Deezer",
};

export function isPlaylistService(value: unknown): value is PlaylistService {
  return PLAYLIST_SERVICES.includes(value as PlaylistService);
}

export function isLibraryService(value: unknown): value is LibraryService {
  return LIBRARY_SERVICES.includes(value as LibraryService);
}

/** A playlist in a signed-in user's library, in one shape for every service. */
export interface LibraryPlaylist {
  id: string;
  service: LibraryService;
  name: string;
  description?: string;
  image?: string;
  trackCount?: number;
}
