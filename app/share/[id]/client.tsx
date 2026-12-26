"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { IconArrowLeft, IconLoader2, IconMusic, IconX } from "@tabler/icons-react";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { ConversionProgress } from "@/components/conversion-progress";
import { DeezerConnectDialog } from "@/components/deezer-connect-dialog";
import { SERVICE_LOGO } from "@/components/icons";
import { OnSleeve } from "@/components/surface";
import { Card, CardContent } from "@/components/ui/card";
import { useImport } from "@/hooks/use-import";
import { useServices } from "@/hooks/use-services";
import { PLAYLIST_SERVICES, SERVICE_NAME, type PlaylistService } from "@/lib/services";

interface SharedPlaylist {
  id: string;
  playlistName: string;
  playlistImage?: string;
  sourceService: PlaylistService;
  trackCount: number;
  tracks: { 
    name: string; 
    artist: string; 
    album: string;
    albumArt?: string;
    isrc?: string;
    duration_ms?: number;
  }[];
  createdAt: string;
}

function formatDuration(ms?: number): string {
  if (!ms) return "";
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export default function SharePageClient() {
  const params = useParams();
  const router = useRouter();
  const shareId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [sharedPlaylist, setSharedPlaylist] = useState<SharedPlaylist | null>(null);

  const { services, connect, appleUserToken, deezerDialog } = useServices();
  const { job, start, clear } = useImport();

  // Fetch shared playlist data
  useEffect(() => {
    const fetchSharedPlaylist = async () => {
      try {
        const response = await fetch(`/api/share/${shareId}`);
        const data = await response.json();

        if (!data.success) {
          setNotFound(true);
          return;
        }

        setSharedPlaylist(data.data);
      } catch (error) {
        console.error("Failed to fetch shared playlist:", error);
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    };

    fetchSharedPlaylist();
  }, [shareId]);

  const importTo = (target: PlaylistService) => {
    if (!sharedPlaylist) return;
    window.scrollTo({ top: 0 });
    void start(
      `/api/share/${shareId}`,
      { targetService: target, appleUserToken: target === "apple" ? appleUserToken : undefined },
      { playlistName: sharedPlaylist.playlistName, source: sharedPlaylist.sourceService, target }
    );
  };

  if (loading) {
    return (
      <Stack direction="horizontal" className="min-h-screen flex items-center justify-center bg-body">
        <IconLoader2 className="h-8 w-8 animate-spin text-accent" />
      </Stack>
    );
  }

  if (notFound || !sharedPlaylist) {
    return (
      <Stack direction="horizontal" className="min-h-screen flex items-center justify-center bg-body">
        <Card className="max-w-md w-full mx-4">
          <CardContent className="flex flex-col items-center py-12">
            <IconX className="h-12 w-12 text-error mb-4" />
            <Heading level={2} className="text-xl font-semibold mb-2">Link not found</Heading>
            <Text as="p" className="text-secondary text-center mb-6">
              This share link doesn&apos;t exist or has expired. Links last 48 hours.
            </Text>
            <Button label="Convert a playlist" variant="primary" onClick={() => router.push("/")} />
          </CardContent>
        </Card>
      </Stack>
    );
  }

  if (job) {
    return (
      <Stack className="min-h-screen bg-body">
        <Stack className="mx-auto w-full max-w-4xl gap-4 px-4 py-8">
          <Stack direction="horizontal">
            <Button
              label={job.status === "running" ? "Cancel" : "Back to the playlist"}
              icon={job.status === "running" ? <IconX size={16} /> : <IconArrowLeft size={16} />}
              variant="ghost"
              size="sm"
              onClick={clear}
            />
          </Stack>
          <ConversionProgress job={job} appleUserToken={appleUserToken} />
        </Stack>
      </Stack>
    );
  }

  return (
    <Stack className="min-h-screen bg-body">
      <OnSleeve>
        <Stack className="on-sleeve py-10 sm:py-14">
          <Stack className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 sm:flex-row sm:px-6 sm:items-center">
            {sharedPlaylist.playlistImage ? (
              <Image
                src={sharedPlaylist.playlistImage}
                alt=""
                width={160}
                height={160}
                unoptimized
                className="h-40 w-40 shrink-0 object-cover shadow-med"
              />
            ) : (
              <Stack className="h-40 w-40 shrink-0 items-center justify-center bg-sleeve-yellow text-sleeve-ink">
                <IconMusic size={56} />
              </Stack>
            )}
            <Stack className="min-w-0 flex-1">
              <Heading
                level={1}
                className="text-balance text-4xl font-bold leading-tight text-sleeve-yellow"
              >
                {sharedPlaylist.playlistName}
              </Heading>
              <Text as="p" className="mt-2 text-lg text-primary">
                {sharedPlaylist.trackCount} songs from {SERVICE_NAME[sharedPlaylist.sourceService]}
              </Text>
              {sharedPlaylist.sourceService === "youtube" && (
                <Text as="p" className="mt-2 text-sm text-secondary">
                  YouTube playlists have no track IDs, so songs are matched by title and some
                  matches may be wrong.
                </Text>
              )}
            </Stack>
          </Stack>
        </Stack>
      </OnSleeve>

      <Stack className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-10 sm:px-6 md:grid-cols-5">
        <Stack as="section" className="md:order-last md:col-span-2">
          <Heading level={2} className="text-2xl font-bold">Add it to your library</Heading>
          <Stack className="mt-4 space-y-3">
            {PLAYLIST_SERVICES.filter((service) => services[service].configured).map((service) => {
              const Logo = SERVICE_LOGO[service];
              const { connected, loading: checking } = services[service];
              return (
                <Button
                  key={service}
                  label={
                    connected
                      ? `Import to ${SERVICE_NAME[service]}`
                      : `Connect ${SERVICE_NAME[service]} to import`
                  }
                  icon={<Logo className="h-4 w-4" />}
                  variant={connected ? "primary" : "secondary"}
                  width="100%"
                  isDisabled={checking}
                  isLoading={checking}
                  onClick={() => (connected ? importTo(service) : connect(service))}
                />
              );
            })}

            <Text as="p" className="pt-1 text-sm text-secondary">
              This share link expires after 48 hours.
            </Text>
          </Stack>
        </Stack>

        <Stack as="section" className="min-w-0 md:col-span-3">
          <Heading level={2} className="text-2xl font-bold">Songs</Heading>
          <Stack
            as="ul"
            className="mt-4 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card"
          >
            {sharedPlaylist.tracks.map((track, index) => (
              <Stack
                as="li"
                key={index}
                direction="horizontal"
                align="center"
                className="gap-3 px-4 py-2.5"
              >
                {track.albumArt ? (
                  <Image
                    src={track.albumArt}
                    alt=""
                    width={40}
                    height={40}
                    unoptimized
                    className="h-10 w-10 shrink-0 object-cover"
                  />
                ) : (
                  <Stack className="h-10 w-10 shrink-0 items-center justify-center bg-muted">
                    <IconMusic size={18} className="text-secondary" />
                  </Stack>
                )}
                <Stack className="min-w-0 flex-1">
                  <Text as="p" className="truncate text-sm font-medium">{track.name}</Text>
                  <Text as="p" className="truncate text-sm text-secondary">
                    {[track.artist, track.album].filter(Boolean).join(", ")}
                  </Text>
                </Stack>
                {track.duration_ms && (
                  <Text className="text-sm tabular-nums text-secondary">
                    {formatDuration(track.duration_ms)}
                  </Text>
                )}
              </Stack>
            ))}
          </Stack>
        </Stack>
      </Stack>
      <DeezerConnectDialog {...deezerDialog} />
    </Stack>
  );
}
