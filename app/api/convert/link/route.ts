import { NextResponse } from "next/server";
import { convertUrl } from "@/lib/convert-url";
import { baseUrlFromRequest, ShareError } from "@/lib/share";

/**
 * Universal link conversion endpoint.
 *
 * - Track / album / artist links return equivalents on every other service
 *   (direct matches for Spotify / Apple Music / Deezer / YouTube Music,
 *   search links for Amazon Music).
 * - Playlist links (Spotify, Apple Music, Deezer) become 48h share links.
 *
 * POST { url } or GET ?url=
 */
async function handleConvert(url: string, request: Request) {
  const converted = await convertUrl(url, baseUrlFromRequest(request));

  if (converted.kind === "playlist") {
    return NextResponse.json({
      kind: "playlist",
      sourceProvider: converted.service,
      ...converted.share,
      // matchedUrl kept for backward compatibility with older clients/shortcuts
      matchedUrl: converted.share.shareUrl,
    });
  }

  const { result, sourceId, pageUrl } = converted;
  return NextResponse.json({
    kind: "conversion",
    ...result,
    sourceId,
    // Universal landing page listing every service — the link to share
    pageUrl,
    // matchedUrl kept for backward compatibility with older clients/shortcuts
    matchedUrl: result.primary?.url ?? null,
  });
}

async function handle(request: Request, url: string | null) {
  try {
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "Missing url" }, { status: 400 });
    }
    return await handleConvert(url, request);
  } catch (error) {
    if (error instanceof ShareError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Link convert error:", error);
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let url: string | null = null;
  try {
    const body = await request.json();
    url = body.url;
  } catch {
    // handled by the missing-url check
  }
  return handle(request, url);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  return handle(request, searchParams.get("url"));
}
