"use client";

import { useEffect, useRef, useState } from "react";
import { IconRefresh, IconSearch } from "@tabler/icons-react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { Stack } from "@astryxdesign/core/Stack";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ConversionProgress } from "@/components/conversion-progress";
import { DeezerConnectDialog } from "@/components/deezer-connect-dialog";
import { SERVICE_LOGO } from "@/components/icons";
import { LinkConverter } from "@/components/link-converter";
import { PlaylistCard, type ConvertTarget } from "@/components/playlist-card";
import { PlaylistSkeletonList } from "@/components/playlist-skeleton";
import { ServiceConnect } from "@/components/service-connect";
import { ShareDialog } from "@/components/share-dialog";
import { useImport } from "@/hooks/use-import";
import { useServices } from "@/hooks/use-services";
import {
  isLibraryService,
  LIBRARY_SERVICES,
  PLAYLIST_SERVICES,
  SERVICE_NAME,
  type LibraryPlaylist,
  type LibraryService,
  type PlaylistService,
} from "@/lib/services";

interface Library {
  loading: boolean;
  playlists: LibraryPlaylist[];
  error?: string;
}

/** Lower case, without accents or punctuation, in any script. */
function normalizeForSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .trim();
}

async function fetchLibrary(
  service: LibraryService,
  appleUserToken: string | null
): Promise<Library> {
  try {
    const response = await fetch(`/api/library?service=${service}`, {
      headers: service === "apple" && appleUserToken ? { "Music-User-Token": appleUserToken } : {},
    });
    const data = await response.json();
    return data.success
      ? { loading: false, playlists: data.data }
      : { loading: false, playlists: [], error: data.error };
  } catch (error) {
    console.error(`Failed to load ${service} playlists:`, error);
    return { loading: false, playlists: [], error: "Check your connection and try again." };
  }
}

/**
 * Loads libraries for as long as the page is open. It keeps the Apple Music
 * token itself, because an import refreshes a library long after it started,
 * and the visitor may have signed in again since.
 */
function createLibraryLoader() {
  const latest = new Map<LibraryService, symbol>();
  let appleToken: string | null = null;
  return {
    setAppleToken(token: string | null) {
      appleToken = token;
    },
    /** Null when a newer request for the same library has started since. */
    async load(service: LibraryService): Promise<Library | null> {
      const request = Symbol(service);
      latest.set(service, request);
      const library = await fetchLibrary(service, appleToken);
      return latest.get(service) === request ? library : null;
    },
  };
}

export default function DashboardPage() {
  const { deezerDialog, ...account } = useServices();
  const { services, appleUserToken } = account;
  const { job, start, clear } = useImport();
  const [libraries, setLibraries] = useState<Partial<Record<LibraryService, Library>>>({});
  const [chosenTab, setChosenTab] = useState<LibraryService | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sharing, setSharing] = useState<LibraryPlaylist | null>(null);

  const converting = job?.status === "running";
  const configured = PLAYLIST_SERVICES.filter((service) => services[service].configured);
  const connected = configured.filter((service) => services[service].connected);
  const tabs = LIBRARY_SERVICES.filter((service) => services[service].connected);
  const activeTab = chosenTab && tabs.includes(chosenTab) ? chosenTab : tabs[0];
  const checking = configured.some((service) => services[service].loading);

  const store = (service: LibraryService, library: Library | null) => {
    if (library) setLibraries((current) => ({ ...current, [service]: library }));
  };

  const [loader] = useState(createLibraryLoader);
  useEffect(() => loader.setAppleToken(appleUserToken), [loader, appleUserToken]);

  const refresh = async (service: LibraryService) => {
    setLibraries((current) => ({
      ...current,
      [service]: { playlists: current[service]?.playlists ?? [], loading: true },
    }));
    store(service, await loader.load(service));
  };

  // Load a library when its service connects or reconnects. A string, so that
  // the effect runs only when a connection changes.
  const connections = tabs.map((s) => `${s}:${services[s].connectedAt ?? ""}`).join();
  const loadedConnections = useRef<string[]>([]);
  useEffect(() => {
    const current = connections.split(",");
    for (const connection of current) {
      const service = connection.split(":")[0];
      if (!isLibraryService(service) || loadedConnections.current.includes(connection)) continue;
      void loader.load(service).then((library) => store(service, library));
    }
    loadedConnections.current = current;
  }, [connections, loader]);

  const library = activeTab && libraries[activeTab];
  const query = normalizeForSearch(searchQuery);
  const visiblePlaylists = (library?.playlists ?? []).filter(({ name, description }) =>
    normalizeForSearch(`${name} ${description ?? ""}`).includes(query)
  );

  const targets: ConvertTarget[] = configured
    .filter((service) => service !== activeTab)
    .map((service) => ({ service, needsConnection: !services[service].connected }));

  const convert = async (playlist: LibraryPlaylist, target: PlaylistService) => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    const result = await start(
      `/api/${target}/import`,
      {
        name: playlist.name,
        source: { service: playlist.service, playlistId: playlist.id },
        appleUserToken,
      },
      { playlistName: playlist.name, source: playlist.service, target }
    );
    // Show the new playlist in that service's library too.
    if (result && isLibraryService(target)) void refresh(target);
  };

  return (
    <>
      <Stack className="min-h-screen bg-body">
        <Stack className="mx-auto w-full max-w-6xl px-4 pb-16 pt-8 sm:px-6">
          <Stack
            direction="horizontal"
            align="end"
            justify="between"
            wrap="wrap"
            className="mb-5 gap-x-6 gap-y-1"
          >
            <Heading level={1} className="text-3xl font-bold">Your library</Heading>
            {connected.length > 0 && (
              <Text className="text-sm text-secondary">
                Connected to {connected.map((service) => SERVICE_NAME[service]).join(", ")}
              </Text>
            )}
          </Stack>

          <Stack className="mb-4">
            <LinkConverter compact />
          </Stack>

          {job && (
            <Stack as="section" className="mb-6 gap-1.5">
              <Stack direction="horizontal" align="center" justify="between">
                <Heading level={2} className="text-base font-semibold">
                  {converting ? "Converting playlist" : "Last conversion"}
                </Heading>
                <Button
                  label={converting ? "Cancel" : "Dismiss"}
                  variant="ghost"
                  size="sm"
                  onClick={clear}
                />
              </Stack>
              <ConversionProgress job={job} appleUserToken={appleUserToken} />
            </Stack>
          )}

          {/* Open until there is a library to show, then out of its way. */}
          <Stack className="mb-4">
            {tabs.length > 0 ? (
              <Collapsible
                trigger={<Text weight="medium">Manage services</Text>}
                defaultIsOpen={false}
              >
                <ServiceConnect {...account} />
              </Collapsible>
            ) : (
              <Stack className="gap-4">
                <ServiceConnect {...account} />
                {!checking && (
                  <Text as="p" className="text-sm text-secondary">
                    {connected.length > 0
                      ? `${SERVICE_NAME[connected[0]]} is ready. Now connect the service your playlists are on, or paste a public playlist link above.`
                      : "Connect a service to see your playlists here. To convert a public playlist, paste its link above."}
                  </Text>
                )}
              </Stack>
            )}
          </Stack>

          {activeTab && (
            <Stack className="gap-3">
              <Stack
                direction="horizontal"
                align="center"
                justify="between"
                wrap="wrap"
                className="sticky top-14 z-20 -mx-1 mt-1 gap-2 border-b border-border bg-body/90 px-1 backdrop-blur"
              >
                <TabList
                  value={activeTab}
                  onChange={(value) => setChosenTab(value as LibraryService)}
                  size="sm"
                >
                  {tabs.map((service) => {
                    const Logo = SERVICE_LOGO[service];
                    const count = libraries[service]?.playlists.length;
                    return (
                      <Tab
                        key={service}
                        value={service}
                        label={SERVICE_NAME[service]}
                        icon={<Logo className="h-4 w-4" />}
                        endContent={count ? <Badge label={count} /> : undefined}
                      />
                    );
                  })}
                </TabList>
                <Stack direction="horizontal" align="center" className="gap-1.5">
                  <Button
                    label="Refresh playlists"
                    tooltip="Refresh playlists"
                    isIconOnly
                    icon={<IconRefresh size={14} />}
                    onClick={() => refresh(activeTab)}
                    isLoading={library?.loading}
                    variant="ghost"
                    size="sm"
                  />
                  <TextInput
                    label="Search playlists"
                    isLabelHidden
                    placeholder="Search…"
                    value={searchQuery}
                    onChange={setSearchQuery}
                    startIcon={<IconSearch size={14} />}
                    hasClear
                    size="sm"
                    width={176}
                  />
                </Stack>
              </Stack>

              {visiblePlaylists.length > 0 || !library || library.loading ? (
                <Stack className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                  {visiblePlaylists.length > 0 ? (
                    visiblePlaylists.map((playlist) => (
                      <PlaylistCard
                        key={playlist.id}
                        playlist={playlist}
                        targets={targets}
                        onConvert={convert}
                        onShare={setSharing}
                        busy={converting}
                      />
                    ))
                  ) : (
                    <PlaylistSkeletonList count={6} />
                  )}
                </Stack>
              ) : library.error ? (
                <EmptyState
                  title={`Couldn't load your ${SERVICE_NAME[activeTab]} playlists`}
                  description={library.error}
                  actions={
                    <>
                      <Button label="Try again" onClick={() => refresh(activeTab)} />
                      <Button
                        label={`Reconnect ${SERVICE_NAME[activeTab]}`}
                        variant="ghost"
                        onClick={() => account.connect(activeTab)}
                      />
                    </>
                  }
                />
              ) : (
                <EmptyState
                  title={searchQuery ? "No playlists match your search" : "No playlists yet"}
                  description={
                    searchQuery
                      ? "Try another name."
                      : `Playlists you make in ${SERVICE_NAME[activeTab]} show up here.`
                  }
                />
              )}
            </Stack>
          )}
        </Stack>
      </Stack>

      <DeezerConnectDialog {...deezerDialog} />
      {sharing && (
        <ShareDialog
          playlist={sharing}
          appleUserToken={appleUserToken}
          onClose={() => setSharing(null)}
        />
      )}
    </>
  );
}
