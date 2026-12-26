import type { PlaylistService } from "../services";

/** A track to look for, from any source service. */
export interface ImportTrack {
  name: string;
  /** The main artist, or several joined with commas. Empty when unknown. */
  artist: string;
  album?: string;
  isrc?: string;
  /** Milliseconds. */
  duration?: number;
  image?: string;
}

/** A track found on the destination service. */
export interface FoundTrack {
  id: string;
  name: string;
  artist: string;
  album?: string;
  image?: string;
  isrc?: string;
  /** Milliseconds. */
  duration?: number;
}

export type MatchMethod = "isrc" | "fuzzy" | "none";

export interface TrackMatch {
  sourceTrack: { name: string; artist: string };
  targetTrack: { name: string; artist: string } | null;
  matchConfidence: number;
  matchMethod: MatchMethod;
  /** Whether it is in the new playlist. */
  added: boolean;
  /** The match was sure, but the service didn't put it in the playlist. */
  rejected?: boolean;
}

export interface ImportStats {
  total: number;
  matched: number;
  isrcMatches: number;
  fuzzyMatches: number;
  unmatched: number;
  lowConfidence: number;
  averageConfidence: number;
}

export interface ImportResult {
  success: true;
  service: PlaylistService;
  playlistId: string;
  /** Same as playlistId, under the name the share page's API has always used. */
  newPlaylistId: string;
  playlistUrl: string;
  total: number;
  added: number;
  notFound: number;
  isrcMatches: number;
  fuzzyMatches: number;
  quotaExceeded: boolean;
  /** What went wrong, when only part of the playlist made it across. */
  warning?: string;
  stats: ImportStats;
  matches: TrackMatch[];
}

export interface ProgressTrack {
  name: string;
  artist: string;
  status: "matched" | "low_confidence" | "rejected" | "not_found";
  matchedTo?: { name: string; artist: string };
  confidence?: number;
}

export type ImportEvent =
  | { event: "init"; data: { total: number } }
  | { event: "progress"; data: { current: number; total: number; track: ProgressTrack } };

/** An import problem worth showing to the user, with its HTTP status. */
export class ImportError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

/** The service won't accept any more requests today. */
export class QuotaExceededError extends Error {}

export interface AddResult {
  /** The track IDs that are in the playlist now. */
  added: string[];
  /** Why the others aren't, when the service says so. */
  error?: string;
}

/** One service's side of an import. The engine does everything else. */
export interface ImportDestination {
  service: PlaylistService;
  /** Tracks matched at the same time. */
  concurrency: number;
  /** Matches scoring lower are reported but not added. */
  minConfidence: number;
  /**
   * Add each track right after finding it instead of all at the end, for a
   * service whose quota can run out halfway through.
   */
  addAsYouGo?: boolean;
  /** Let Jev choose between fuzzy candidates, when it is configured. */
  allowJev: boolean;
  /** Skip the second, simplified search when searches are expensive. */
  singleSearch?: boolean;
  /** Bulk lookups to do before matching starts. */
  prepare?(tracks: ImportTrack[]): Promise<void>;
  /** The release to use for this exact recording, if the service has it. */
  findByIsrc?(track: ImportTrack & { isrc: string }): Promise<FoundTrack | null>;
  search(query: string, limit: number): Promise<FoundTrack[]>;
  createPlaylist(name: string, description: string): Promise<string>;
  addTracks(playlistId: string, trackIds: string[]): Promise<AddResult>;
  playlistUrl(playlistId: string): string;
}
