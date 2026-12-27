import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { db, sharedPlaylists } from "@/lib/db";
import { importErrorResponse } from "@/lib/import/http";
import { readLibraryTracks } from "@/lib/import/sources";
import { ImportError } from "@/lib/import/types";
import { isLibraryService } from "@/lib/services";
import { baseUrlFromRequest, SHARE_LIFETIME_MS, type SharedTrack } from "@/lib/share";
import { readSpotifySession } from "@/lib/spotify-session";

/** Make a 48-hour share link from one of the signed-in user's own playlists. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const { sourceService, playlistId, playlistName, playlistImage, appleUserToken } = body ?? {};
  if (!sourceService || !playlistId || !playlistName) {
    return NextResponse.json(
      { success: false, error: "Missing required fields" },
      { status: 400 }
    );
  }

  try {
    if (!isLibraryService(sourceService)) throw new ImportError("Invalid source service", 400);
    const found = await readLibraryTracks(sourceService, playlistId, appleUserToken);
    if (!found.length) throw new ImportError("This playlist has no songs to share", 400);
    const tracks: SharedTrack[] = found.map((track) => ({
      name: track.name,
      artist: track.artist,
      album: track.album ?? "",
      albumArt: track.image,
      isrc: track.isrc,
      duration_ms: track.duration,
    }));
    const spotifyUser =
      sourceService === "spotify" ? (await readSpotifySession())?.user : undefined;

    const shareId = nanoid(10);
    await db.insert(sharedPlaylists).values({
      id: shareId,
      createdByName: spotifyUser?.name || null,
      playlistName,
      playlistImage: playlistImage || null,
      sourceService,
      tracks: JSON.stringify(tracks),
      trackCount: tracks.length,
      expiresAt: new Date(Date.now() + SHARE_LIFETIME_MS),
    });

    return NextResponse.json({
      success: true,
      data: {
        shareId,
        shareUrl: `${baseUrlFromRequest(request)}/share/${shareId}`,
        trackCount: tracks.length,
      },
    });
  } catch (error) {
    return importErrorResponse(error, "Failed to create share link");
  }
}
