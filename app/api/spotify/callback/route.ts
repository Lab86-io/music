import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { normalizeReturnUrl, returnPathWithError } from "@/lib/auth-return";

export const dynamic = "force-dynamic";

function getOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") || "https";
  
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  
  return process.env.AUTH_URL || process.env.NEXTAUTH_URL || "http://localhost:3000";
}

export async function GET(request: NextRequest) {
  const origin = getOrigin(request);
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");
  
  const cookieStore = await cookies();
  const returnUrl = cookieStore.get("spotify_return_url")?.value;
  const fail = (reason: string) =>
    NextResponse.redirect(
      `${origin}${returnPathWithError(normalizeReturnUrl(returnUrl, origin, "/"), reason)}`
    );

  if (error) {
    console.error("Spotify authorization failed:", error.slice(0, 100));
    return fail(error === "access_denied" ? "spotify_denied" : "spotify_auth_failed");
  }
  
  if (!code || !state) {
    return fail("spotify_auth_failed");
  }
  
  const storedState = cookieStore.get("spotify_auth_state")?.value;
  const codeVerifier = cookieStore.get("spotify_code_verifier")?.value;
  
  // Verify state
  if (state !== storedState) {
    return fail("spotify_auth_failed");
  }
  
  if (!codeVerifier) {
    return fail("spotify_auth_failed");
  }
  
  // Exchange code for tokens
  const clientId = process.env.SPOTIFY_CLIENT_ID!;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET!;
  const callbackUrl = `${origin}/api/spotify/callback`;
  
  try {
    const tokenResponse = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Authorization": `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: callbackUrl,
        code_verifier: codeVerifier,
      }),
    });
    
    if (!tokenResponse.ok) {
      console.error("Token exchange failed with status:", tokenResponse.status);
      return fail("spotify_token_failed");
    }
    
    const tokens = await tokenResponse.json();
    
    // Get user profile
    const profileResponse = await fetch("https://api.spotify.com/v1/me", {
      headers: {
        "Authorization": `Bearer ${tokens.access_token}`,
      },
    });
    
    if (!profileResponse.ok) {
      const detail = await profileResponse.text().catch(() => "");
      console.error("Spotify profile request failed:", {
        status: profileResponse.status,
        detail: detail.slice(0, 300),
      });
      // Sign-in works for anyone, but Spotify answers 403 to API calls for
      // accounts that are not on the app's user list (Personal tier: 5 users).
      return fail(
        profileResponse.status === 403 ? "spotify_not_allowed" : "spotify_profile_failed"
      );
    }
    
    const profile = await profileResponse.json();
    
    // Store session data
    const sessionData = {
      user: {
        id: profile.id,
        name: profile.display_name,
        email: profile.email,
        image: profile.images?.[0]?.url,
      },
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: Math.floor(Date.now() / 1000) + tokens.expires_in,
    };
    
    // Determine redirect URL (return URL if provided, otherwise dashboard)
    const redirectTo = `${origin}${normalizeReturnUrl(returnUrl, origin)}`;
    
    // Clear auth cookies and set session
    const response = NextResponse.redirect(redirectTo);
    
    response.cookies.delete("spotify_auth_state");
    response.cookies.delete("spotify_code_verifier");
    response.cookies.delete("spotify_return_url");
    
    // Store Spotify session in a cookie (encrypted with base64 for simplicity)
    // In production, you'd want to encrypt this properly
    response.cookies.set("spotify_session", Buffer.from(JSON.stringify(sessionData)).toString("base64"), {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: 30 * 24 * 60 * 60, // 30 days
      path: "/",
    });
    
    return response;
  } catch (error) {
    console.error("OAuth callback error:", error);
    return fail("spotify_auth_failed");
  }
}

