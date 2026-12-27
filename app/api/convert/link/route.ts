import { NextResponse } from "next/server";
import { convertUrl } from "@/lib/convert-url";
import { LinkConversionError } from "@/lib/link-converter";
import { baseUrlFromRequest, ShareError } from "@/lib/share";
import { parseCountry } from "@/lib/url-parser";

/**
 * Universal link conversion endpoint.
 *
 * - Track / album / artist links return equivalents on every other service
 *   (direct matches for Spotify / Apple Music / Deezer / YouTube Music,
 *   search links for Amazon Music).
 * - Playlist links (Spotify, Apple Music, Deezer) become 48h share links.
 *
 * POST { url, country? } or GET ?url=&country=
 * `country` is a two-letter code; matches then play in that country.
 */
async function handleConvert(url: string, country: string | undefined, request: Request) {
  const converted = await convertUrl(url, baseUrlFromRequest(request), { country });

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

async function handle(request: Request, url: string | null, country: unknown) {
  try {
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "Missing url" }, { status: 400 });
    }
    return await handleConvert(url, parseCountry(country), request);
  } catch (error) {
    if (error instanceof ShareError || error instanceof LinkConversionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Link convert error:", error);
    return NextResponse.json(
      { error: "Something went wrong converting that link." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let url: string | null = null;
  let country: unknown;
  try {
    const body = await request.json();
    url = body.url;
    country = body.country;
  } catch {
    // handled by the missing-url check
  }
  return handle(request, url, country);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  return handle(request, searchParams.get("url"), searchParams.get("country"));
}
