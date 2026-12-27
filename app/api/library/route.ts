import { NextResponse } from "next/server";
import { importErrorResponse } from "@/lib/import/http";
import { listLibraryPlaylists } from "@/lib/import/sources";
import { isLibraryService, SERVICE_NAME } from "@/lib/services";

/** GET ?service= — the signed-in user's own playlists on that service. */
export async function GET(request: Request) {
  const service = new URL(request.url).searchParams.get("service");
  if (!isLibraryService(service)) {
    return NextResponse.json({ success: false, error: "Unsupported service" }, { status: 400 });
  }
  try {
    const playlists = await listLibraryPlaylists(service, request.headers.get("Music-User-Token"));
    return NextResponse.json(
      { success: true, data: playlists },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return importErrorResponse(error, `Couldn't load your ${SERVICE_NAME[service]} playlists`);
  }
}
