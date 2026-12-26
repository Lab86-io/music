import {
  addTracksToAppleMusicPlaylist,
  createAppleMusicPlaylist,
  getAppleMusicSongsByIsrc,
  getAppleMusicStorefront,
  getCachedAppleMusicToken,
  searchAppleMusicCatalog,
  type AppleMusicCatalogItem,
} from "../apple-music";
import { getDeezerTrackByIsrc, searchDeezerTracks, type DeezerTrack } from "../deezer";
import {
  addSongsToDeezerPlaylist,
  createDeezerPlaylist,
  deezerPlaylistUrl,
  readDeezerArl,
  validateArl,
} from "../deezer-arl";
import type { PlaylistService } from "../services";
import {
  addTracksToSpotifyPlaylist,
  createSpotifyPlaylist,
  searchSpotifyTracks,
} from "../spotify";
import { readSpotifySession } from "../spotify-session";
import {
  getTidalTracksByIsrc,
  getTidalTracksByIsrcs,
  isPreferredTidalRelease,
  pickTidalRelease,
  searchTidal,
  type TidalItem,
} from "../tidal";
import {
  addTracksToTidalPlaylist,
  createTidalPlaylist,
  readTidalSession,
  tidalPlaylistUrl,
} from "../tidal-auth";
import { parseYouTubeTitle, youtubeMusicPlaylistUrl } from "../youtube";
import {
  addVideoToPlaylist,
  createYouTubePlaylist,
  readYouTubeSession,
  searchYouTubeVideos,
} from "../youtube-oauth";
import {
  ImportError,
  QuotaExceededError,
  type AddResult,
  type FoundTrack,
  type ImportDestination,
  type ImportTrack,
} from "./types";

const MIN_CONFIDENCE = 70;

/**
 * Add tracks in order, a batch at a time. When a batch fails, stop there and
 * report what is already in the playlist.
 */
async function addInBatches(
  trackIds: string[],
  size: number,
  add: (batch: string[]) => Promise<unknown>
): Promise<AddResult> {
  const added: string[] = [];
  for (let i = 0; i < trackIds.length; i += size) {
    const batch = trackIds.slice(i, i + size);
    try {
      await add(batch);
    } catch (error) {
      console.error("Adding songs failed:", error);
      return {
        added,
        error: error instanceof ImportError ? error.message : "it stopped answering",
      };
    }
    added.push(...batch);
  }
  return { added };
}

export interface DestinationCredentials {
  /** Apple Music keeps its user token in the browser, so requests carry it. */
  appleUserToken?: string | null;
}

/**
 * The signed-in user's account on a service, ready to receive an import.
 * Throws ImportError (401) when they aren't connected. Call it before a
 * streaming response starts: an expired session is refreshed and saved here.
 */
export async function openDestination(
  service: PlaylistService,
  credentials: DestinationCredentials = {}
): Promise<ImportDestination> {
  switch (service) {
    case "spotify":
      return openSpotify();
    case "apple":
      return openAppleMusic(credentials.appleUserToken);
    case "tidal":
      return openTidal();
    case "youtube":
      return openYouTube();
    case "deezer":
      return openDeezer();
  }
}

async function openSpotify(): Promise<ImportDestination> {
  const session = await readSpotifySession();
  if (!session) throw new ImportError("Not connected to Spotify", 401);
  const { accessToken } = session;
  return {
    service: "spotify",
    concurrency: 3,
    minConfidence: MIN_CONFIDENCE,
    allowJev: true,
    async findByIsrc(track) {
      const hits = await searchSpotifyTracks(accessToken, `isrc:${track.isrc}`, 5);
      return hits.find((hit) => hit.isrc === track.isrc) ?? null;
    },
    search: (query, limit) => searchSpotifyTracks(accessToken, query, limit),
    createPlaylist: (name, description) => createSpotifyPlaylist(accessToken, name, description),
    addTracks: (playlistId, trackIds) =>
      addInBatches(trackIds, 100, (batch) =>
        addTracksToSpotifyPlaylist(
          accessToken,
          playlistId,
          batch.map((id) => `spotify:track:${id}`)
        )
      ),
    playlistUrl: (id) => `https://open.spotify.com/playlist/${id}`,
  };
}

function fromAppleSong(song: AppleMusicCatalogItem): FoundTrack {
  const attributes = song.attributes ?? {};
  return {
    id: song.id,
    name: attributes.name ?? "",
    artist: attributes.artistName ?? "",
    album: attributes.albumName,
    isrc: attributes.isrc,
    duration: attributes.durationInMillis,
    image: attributes.artwork?.url?.replace("{w}", "100").replace("{h}", "100"),
  };
}

async function openAppleMusic(userToken?: string | null): Promise<ImportDestination> {
  if (!userToken) throw new ImportError("Not connected to Apple Music", 401);
  const developerToken = await getCachedAppleMusicToken();
  const storefront = await getAppleMusicStorefront(developerToken, userToken);
  return {
    service: "apple",
    concurrency: 4,
    minConfidence: MIN_CONFIDENCE,
    allowJev: true,
    async findByIsrc(track) {
      const songs = await getAppleMusicSongsByIsrc(developerToken, track.isrc, storefront);
      return songs.length ? fromAppleSong(songs[0]) : null;
    },
    async search(query, limit) {
      const songs = await searchAppleMusicCatalog(developerToken, query, "songs", limit, storefront);
      return songs.map(fromAppleSong);
    },
    createPlaylist: (name, description) =>
      createAppleMusicPlaylist(developerToken, userToken, name, description),
    addTracks: (playlistId, trackIds) =>
      addInBatches(trackIds, 100, (batch) =>
        addTracksToAppleMusicPlaylist(
          developerToken,
          userToken,
          playlistId,
          batch.map((id) => ({ id, type: "songs" }))
        )
      ),
    playlistUrl: (id) => `https://music.apple.com/library/playlist/${id}`,
  };
}

function fromTidalTrack(item: TidalItem): FoundTrack {
  return {
    id: item.id,
    name: item.title,
    artist: item.artist,
    album: item.album,
    isrc: item.isrc,
    duration: item.duration,
    image: item.artworkUrl,
  };
}

async function openTidal(): Promise<ImportDestination> {
  const session = await readTidalSession();
  if (!session) throw new ImportError("Not connected to TIDAL", 401);
  const country = session.countryCode ?? "US";
  let known = new Map<string, TidalItem>();
  return {
    service: "tidal",
    concurrency: 4,
    minConfidence: MIN_CONFIDENCE,
    // TIDAL's developer guidelines don't allow sending its content to an AI.
    allowJev: false,
    async prepare(tracks: ImportTrack[]) {
      const isrcs = tracks.flatMap((track) => (track.isrc ? [track.isrc] : []));
      try {
        known = await getTidalTracksByIsrcs(isrcs, country);
      } catch (error) {
        // Only a shortcut: findByIsrc looks up whatever is missing here.
        console.error("TIDAL bulk lookup failed:", error);
      }
    },
    async findByIsrc(track) {
      const first = known.get(track.isrc.toUpperCase());
      if (first && isPreferredTidalRelease(track, first)) return fromTidalTrack(first);
      const releases = await getTidalTracksByIsrc(track.isrc, country);
      const release = pickTidalRelease(track, first ? [...releases, first] : releases);
      return release ? fromTidalTrack(release) : null;
    },
    async search(query, limit) {
      return (await searchTidal(query, "track", country, limit)).map(fromTidalTrack);
    },
    async createPlaylist(name, description) {
      const { id, error } = await createTidalPlaylist(session, name, description);
      if (!id) throw new ImportError(`TIDAL couldn't create the playlist: ${error}`, 502);
      return id;
    },
    addTracks: (playlistId, trackIds) => addTracksToTidalPlaylist(session, playlistId, trackIds),
    playlistUrl: tidalPlaylistUrl,
  };
}

/**
 * Recent YouTube searches. One search costs 1% of the daily quota that every
 * visitor shares, and people often retry the same playlist.
 */
const youtubeSearches = new Map<string, FoundTrack[]>();
const MAX_YOUTUBE_SEARCHES = 2000;

async function openYouTube(): Promise<ImportDestination> {
  const session = await readYouTubeSession();
  if (!session) throw new ImportError("Not connected to YouTube Music", 401);
  return {
    service: "youtube",
    concurrency: 1,
    // Video titles carry extra words, so the right video often scores lower.
    minConfidence: 65,
    addAsYouGo: true,
    allowJev: true,
    singleSearch: true,
    async search(query, limit) {
      const key = `${limit}:${query.toLowerCase()}`;
      const cached = youtubeSearches.get(key);
      if (cached) return cached;
      const { hits, quotaExceeded } = await searchYouTubeVideos(session, query, limit);
      if (quotaExceeded) throw new QuotaExceededError();
      const found = hits.map((hit) => {
        const { title, artist } = parseYouTubeTitle(hit);
        return { id: hit.videoId, name: title, artist, image: hit.image };
      });
      if (youtubeSearches.size >= MAX_YOUTUBE_SEARCHES) {
        youtubeSearches.delete(youtubeSearches.keys().next().value!);
      }
      youtubeSearches.set(key, found);
      return found;
    },
    async createPlaylist(name, description) {
      const { id, quotaExceeded, error } = await createYouTubePlaylist(session, name, description);
      if (quotaExceeded) throw new QuotaExceededError();
      if (!id) throw new ImportError(`YouTube couldn't create the playlist: ${error}`, 502);
      return id;
    },
    async addTracks(playlistId, trackIds) {
      const added: string[] = [];
      for (const id of trackIds) {
        const { ok, quotaExceeded } = await addVideoToPlaylist(session, playlistId, id);
        if (quotaExceeded) throw new QuotaExceededError();
        if (ok) added.push(id);
      }
      return { added };
    },
    playlistUrl: youtubeMusicPlaylistUrl,
  };
}

function fromDeezerTrack(track: DeezerTrack): FoundTrack {
  return {
    id: String(track.id),
    name: track.title,
    artist: track.artist?.name ?? "",
    album: track.album?.title,
    isrc: track.isrc,
    duration: track.duration ? track.duration * 1000 : undefined,
    image: track.album?.cover_medium,
  };
}

async function openDeezer(): Promise<ImportDestination> {
  const arl = await readDeezerArl();
  if (!arl) throw new ImportError("Not connected to Deezer", 401);
  const session = await validateArl(arl);
  if (!session) {
    throw new ImportError("Your Deezer session expired. Reconnect with a fresh ARL", 401);
  }
  return {
    service: "deezer",
    concurrency: 5,
    minConfidence: MIN_CONFIDENCE,
    allowJev: true,
    async findByIsrc(track) {
      const hit = await getDeezerTrackByIsrc(track.isrc);
      return hit ? fromDeezerTrack(hit) : null;
    },
    async search(query, limit) {
      return (await searchDeezerTracks(query, limit)).map(fromDeezerTrack);
    },
    async createPlaylist(name, description) {
      const { id, error } = await createDeezerPlaylist(session, name, description);
      if (!id) throw new ImportError(`Deezer couldn't create the playlist (${error})`, 502);
      return id;
    },
    addTracks: (playlistId, trackIds) => addSongsToDeezerPlaylist(session, playlistId, trackIds),
    playlistUrl: deezerPlaylistUrl,
  };
}
