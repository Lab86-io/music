import { NextResponse } from "next/server";
import { searchSongs } from "@/lib/search-songs";

/**
 * Text search for the converter: type a song instead of pasting a link.
 * Returns top Spotify track candidates; picking one feeds the normal
 * conversion flow (Spotify → every other service).
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();
    if (!q) {
      return NextResponse.json({ error: "Missing 'q' query parameter" }, { status: 400 });
    }
    return NextResponse.json({ results: await searchSongs(q) });
  } catch (error) {
    console.error("Search error:", error);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}
