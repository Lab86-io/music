"use client";

import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { Stack } from "@astryxdesign/core/Stack";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { Text } from "@astryxdesign/core/Text";
import { DeezerConnectDialog } from "@/components/deezer-connect-dialog";
import { SERVICE_LOGO } from "@/components/icons";
import type { useServices } from "@/hooks/use-services";
import { SERVICE_TILE } from "@/lib/service-tiles";
import { PLAYLIST_SERVICES, SERVICE_NAME, type PlaylistService } from "@/lib/services";
import { cn } from "@/lib/utils";

const DESCRIPTION: Record<PlaylistService, string> = {
  spotify: "Move playlists in and out. Spotify only lets approved accounts connect",
  apple: "Move playlists in and out",
  tidal: "Move playlists into your account",
  youtube: "Move playlists in and out",
  deezer: "Move playlists in and out, using your browser session",
};

/** A row for each service, to sign in to it or out of it. */
export function ServiceConnect({
  services,
  connect,
  disconnect,
  deezerDialog,
}: ReturnType<typeof useServices>) {
  return (
    <>
      <Stack
        as="ul"
        className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card"
      >
        {PLAYLIST_SERVICES.filter((service) => services[service].configured).map((service) => {
          const { connected, loading, userName, userImage } = services[service];
          const name = SERVICE_NAME[service];
          const Logo = SERVICE_LOGO[service];
          return (
            <Stack
              key={service}
              as="li"
              direction="horizontal"
              align="center"
              className="gap-4 px-4 py-3.5 sm:px-5"
            >
              <Stack
                className={cn(
                  "h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-dark",
                  SERVICE_TILE[service]
                )}
              >
                <Logo className="h-4.5 w-4.5" />
              </Stack>
              <Stack className="min-w-0 flex-1">
                <Text as="p" className="font-semibold leading-snug">{name}</Text>
                <Stack direction="horizontal" align="center" className="gap-1.5 leading-snug">
                  {connected && <StatusDot variant="success" label="Connected" isPulsing />}
                  <Text color="secondary" className={cn("text-sm", connected && "truncate")}>
                    {connected
                      ? `Connected${userName ? ` as ${userName}` : ""}`
                      : DESCRIPTION[service]}
                  </Text>
                </Stack>
              </Stack>
              <Stack direction="horizontal" align="center" className="shrink-0 gap-2.5">
                {connected ? (
                  <>
                    {userImage && <Avatar size="sm" src={userImage} name={userName ?? name} />}
                    <Button
                      label="Disconnect"
                      aria-label={`Disconnect ${name}`}
                      onClick={() => disconnect(service)}
                      variant="ghost"
                      size="sm"
                    />
                  </>
                ) : (
                  <Button
                    label="Connect"
                    aria-label={`Connect ${name}`}
                    icon={<Logo className="h-4 w-4" />}
                    onClick={() => connect(service)}
                    isDisabled={loading}
                    isLoading={loading}
                    variant="primary"
                    size="sm"
                  />
                )}
              </Stack>
            </Stack>
          );
        })}
      </Stack>
      <DeezerConnectDialog {...deezerDialog} />
    </>
  );
}
