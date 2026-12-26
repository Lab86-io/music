import { NextResponse } from "next/server";
import { isLibraryService, type PlaylistService } from "../services";
import { openDestination } from "./destinations";
import { runImport, type ImportRequest } from "./engine";
import { readLibraryTracks } from "./sources";
import { ImportError, type ImportDestination, type ImportTrack } from "./types";

export function importErrorResponse(error: unknown, fallback: string): NextResponse {
  if (error instanceof ImportError) {
    return NextResponse.json({ success: false, error: error.message }, { status: error.status });
  }
  console.error(`${fallback}:`, error);
  return NextResponse.json({ success: false, error: fallback }, { status: 500 });
}

/**
 * Run an import and answer the request with it: as server-sent events
 * (`init`, `progress`, then `complete` or `error`) when the client asks for
 * them, otherwise as one JSON body at the end.
 */
export async function respondWithImport(
  request: Request,
  destination: ImportDestination,
  input: ImportRequest
): Promise<Response> {
  if (!request.headers.get("accept")?.includes("text/event-stream")) {
    try {
      return NextResponse.json(await runImport(destination, input, undefined, request.signal));
    } catch (error) {
      return importErrorResponse(error, "Import failed");
    }
  }

  const encoder = new TextEncoder();
  const abort = new AbortController();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        if (abort.signal.aborted) return;
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      try {
        const result = await runImport(
          destination,
          input,
          ({ event, data }) => send(event, data),
          abort.signal
        );
        send("complete", result);
      } catch (error) {
        if (abort.signal.aborted) return;
        if (!(error instanceof ImportError)) console.error("Import failed:", error);
        send("error", {
          error: error instanceof ImportError ? error.message : "Import failed. Please try again.",
        });
      }
      if (!abort.signal.aborted) controller.close();
    },
    // The visitor left: stop searching, and don't create a playlist.
    cancel() {
      abort.abort();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

interface ImportBody {
  name?: string;
  tracks?: ImportTrack[];
  source?: { service?: string; playlistId?: string };
  appleUserToken?: string;
}

function cleanTracks(tracks: unknown): ImportTrack[] {
  if (!Array.isArray(tracks)) return [];
  const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);
  return tracks.flatMap((track) => {
    const name = text(track?.name);
    if (!name) return [];
    return [
      {
        name,
        artist: text(track.artist) ?? "",
        album: text(track.album),
        isrc: text(track.isrc),
        duration: typeof track.duration === "number" ? track.duration : undefined,
      },
    ];
  });
}

/**
 * Import into the signed-in user's account on `service`.
 *
 * POST { name, tracks: [{ name, artist, album?, isrc?, duration? }] }
 * POST { name, source: { service, playlistId }, appleUserToken? }
 */
export async function handleImport(request: Request, service: PlaylistService): Promise<Response> {
  let body: ImportBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid body" }, { status: 400 });
  }

  try {
    const { appleUserToken, source } = body;
    const destination = await openDestination(service, { appleUserToken });
    const name = typeof body.name === "string" ? body.name.trim() : "";
    let tracks = cleanTracks(body.tracks);
    if (!tracks.length && source?.playlistId) {
      if (!isLibraryService(source.service)) {
        throw new ImportError(`Unsupported source service: ${source.service}`, 400);
      }
      tracks = cleanTracks(
        await readLibraryTracks(source.service, source.playlistId, appleUserToken)
      );
      if (!tracks.length) throw new ImportError("This playlist has no songs to convert", 400);
      // Our privacy policy keeps what's in a Google account away from the AI reviewer.
      if (source.service === "youtube") destination.allowJev = false;
    }
    if (!name || !tracks.length) throw new ImportError("Missing name or tracks", 400);
    return await respondWithImport(request, destination, { name, tracks });
  } catch (error) {
    return importErrorResponse(error, "Import failed");
  }
}
