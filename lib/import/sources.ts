import {
  getAppleMusicPlaylists,
  getAppleMusicPlaylistTracks,
  getCachedAppleMusicToken,
} from "../apple-music";
import {
  getDeezerLibraryPlaylists,
  getDeezerLibraryTracks,
  readDeezerArl,
  validateArl,
  type DeezerArlSession,
} from "../deezer-arl";
import { SERVICE_NAME, type LibraryPlaylist, type LibraryService } from "../services";
import { getSpotifyPlaylists, getSpotifyPlaylistTracks } from "../spotify";
import { readSpotifySession } from "../spotify-session";
import {
  getYouTubeLibraryPlaylists,
  getYouTubeLibraryTracks,
  readYouTubeSession,
} from "../youtube-oauth";
import { ImportError, type ImportTrack } from "./types";

/**
 * TIDAL is not here on purpose. Its developer guidelines only allow moving
 * TIDAL content to another service with TIDAL's written approval.
 */

function notConnected(service: LibraryService): ImportError {
  return new ImportError(`Not connected to ${SERVICE_NAME[service]}`, 401);
}

async function openDeezerSession(): Promise<DeezerArlSession> {
  const arl = await readDeezerArl();
  const session = arl ? await validateArl(arl) : null;
  if (!session) throw notConnected("deezer");
  return session;
}

function appleImage(url: string | undefined, size: number): string | undefined {
  return url?.replace("{w}", String(size)).replace("{h}", String(size));
}

/** The signed-in user's playlists on a service. */
export async function listLibraryPlaylists(
  service: LibraryService,
  appleUserToken?: string | null
): Promise<LibraryPlaylist[]> {
  switch (service) {
    case "spotify": {
      const session = await readSpotifySession();
      if (!session) throw notConnected(service);
      const playlists = await getSpotifyPlaylists(session.accessToken);
      return playlists.map((playlist) => ({
        id: playlist.id,
        service,
        name: playlist.name,
        description: playlist.description ?? undefined,
        image: playlist.images?.[0]?.url,
        trackCount: playlist.tracks.total,
      }));
    }
    case "apple": {
      if (!appleUserToken) throw notConnected(service);
      const developerToken = await getCachedAppleMusicToken();
      const playlists = await getAppleMusicPlaylists(developerToken, appleUserToken);
      return playlists.map((playlist) => ({
        id: playlist.id,
        service,
        name: playlist.attributes?.name ?? "Untitled playlist",
        description: playlist.attributes?.description?.standard,
        image: appleImage(playlist.attributes?.artwork?.url, 400),
      }));
    }
    case "youtube": {
      const session = await readYouTubeSession();
      if (!session) throw notConnected(service);
      return getYouTubeLibraryPlaylists(session);
    }
    case "deezer":
      return getDeezerLibraryPlaylists(await openDeezerSession());
  }
}

/** Every track of one of the signed-in user's playlists. */
export async function readLibraryTracks(
  service: LibraryService,
  playlistId: string,
  appleUserToken?: string | null
): Promise<ImportTrack[]> {
  switch (service) {
    case "spotify": {
      const session = await readSpotifySession();
      if (!session) throw notConnected(service);
      const tracks = await getSpotifyPlaylistTracks(session.accessToken, playlistId);
      return tracks.map((track) => ({
        name: track.name,
        artist: track.artists[0]?.name ?? "",
        album: track.album.name,
        isrc: track.external_ids?.isrc,
        duration: track.duration_ms,
        // Spotify lists covers largest first.
        image: track.album.images?.at(-1)?.url,
      }));
    }
    case "apple": {
      if (!appleUserToken) throw notConnected(service);
      const developerToken = await getCachedAppleMusicToken();
      const tracks = await getAppleMusicPlaylistTracks(developerToken, appleUserToken, playlistId);
      return tracks.map((track) => ({
        name: track.attributes?.name ?? "",
        artist: track.attributes?.artistName ?? "",
        album: track.attributes?.albumName,
        isrc: track.attributes?.isrc,
        duration: track.attributes?.durationInMillis,
        image: appleImage(track.attributes?.artwork?.url, 64),
      }));
    }
    case "youtube": {
      const session = await readYouTubeSession();
      if (!session) throw notConnected(service);
      return getYouTubeLibraryTracks(session, playlistId);
    }
    case "deezer":
      return getDeezerLibraryTracks(await openDeezerSession(), playlistId);
  }
}
