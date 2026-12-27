import { resolveDeezerShortLink } from "@/lib/deezer";
import { convertMusicLink, type LinkConversionResult } from "@/lib/link-converter";
import { createShareFromParsedUrl, ShareError, type ShareCreationResult } from "@/lib/share";
import { recordUniversalLink } from "@/lib/universal-links";
import {
  isAmazonMusicUrl,
  isDeezerShortLink,
  parseMusicUrl,
  type MusicService,
  type ParsedMusicUrl,
} from "@/lib/url-parser";

export type ConvertedUrl =
  | { kind: "playlist"; service: MusicService; share: ShareCreationResult }
  | { kind: "conversion"; sourceId: string; pageUrl: string; result: LinkConversionResult };

/**
 * Convert any supported link. A song, album, or artist gives matches on the other
 * services. A playlist gives a 48 hour share page. Throws ShareError or
 * LinkConversionError for bad links.
 */
export async function convertUrl(
  rawUrl: string,
  baseUrl: string,
  options: { country?: string } = {}
): Promise<ConvertedUrl> {
  const parsed = await readMusicUrl(rawUrl);
  if (parsed.type === "playlist") {
    return { kind: "playlist", service: parsed.service, share: await sharePlaylist(parsed, baseUrl) };
  }
  const result = await convertMusicLink(parsed, options);
  recordUniversalLink(parsed.service, parsed.type, parsed.id, result).catch(() => {});
  return { kind: "conversion", sourceId: parsed.id, pageUrl: linkPageUrl(parsed, baseUrl), result };
}

/** Read a link from any supported service. This writes nothing. */
export async function readMusicUrl(rawUrl: string): Promise<ParsedMusicUrl> {
  let url = rawUrl;
  if (isDeezerShortLink(url)) {
    const resolved = await resolveDeezerShortLink(url);
    if (resolved) url = resolved;
  }

  const parsed = parseMusicUrl(url);
  if (!parsed) {
    throw new ShareError(
      isAmazonMusicUrl(url)
        ? "Amazon Music links can't be read. Amazon has no public catalog API, so paste the same item from Spotify, Apple Music, Deezer, or YouTube Music instead."
        : "Unrecognized URL. Paste a Spotify, Apple Music, Deezer, TIDAL, or YouTube Music link.",
      400
    );
  }

  return parsed;
}

export async function sharePlaylist(parsed: ParsedMusicUrl, baseUrl: string): Promise<ShareCreationResult> {
  if (parsed.service === "amazon") {
    throw new ShareError("Amazon Music playlists can't be read (no public API).", 400);
  }
  return createShareFromParsedUrl(
    { service: parsed.service, playlistId: parsed.id, storefront: parsed.storefront },
    baseUrl
  );
}

export function linkPageUrl(parsed: ParsedMusicUrl, baseUrl: string): string {
  return `${baseUrl}/link/${parsed.service}/${parsed.type}/${parsed.id}`;
}
