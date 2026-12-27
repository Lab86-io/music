import { NextResponse } from "next/server";
import { openDestination } from "@/lib/import/destinations";
import { importErrorResponse } from "@/lib/import/http";
import { ImportError, QuotaExceededError } from "@/lib/import/types";
import { isPlaylistService, SERVICE_NAME } from "@/lib/services";

/** POST { service, playlistId, trackId } — add one song picked by hand. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const { service, playlistId, trackId } = body ?? {};
  if (!isPlaylistService(service) || !playlistId || !trackId) {
    return NextResponse.json(
      { success: false, error: "Missing required fields" },
      { status: 400 }
    );
  }
  try {
    const destination = await openDestination(service, {
      appleUserToken: request.headers.get("Music-User-Token"),
    });
    const { added, error } = await destination.addTracks(String(playlistId), [String(trackId)]);
    if (!added.length) {
      throw new ImportError(
        `${SERVICE_NAME[service]} didn't add the song${error ? ` (${error})` : ""}`,
        502
      );
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof QuotaExceededError) {
      error = new ImportError(`${SERVICE_NAME[service]} reached its daily limit`, 503);
    }
    return importErrorResponse(error, "Failed to add the song");
  }
}
