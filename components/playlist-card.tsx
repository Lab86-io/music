"use client";

import Image from "next/image";
import { IconMusic, IconShare2 } from "@tabler/icons-react";
import { AspectRatio } from "@astryxdesign/core/AspectRatio";
import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { Heading } from "@astryxdesign/core/Heading";
import { Overlay } from "@astryxdesign/core/Overlay";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { MediaTheme } from "@astryxdesign/core/theme";
import { SERVICE_LOGO } from "@/components/icons";
import { SERVICE_NAME, type LibraryPlaylist, type PlaylistService } from "@/lib/services";

export interface ConvertTarget {
  service: PlaylistService;
  /** Offered, but the visitor has to sign in to it first. */
  needsConnection?: boolean;
}

interface PlaylistCardProps {
  playlist: LibraryPlaylist;
  onConvert: (playlist: LibraryPlaylist, target: PlaylistService) => void;
  onShare: (playlist: LibraryPlaylist) => void;
  /** Destinations offered on hover, in order. */
  targets: ConvertTarget[];
  /** An import is running, so nothing else can start. */
  busy?: boolean;
}

export function PlaylistCard({ playlist, onConvert, onShare, targets, busy }: PlaylistCardProps) {
  const { name, image, trackCount } = playlist;

  return (
    <VStack gap={2}>
      <AspectRatio ratio={1} fit="cover">
        <Overlay
          showOn="hover-or-focus"
          position="bottom"
          align="end"
          scrim="dark"
          content={
            <MediaTheme mode="dark">
              <HStack gap={1.5} wrap="wrap" hAlign="end">
                <Button
                  label="Create a 48-hour share link"
                  icon={<IconShare2 size={14} />}
                  isIconOnly
                  onClick={() => onShare(playlist)}
                  isDisabled={busy}
                  variant="ghost"
                  size="sm"
                  tooltip="Create a 48-hour share link"
                />
                {targets.map(({ service, needsConnection }) => {
                  const Logo = SERVICE_LOGO[service];
                  const label = needsConnection
                    ? `Connect ${SERVICE_NAME[service]} first`
                    : `Convert to ${SERVICE_NAME[service]}`;
                  return (
                    <Button
                      key={service}
                      label={label}
                      icon={<Logo className="h-4 w-4" />}
                      isIconOnly
                      isDisabled={busy || needsConnection}
                      onClick={() => onConvert(playlist, service)}
                      variant="ghost"
                      size="sm"
                      tooltip={label}
                    />
                  );
                })}
              </HStack>
            </MediaTheme>
          }
        >
        {image ? (
          // Covers come from many hosts, which the image optimizer would refuse.
          <Image
            src={image}
            alt=""
            fill
            unoptimized
            className="object-cover"
            sizes="(max-width: 640px) 45vw, (max-width: 1280px) 25vw, 200px"
          />
        ) : (
          <Center height="100%" axis="both" className="bg-muted">
            <IconMusic size={32} className="text-secondary/50" />
          </Center>
        )}
        </Overlay>
      </AspectRatio>
      <VStack gap={0}>
        <Heading level={3} maxLines={1}>
          {name}
        </Heading>
        <Text type="supporting">
          {trackCount ? `${trackCount} ${trackCount === 1 ? "track" : "tracks"}` : "Playlist"}
        </Text>
      </VStack>
    </VStack>
  );
}
