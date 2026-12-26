"use client";

import {
  IconAlertTriangle,
  IconArrowRight,
  IconCheck,
  IconExternalLink,
  IconX,
} from "@tabler/icons-react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { SERVICE_LOGO } from "@/components/icons";
import { TrackMatchReport } from "@/components/track-match-report";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { ImportJob } from "@/hooks/use-import";
import type { ImportResult, ProgressTrack } from "@/lib/import/types";
import { SERVICE_TILE } from "@/lib/service-tiles";
import { SERVICE_NAME, type PlaylistService } from "@/lib/services";
import { cn } from "@/lib/utils";

function ServiceTile({ service }: { service: PlaylistService }) {
  const Logo = SERVICE_LOGO[service];
  return (
    <Stack
      className={cn(
        "h-10 w-10 shrink-0 items-center justify-center rounded-lg text-on-dark",
        SERVICE_TILE[service]
      )}
    >
      <Logo className="h-5 w-5" />
    </Stack>
  );
}

function TrackRow({ track }: { track: ProgressTrack }) {
  const { status, matchedTo } = track;
  return (
    <Stack
      as="li"
      direction="horizontal"
      align="center"
      className="gap-3 rounded-lg bg-muted/30 px-3 py-2"
    >
      {status === "matched" ? (
        <IconCheck className="shrink-0 text-success" size={16} />
      ) : status !== "not_found" ? (
        <IconAlertTriangle className="shrink-0 text-warning" size={16} />
      ) : (
        <IconX className="shrink-0 text-error" size={16} />
      )}
      <Stack className="min-w-0 flex-1">
        <Text as="p" className="truncate text-sm font-medium">{track.name}</Text>
        <Text as="p" className="truncate text-xs text-secondary">
          {status === "not_found"
            ? "Not found"
            : status === "low_confidence"
              ? `Closest was ${matchedTo?.name} by ${matchedTo?.artist}, so it wasn't added`
              : status === "rejected"
                ? `Found ${matchedTo?.name} by ${matchedTo?.artist}, but it couldn't be added`
                : `${matchedTo?.name} by ${matchedTo?.artist}`}
        </Text>
      </Stack>
    </Stack>
  );
}

function ResultSummary({ result }: { result: ImportResult }) {
  const { added, total, isrcMatches, fuzzyMatches } = result;
  const name = SERVICE_NAME[result.service];
  const howMatched = [
    isrcMatches > 0 && `${isrcMatches} matched by recording ID`,
    fuzzyMatches > 0 && `${fuzzyMatches} by title and artist`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <Stack className="gap-4">
      <Banner
        status={added === total ? "success" : "warning"}
        title={`${added} of ${total} songs are in your ${name} library`}
        description={[howMatched && `${howMatched}.`, result.warning].filter(Boolean).join(" ")}
      />
      <Stack direction="horizontal">
        <Button
          label={`Open in ${name}`}
          icon={<IconExternalLink size={16} />}
          href={result.playlistUrl}
          target="_blank"
          variant="primary"
        />
      </Stack>
    </Stack>
  );
}

/** A playlist import: its progress, then what made it across and what didn't. */
export function ConversionProgress({
  job,
  appleUserToken,
}: {
  job: ImportJob;
  appleUserToken: string | null;
}) {
  const { playlistName, source, target, status, progress, recentTracks, result, error } = job;
  return (
    <Stack className="gap-3">
      <Card>
        <CardHeader>
          <Stack direction="horizontal" align="center" className="gap-3">
            <ServiceTile service={source} />
            <IconArrowRight className="shrink-0 text-secondary" size={20} />
            <ServiceTile service={target} />
            <Stack className="ml-1 min-w-0 flex-1">
              <CardTitle className="truncate text-lg">{playlistName}</CardTitle>
              <CardDescription>
                {SERVICE_NAME[source]} to {SERVICE_NAME[target]}
              </CardDescription>
            </Stack>
            {status === "running" && progress && (
              <Text className="shrink-0 text-lg font-bold tabular-nums">
                {progress.current}/{progress.total}
              </Text>
            )}
          </Stack>
        </CardHeader>
        <CardContent className="pt-4">
          {status === "running" && (
            <Stack className="gap-3">
              <Progress value={progress?.total ? (progress.current / progress.total) * 100 : 0} />
              <Text as="p" className="text-sm text-secondary">
                {!progress
                  ? "Reading the playlist…"
                  : progress.current < progress.total
                    ? "Finding each song. Keep this page open."
                    : `Adding the songs to ${SERVICE_NAME[target]}…`}
              </Text>
              {recentTracks.length > 0 && (
                <Stack as="ul" className="gap-1.5">
                  {recentTracks.map((track, index) => (
                    <TrackRow key={(progress?.current ?? 0) - index} track={track} />
                  ))}
                </Stack>
              )}
            </Stack>
          )}
          {status === "failed" && (
            <Banner status="error" title="The playlist wasn't converted" description={error} />
          )}
          {result && <ResultSummary result={result} />}
        </CardContent>
      </Card>
      {result && (
        <TrackMatchReport
          matches={result.matches}
          targetService={target}
          playlistId={result.playlistId}
          appleUserToken={appleUserToken}
        />
      )}
    </Stack>
  );
}
