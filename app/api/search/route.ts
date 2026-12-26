import { NextResponse } from "next/server";
import { openDestination } from "@/lib/import/destinations";
import { importErrorResponse } from "@/lib/import/http";
import { ImportError, QuotaExceededError } from "@/lib/import/types";
import { isPlaylistService, SERVICE_NAME } from "@/lib/services";

/** GET ?q=&service=&limit= — songs to pick from when a match wasn't found. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();
  const service = searchParams.get("service");
  const limit = Math.min(Math.max(Math.trunc(Number(searchParams.get("limit"))) || 5, 1), 10);
  if (!query || !isPlaylistService(service)) {
    return NextResponse.json(
      { success: false, error: "Missing query or service parameter" },
      { status: 400 }
    );
  }
  try {
    const destination = await openDestination(service, {
      appleUserToken: request.headers.get("Music-User-Token"),
    });
    return NextResponse.json({ success: true, data: await destination.search(query, limit) });
  } catch (error) {
    if (error instanceof QuotaExceededError) {
      error = new ImportError(`${SERVICE_NAME[service]} reached its daily limit`, 503);
    }
    return importErrorResponse(error, `${SERVICE_NAME[service]} search failed`);
  }
}
