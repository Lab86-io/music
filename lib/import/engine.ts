import { selectTrackCandidate } from "../jev";
import { mapWithConcurrency } from "../import-utils";
import { normalizeIsrc } from "../isrc";
import { SERVICE_NAME } from "../services";
import {
  artistMatches,
  matchConfidence,
  primaryArtist,
  removeFeaturingArtists,
  stripVersionInfo,
} from "../similarity";
import {
  ImportError,
  QuotaExceededError,
  type FoundTrack,
  type ImportDestination,
  type ImportEvent,
  type ImportResult,
  type ImportTrack,
  type MatchMethod,
  type TrackMatch,
} from "./types";

interface Match {
  track: ImportTrack;
  found: FoundTrack | null;
  confidence: number;
  method: MatchMethod;
  /** Whether it is in the new playlist. */
  added?: boolean;
}

const NO_MATCH = { found: null, confidence: 0, method: "none" as const };

async function searchForTrack(
  destination: ImportDestination,
  track: ImportTrack
): Promise<Omit<Match, "track" | "added">> {
  const artist = primaryArtist(track.artist);
  const plainName = stripVersionInfo(removeFeaturingArtists(track.name)) || track.name;
  const queries = [`${track.name} ${artist}`.trim()];
  if (!destination.singleSearch && plainName !== track.name) {
    queries.push(`${plainName} ${artist}`.trim());
  }

  const score = (candidate: FoundTrack) => matchConfidence(track, candidate);
  const pool = new Map<string, FoundTrack>();
  let best: FoundTrack | null = null;
  for (const query of queries) {
    for (const candidate of await destination.search(query, 5)) {
      pool.set(candidate.id, candidate);
      if (!best || score(candidate) > score(best)) best = candidate;
    }
    if (best && score(best) >= destination.minConfidence) break;
  }
  if (!best) return NO_MATCH;

  if (destination.allowJev) {
    const toEvidence = ({ name, ...rest }: ImportTrack | FoundTrack) => ({
      title: name,
      artist: rest.artist,
      album: rest.album,
      duration: rest.duration,
      isrc: rest.isrc,
    });
    best = await selectTrackCandidate(toEvidence(track), [...pool.values()], toEvidence, best);
    if (!best) return NO_MATCH;
  }
  return { found: best, confidence: score(best), method: "fuzzy" };
}

async function matchTrack(destination: ImportDestination, track: ImportTrack): Promise<Match> {
  if (track.isrc && destination.findByIsrc) {
    const found = await destination.findByIsrc({ ...track, isrc: track.isrc });
    if (found && artistMatches(track.artist, found.artist)) {
      return { track, found, confidence: 100, method: "isrc" };
    }
  }
  return { track, ...(await searchForTrack(destination, track)) };
}

export interface ImportRequest {
  name: string;
  tracks: ImportTrack[];
}

/**
 * Find every track on the destination service and put them in a new playlist
 * there, in order. Emits progress as it goes; throws ImportError when nothing
 * could be imported.
 */
export async function runImport(
  destination: ImportDestination,
  { name, tracks: sourceTracks }: ImportRequest,
  emit: (event: ImportEvent) => void = () => {},
  signal?: AbortSignal
): Promise<ImportResult> {
  const serviceName = SERVICE_NAME[destination.service];
  const tracks = sourceTracks.map((track) => ({ ...track, isrc: normalizeIsrc(track.isrc) }));
  const total = tracks.length;
  const description = "Imported with Lab86 Music (music.lab86.io)";
  const isSure = (match: Match) =>
    match.found !== null && match.confidence >= destination.minConfidence;

  emit({ event: "init", data: { total } });
  await destination.prepare?.(tracks);

  let done = 0;
  let failedLookups = 0;
  let quotaExceeded = false;
  let playlistId: string | null = null;
  let addError: string | undefined;

  const process = async (track: ImportTrack): Promise<Match> => {
    signal?.throwIfAborted();
    let match: Match = { track, ...NO_MATCH };
    if (!quotaExceeded) {
      try {
        match = await matchTrack(destination, track);
        if (destination.addAsYouGo && match.found && isSure(match)) {
          signal?.throwIfAborted();
          playlistId ??= await destination.createPlaylist(name, description);
          signal?.throwIfAborted();
          const result = await destination.addTracks(playlistId, [match.found.id]);
          match.added = result.added.length > 0;
          addError ??= result.error;
        }
      } catch (error) {
        signal?.throwIfAborted();
        match = { track, ...NO_MATCH };
        if (error instanceof ImportError) throw error;
        if (error instanceof QuotaExceededError) {
          quotaExceeded = true;
        } else {
          failedLookups += 1;
          console.error(`${serviceName} lookup failed:`, error);
        }
      }
    }
    done += 1;
    emit({
      event: "progress",
      data: {
        current: done,
        total,
        track: {
          name: track.name,
          artist: track.artist,
          status: !match.found
            ? "not_found"
            : !isSure(match)
              ? "low_confidence"
              : match.added === false
                ? "rejected"
                : "matched",
          matchedTo: match.found
            ? { name: match.found.name, artist: match.found.artist }
            : undefined,
          confidence: match.confidence,
        },
      },
    });
    return match;
  };

  const matches = await mapWithConcurrency(tracks, destination.concurrency, process);
  signal?.throwIfAborted();

  const sure = matches.filter(isSure);
  if (!playlistId && sure.length > 0) {
    // Create the playlist last, so a failed search doesn't leave an empty one.
    playlistId = await destination.createPlaylist(name, description);
    signal?.throwIfAborted();
    const result = await destination.addTracks(
      playlistId,
      sure.map((match) => match.found!.id)
    );
    addError = result.error;
    // One entry per copy: a playlist can hold the same song twice.
    const accepted = [...result.added];
    for (const match of sure) {
      const index = accepted.indexOf(match.found!.id);
      match.added = index >= 0;
      if (match.added) accepted.splice(index, 1);
    }
  }

  const addedMatches = sure.filter((match) => match.added);
  const added = addedMatches.length;
  if (!playlistId || added === 0) {
    if (quotaExceeded) {
      throw new ImportError(
        `${serviceName} has reached its daily limit for this site. Try again tomorrow.`,
        503
      );
    }
    if (sure.length > 0) {
      throw new ImportError(
        `${serviceName} made the playlist but didn't accept any songs${addError ? ` (${addError})` : ""}. You can delete the empty playlist there.`,
        502
      );
    }
    if (failedLookups > 0) {
      throw new ImportError(`${serviceName} isn't answering right now. Try again later.`, 502);
    }
    throw new ImportError(`None of these songs were found on ${serviceName}`, 502);
  }

  const isrcMatches = addedMatches.filter((match) => match.method === "isrc").length;
  const fuzzyMatches = added - isrcMatches;
  const warnings = [
    quotaExceeded && `${serviceName} reached its daily limit. Try the rest tomorrow.`,
    failedLookups > 0 &&
      `${failedLookups} ${failedLookups === 1 ? "song" : "songs"} couldn't be checked because ${serviceName} didn't answer.`,
    added < sure.length &&
      `${serviceName} didn't accept ${sure.length - added} of the matched songs${addError ? ` (${addError})` : ""}.`,
  ].filter(Boolean);

  return {
    success: true,
    service: destination.service,
    playlistId,
    newPlaylistId: playlistId,
    playlistUrl: destination.playlistUrl(playlistId),
    total,
    added,
    notFound: total - added,
    isrcMatches,
    fuzzyMatches,
    quotaExceeded,
    ...(warnings.length ? { warning: warnings.join(" ") } : {}),
    stats: {
      total,
      matched: added,
      isrcMatches,
      fuzzyMatches,
      unmatched: total - added,
      lowConfidence: matches.filter((match) => match.found && !isSure(match)).length,
      averageConfidence: sure.length
        ? Math.round(sure.reduce((sum, match) => sum + match.confidence, 0) / sure.length)
        : 0,
    },
    matches: matches.map(
      (match): TrackMatch => ({
        sourceTrack: { name: match.track.name, artist: match.track.artist },
        targetTrack: match.found
          ? { name: match.found.name, artist: match.found.artist }
          : null,
        matchConfidence: match.confidence,
        matchMethod: match.method,
        added: match.added === true,
        ...(isSure(match) && !match.added ? { rejected: true } : {}),
      })
    ),
  };
}
