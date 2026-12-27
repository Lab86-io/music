import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, sharedPlaylists } from "@/lib/db";
import { openDestination } from "@/lib/import/destinations";
import { importErrorResponse, respondWithImport } from "@/lib/import/http";
import { ImportError } from "@/lib/import/types";
import { isPlaylistService } from "@/lib/services";
import type { SharedTrack } from "@/lib/share";

/** The stored playlist, or an ImportError when the link is unknown or expired. */
async function loadShare(id: string) {
  const [shared] = await db
    .select()
    .from(sharedPlaylists)
    .where(eq(sharedPlaylists.id, id))
    .limit(1);
  if (!shared) throw new ImportError("Share link not found or has expired", 404);
  if (shared.expiresAt && new Date(shared.expiresAt) < new Date()) {
    await db.delete(sharedPlaylists).where(eq(sharedPlaylists.id, id));
    throw new ImportError("This share link has expired", 410);
  }
  return { ...shared, tracks: JSON.parse(shared.tracks) as SharedTrack[] };
}

// GET - Fetch shared playlist data (public, no auth required)
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const shared = await loadShare((await params).id);
    return NextResponse.json({
      success: true,
      data: {
        id: shared.id,
        playlistName: shared.playlistName,
        playlistImage: shared.playlistImage,
        sourceService: shared.sourceService,
        trackCount: shared.trackCount,
        tracks: shared.tracks,
        createdAt: shared.createdAt,
        expiresAt: shared.expiresAt,
      },
    });
  } catch (error) {
    return importErrorResponse(error, "Failed to fetch shared playlist");
  }
}

/**
 * Import the shared playlist into the visitor's own account.
 *
 * POST { targetService, appleUserToken? }, streaming progress when the client
 * accepts text/event-stream.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const body = await request.json().catch(() => null);
  const { targetService, appleUserToken } = body ?? {};
  if (!isPlaylistService(targetService)) {
    return NextResponse.json(
      { success: false, error: "Target service is required" },
      { status: 400 }
    );
  }
  try {
    const shared = await loadShare((await params).id);
    const destination = await openDestination(targetService, { appleUserToken });
    // It may come from someone's YouTube library, which our privacy policy
    // keeps away from the AI reviewer.
    if (shared.sourceService === "youtube") destination.allowJev = false;
    return await respondWithImport(request, destination, {
      name: shared.playlistName,
      tracks: shared.tracks.map((track) => ({
        name: track.name,
        artist: track.artist,
        album: track.album || undefined,
        isrc: track.isrc,
        duration: track.duration_ms,
      })),
    });
  } catch (error) {
    return importErrorResponse(error, "Failed to import shared playlist");
  }
}
