import * as stringSimilarity from "string-similarity";

/** Text comparison shared by link conversion and playlist imports. */

export function cleanText(text: string): string {
  const cleaned = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/&/g, "and")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  // A title made only of symbols ("÷") still has to compare as itself.
  return cleaned || text.toLowerCase().trim();
}

export function removeFeaturingArtists(title: string): string {
  return title
    .replace(/\s*[([]\s*(?:feat\.?|ft\.?|featuring|with)\s+[^)\]]*[)\]]/gi, "")
    .replace(/\s+(?:feat\.?|ft\.?|featuring)\s+[^([]*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripVersionInfo(title: string): string {
  return title
    .replace(/\s*[([][^)\]]*(?:remaster(?:ed)?|remix|version|edit|deluxe|anniversary|edition|mono|stereo|live|acoustic|demo|bonus)[^)\]]*[)\]]/gi, "")
    .replace(/\s*-\s*(?:\d{4}\s+)?(?:remaster(?:ed)?|remix|single version|album version|radio edit|live|acoustic|mono|stereo)(?:\s+\d{4})?\s*$/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function primaryArtist(artist: string): string {
  return artist.split(/,|&|\sfeat\.?\s|\sft\.?\s|\sand\s|\swith\s/i)[0].trim();
}

const TRIBUTE_INDICATORS = [
  "tribute",
  "covers",
  "karaoke",
  "instrumental",
  "orchestra",
  "string quartet",
  "lullaby",
  "piano version",
  "jazz version",
  "made famous",
  "in the style of",
];

export function isTributeArtist(candidateArtist: string, originalArtist: string): boolean {
  const candidate = cleanText(candidateArtist);
  const original = cleanText(originalArtist);
  if (candidate === original) return false;
  if (TRIBUTE_INDICATORS.some((ind) => candidate.includes(ind) && !original.includes(ind))) {
    return true;
  }
  // "Queen, David Bowie" is Queen with a guest, not a Queen tribute.
  if (cleanText(primaryArtist(candidateArtist)) === cleanText(primaryArtist(originalArtist))) {
    return false;
  }
  return candidate.includes(original) && candidate.length > original.length + 3;
}

export function similarity(a: string, b: string): number {
  return stringSimilarity.compareTwoStrings(cleanText(a), cleanText(b));
}

export function titleSimilarity(a: string, b: string): number {
  const direct = similarity(a, b);
  const stripped = similarity(
    stripVersionInfo(removeFeaturingArtists(a)),
    stripVersionInfo(removeFeaturingArtists(b))
  );
  return Math.max(direct, stripped);
}

export function artistSimilarity(a: string, b: string): number {
  const direct = similarity(a, b);
  const primary = similarity(primaryArtist(a), primaryArtist(b));
  return Math.max(direct, primary * 0.95);
}

// Minimum artist similarity required to trust an ISRC match. Prevents cover
// versions and karaoke tracks that reuse ISRCs from matching originals.
const MIN_ARTIST_SIMILARITY_FOR_ISRC = 0.4;

function isLatin(text: string): boolean {
  return /\p{Script=Latin}/u.test(text);
}

/**
 * Whether two artist names can be the same act, for a track that already
 * matched by ISRC. Services spell some artists in different scripts
 * ("宇多田ヒカル" / "Hikaru Utada"); those can't be compared, so trust the ISRC.
 */
export function artistMatches(source: string, candidate: string): boolean {
  if (!source.trim() || !candidate.trim()) return true;
  if (artistSimilarity(source, candidate) >= MIN_ARTIST_SIMILARITY_FOR_ISRC) return true;
  return isLatin(source) !== isLatin(candidate);
}

const VERSION_WORDS = [
  "live",
  "remix",
  "acoustic",
  "instrumental",
  "karaoke",
  "demo",
  "unplugged",
  "nightcore",
  "slowed",
  "sped up",
  "a cappella",
  "acapella",
  "8d",
];

function versionWords(title: string): string {
  const text = ` ${cleanText(title)} `;
  return VERSION_WORDS.filter((word) => text.includes(` ${word} `)).join("|");
}

/** The words that name a remix: "anna club" in "Lights (Anna Club Remix)". */
function remixWords(title: string): string[] {
  const name = title.match(/(?:[([]|\s[-–—]\s)([^)\]([]*?)\bremix\b/i)?.[1].trim();
  return name ? cleanText(name).split(" ") : [];
}

/** Both remixes have a name, and neither is a shorter way to write the other. */
function areDifferentRemixes(a: string, b: string): boolean {
  const [x, y] = [remixWords(a), remixWords(b)];
  if (!x.length || !y.length) return false;
  return !x.every((word) => y.includes(word)) && !y.every((word) => x.includes(word));
}

export interface ComparableTrack {
  name: string;
  artist: string;
  album?: string;
  /** Milliseconds. */
  duration?: number;
}

/**
 * How sure we are that `candidate` is the same recording as `source`, 0-100.
 * A live, remixed or otherwise different version never scores as a match.
 */
export function matchConfidence(source: ComparableTrack, candidate: ComparableTrack): number {
  const sourceVersion = versionWords(source.name);
  const sameVersion =
    sourceVersion === versionWords(candidate.name) &&
    !areDifferentRemixes(source.name, candidate.name);
  // Two live or remixed versions only match when the whole titles do.
  const title =
    sameVersion && sourceVersion
      ? similarity(source.name, candidate.name)
      : titleSimilarity(source.name, candidate.name);
  let score = source.artist.trim()
    ? title * 0.6 + artistSimilarity(source.artist, candidate.artist) * 0.4
    : title;
  if (!sameVersion) score *= 0.6;
  if (source.duration && candidate.duration) {
    if (Math.abs(source.duration - candidate.duration) > 15_000) score *= 0.85;
  }
  if (source.artist.trim() && isTributeArtist(candidate.artist, source.artist)) score *= 0.1;
  return Math.round(Math.min(score, 1) * 100);
}
