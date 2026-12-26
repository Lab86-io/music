import { NextResponse } from "next/server";
import { readSpotifySession, SPOTIFY_COOKIE } from "@/lib/spotify-session";

export const dynamic = "force-dynamic";

/** Who is signed in. The tokens stay in the HTTP-only cookie. */
export async function GET() {
  const session = await readSpotifySession();
  return NextResponse.json(
    { session: session ? { user: session.user } : null },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.delete(SPOTIFY_COOKIE);
  return response;
}
