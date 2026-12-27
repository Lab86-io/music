"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { streamImport } from "@/lib/import-client";
import type { ImportResult, ProgressTrack } from "@/lib/import/types";
import type { PlaylistService } from "@/lib/services";

/** One playlist import, from start to result. */
export interface ImportJob {
  playlistName: string;
  source: PlaylistService;
  target: PlaylistService;
  status: "running" | "done" | "failed";
  progress?: { current: number; total: number };
  /** Newest first. */
  recentTracks: ProgressTrack[];
  result?: ImportResult;
  error?: string;
}

const MAX_RECENT = 6;

/** Runs one import at a time. Leaving the page stops it. */
export function useImport() {
  const [job, setJob] = useState<ImportJob | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const start = useCallback(
    async (
      url: string,
      body: unknown,
      about: Pick<ImportJob, "playlistName" | "source" | "target">
    ): Promise<ImportResult | null> => {
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      const update = (change: (current: ImportJob) => Partial<ImportJob>) => {
        if (abort.signal.aborted) return;
        setJob((current) => (current ? { ...current, ...change(current) } : current));
      };

      setJob({ ...about, status: "running", recentTracks: [] });
      try {
        const result = await streamImport(
          url,
          body,
          ({ current, total, track }) =>
            update(({ recentTracks }) => ({
              progress: { current, total },
              recentTracks: track ? [track, ...recentTracks].slice(0, MAX_RECENT) : recentTracks,
            })),
          abort.signal
        );
        update(() => ({ status: "done", result }));
        return result;
      } catch (error) {
        update(() => ({
          status: "failed",
          error: error instanceof Error ? error.message : "Import failed. Please try again.",
        }));
        return null;
      }
    },
    []
  );

  /** Stop a running import, or dismiss a finished one. */
  const clear = useCallback(() => {
    controller.current?.abort();
    setJob(null);
  }, []);

  return { job, start, clear };
}
