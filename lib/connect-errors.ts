/** User-facing text for the `?error=` codes the OAuth callbacks redirect with. */
export interface ConnectError {
  title: string;
  description: string;
}

const PUBLIC_LINK_TIP =
  "You can still convert a public playlist without signing in: paste its link on the home page.";

const CONNECT_ERRORS: Record<string, ConnectError> = {
  spotify_not_allowed: {
    title: "Spotify hasn't approved this account for Lab86 Music",
    description: `Spotify limits which accounts a small app can connect, so signing in again won't help. ${PUBLIC_LINK_TIP}`,
  },
  spotify_denied: {
    title: "Spotify wasn't connected",
    description: `The sign-in was cancelled. ${PUBLIC_LINK_TIP}`,
  },
  spotify_auth_failed: {
    title: "Spotify sign-in didn't finish",
    description: "The sign-in may have expired. Try connecting again.",
  },
  spotify_token_failed: {
    title: "Spotify sign-in didn't finish",
    description: "Spotify didn't accept the sign-in. Try connecting again.",
  },
  spotify_profile_failed: {
    title: "Couldn't load your Spotify account",
    description: `Spotify returned an error. Try again in a few minutes. ${PUBLIC_LINK_TIP}`,
  },
  tidal_denied: {
    title: "TIDAL wasn't connected",
    description: "The sign-in was cancelled.",
  },
  tidal_auth_failed: {
    title: "TIDAL sign-in didn't finish",
    description: "TIDAL returned an error or the sign-in expired. Try connecting again.",
  },
  tidal_token_failed: {
    title: "TIDAL sign-in didn't finish",
    description: "TIDAL didn't accept the sign-in. Try connecting again.",
  },
  youtube_auth_failed: {
    title: "YouTube Music sign-in didn't finish",
    description: "The sign-in was cancelled or expired. Try connecting again.",
  },
  youtube_token_failed: {
    title: "YouTube Music sign-in didn't finish",
    description: "Google didn't accept the sign-in. Try connecting again.",
  },
};

export function describeConnectError(code: string | null | undefined): ConnectError | null {
  return code && Object.hasOwn(CONNECT_ERRORS, code) ? CONNECT_ERRORS[code] : null;
}
