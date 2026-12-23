"use client";

import { useEffect, useState, useCallback } from "react";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { Heading } from "@astryxdesign/core/Heading";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { toast } from "@/lib/toast";
import { Card, CardContent } from "@/components/ui/card";
import { OnSleeve } from "@/components/surface";
import { Button } from "@/components/ui/button";
import { ConversionProgress } from "@/components/conversion-progress";
import { TrackMatchReport } from "@/components/track-match-report";
import { 
  IconMusic, 
  IconLoader2, 
  IconX,
} from "@tabler/icons-react";
import {
  SpotifyLogo,
  AppleLogo,
  YouTubeMusicLogo,
  TidalLogo,
  DeezerLogo,
} from "@/components/icons";
import { DeezerConnectDialog } from "@/components/deezer-connect-dialog";

interface SharedPlaylist {
  id: string;
  playlistName: string;
  playlistImage?: string;
  sourceService: "spotify" | "apple" | "deezer" | "tidal" | "youtube";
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

const SERVICE_NAME: Record<SharedPlaylist["sourceService"], string> = {
  spotify: "Spotify",
  apple: "Apple Music",
  deezer: "Deezer",
  tidal: "TIDAL",
  youtube: "YouTube Music",
};

function formatDuration(ms?: number): string {
  if (!ms) return "";
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

interface MusicKitInstance {
  authorize: () => Promise<string>;
  unauthorize: () => Promise<void>;
  isAuthorized: boolean;
}

declare global {
  interface Window {
    MusicKit: {
      configure: (config: { developerToken: string; app: { name: string; build: string } }) => Promise<MusicKitInstance>;
      getInstance: () => MusicKitInstance;
    };
  }
}

interface SpotifySession {
  user: { id: string; name: string; email: string; image?: string };
  accessToken: string;
}

interface CurrentTrack {
  name: string;
  artist: string;
  status: "matched" | "not_found" | "low_confidence";
  matchedTo?: { name: string; artist: string };
  confidence?: number;
}

interface TrackMatchData {
  sourceTrack: { name: string; artist: string };
  targetTrack: { name: string; artist: string } | null;
  matchConfidence: number;
  matchMethod: "isrc" | "fuzzy" | "none";
}

interface ConversionResult {
  success: boolean;
  stats: {
    total: number;
    matched: number;
    isrcMatches: number;
    fuzzyMatches: number;
    unmatched: number;
    averageConfidence: number;
  };
  newPlaylistId: string;
  matches: TrackMatchData[];
}

export default function SharePageClient() {
  const params = useParams();
  const router = useRouter();
  const shareId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [sharedPlaylist, setSharedPlaylist] = useState<SharedPlaylist | null>(null);

  // Auth states
  const [spotifySession, setSpotifySession] = useState<SpotifySession | null>(null);
  const [spotifyLoading, setSpotifyLoading] = useState(true);
  const [appleConnected, setAppleConnected] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [appleUserToken, setAppleUserToken] = useState<string | null>(null);
  const [musicKit, setMusicKit] = useState<MusicKitInstance | null>(null);

  // Import states
  const [importing, setImporting] = useState(false);
  const [youtube, setYoutube] = useState<{ configured: boolean; connected: boolean }>({
    configured: false,
    connected: false,
  });
  const [tidal, setTidal] = useState<{ configured: boolean; connected: boolean }>({
    configured: false,
    connected: false,
  });
  const [deezer, setDeezer] = useState<{ configured: boolean; connected: boolean }>({
    configured: true,
    connected: false,
  });
  const [externalImporting, setExternalImporting] = useState<
    "youtube" | "tidal" | "deezer" | null
  >(null);
  const [deezerDialogOpen, setDeezerDialogOpen] = useState(false);
  const [importTarget, setImportTarget] = useState<"spotify" | "apple" | null>(null);
  
  // Streaming progress states
  const [conversionProgress, setConversionProgress] = useState<{ current: number; total: number } | undefined>();
  const [currentTrack, setCurrentTrack] = useState<CurrentTrack | undefined>();
  const [recentTracks, setRecentTracks] = useState<CurrentTrack[]>([]);
  const [conversionResult, setConversionResult] = useState<ConversionResult | undefined>();

  // YouTube availability (button only appears once OAuth is configured server-side)
  useEffect(() => {
    fetch("/api/youtube/status")
      .then((r) => r.json())
      .then((d) => setYoutube({ configured: !!d.configured, connected: !!d.connected }))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/tidal/status")
      .then((r) => r.json())
      .then((d) => setTidal({ configured: !!d.configured, connected: !!d.connected }))
      .catch(() => {});
    fetch("/api/deezer/status")
      .then((r) => r.json())
      .then((d) => setDeezer({ configured: !!d.configured, connected: !!d.connected }))
      .catch(() => {});
  }, []);

  const handleExternalImport = async (targetService: "youtube" | "tidal" | "deezer") => {
    if (!sharedPlaylist || externalImporting) return;
    const serviceName =
      targetService === "youtube"
        ? "YouTube Music"
        : targetService === "tidal"
          ? "TIDAL"
          : "Deezer";
    setExternalImporting(targetService);
    try {
      const response = await fetch(`/api/${targetService}/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: sharedPlaylist.playlistName,
          tracks: sharedPlaylist.tracks.map((t) => ({
            name: t.name,
            artist: t.artist,
            isrc: t.isrc,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        toast.error(data.error || `${serviceName} import failed`);
        return;
      }
      const summary = `Added ${data.added}/${data.total} tracks to ${serviceName}`;
      if (data.quotaExceeded) {
        toast.warning(`${summary}. Daily YouTube quota ran out; try the rest tomorrow.`);
      } else if (data.warning) {
        toast.warning(`${summary} (${data.warning})`);
      } else {
        toast.success(summary);
      }
      window.open(data.playlistUrl, "_blank");
    } catch {
      toast.error(`${serviceName} import failed`);
    } finally {
      setExternalImporting(null);
    }
  };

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

  // Fetch Spotify session
  useEffect(() => {
    const fetchSpotifySession = async () => {
      try {
        const response = await fetch("/api/spotify/session");
        const data = await response.json();
        if (data.session) {
          setSpotifySession(data.session);
        }
      } catch (error) {
        console.error("Failed to fetch Spotify session:", error);
      } finally {
        setSpotifyLoading(false);
      }
    };
    fetchSpotifySession();
  }, []);

  // Initialize MusicKit
  useEffect(() => {
    const initMusicKit = async () => {
      if (typeof window === "undefined" || !window.MusicKit) return;

      try {
        const response = await fetch("/api/apple/token");
        const data = await response.json();
        
        if (!data.success) return;

        const mk = await window.MusicKit.configure({
          developerToken: data.data.token,
          app: { name: "Lab86 Convert", build: "1.0.0" },
        });
        
        setMusicKit(mk);
        if (mk.isAuthorized) {
          setAppleConnected(true);
        }
      } catch (error) {
        console.error("Failed to initialize MusicKit:", error);
      }
    };

    const checkMusicKit = () => {
      if (window.MusicKit) {
        initMusicKit();
      } else {
        document.addEventListener("musickitloaded", initMusicKit);
      }
    };

    checkMusicKit();
    return () => {
      document.removeEventListener("musickitloaded", initMusicKit);
    };
  }, []);

  const connectSpotify = () => {
    // Pass current URL as return URL so we come back here after auth
    const returnUrl = encodeURIComponent(window.location.href);
    window.location.href = `/api/spotify/auth?returnUrl=${returnUrl}`;
  };

  const connectApple = useCallback(async () => {
    if (!musicKit) {
      toast.error("Apple Music is not available");
      return;
    }

    setAppleLoading(true);
    try {
      const token = await musicKit.authorize();
      setAppleUserToken(token);
      setAppleConnected(true);
      sessionStorage.setItem("appleUserToken", token);
      toast.success("Connected to Apple Music!");
    } catch (error) {
      console.error("Apple Music auth error:", error);
      toast.error("Failed to connect to Apple Music");
    } finally {
      setAppleLoading(false);
    }
  }, [musicKit]);

  const handleImport = async (target: "spotify" | "apple") => {
    setImporting(true);
    setImportTarget(target);
    setConversionProgress(undefined);
    setCurrentTrack(undefined);
    setRecentTracks([]);
    setConversionResult(undefined);

    try {
      const response = await fetch(`/api/share/${shareId}`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Accept": "text/event-stream",
        },
        body: JSON.stringify({
          targetService: target,
          appleUserToken: target === "apple" ? (appleUserToken || sessionStorage.getItem("appleUserToken")) : undefined,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Import failed");
      }

      // Handle SSE streaming
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("Failed to get response reader");
      }

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const dataStr = line.slice(6);
            try {
              const data = JSON.parse(dataStr);
              
              if (data.total !== undefined && data.current === undefined) {
                // Init event
                setConversionProgress({ current: 0, total: data.total });
              } else if (data.current !== undefined && data.track) {
                // Progress event
                setConversionProgress({ current: data.current, total: data.total });
                setCurrentTrack(data.track);
                setRecentTracks(prev => [data.track, ...prev].slice(0, 10));
              } else if (data.success !== undefined) {
                // Complete event
                setConversionResult({
                  success: data.success,
                  newPlaylistId: data.newPlaylistId,
                  stats: data.stats,
                  matches: data.matches || [],
                });
                
                if (data.success) {
                  toast.success(`Successfully imported "${sharedPlaylist?.playlistName}"!`);
                } else {
                  toast.error("Import failed. Please try again.");
                }
              } else if (data.error) {
                // Error event
                toast.error(data.error);
              }
            } catch {
              // Ignore parse errors
            }
          }
        }
      }
    } catch (error) {
      console.error("Import error:", error);
      toast.error(error instanceof Error ? error.message : "Failed to import playlist");
      setConversionResult(undefined);
    } finally {
      setImporting(false);
    }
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
              This share link doesn&apos;t exist or has already been claimed.
            </Text>
            <Button onClick={() => router.push("/dashboard")}>
              Go to dashboard
            </Button>
          </CardContent>
        </Card>
      </Stack>
    );
  }

  // Show conversion progress during import
  if (importing || conversionResult) {
    return (
      <Stack className="min-h-screen bg-body">
        <Stack className="container mx-auto px-4 py-8 max-w-4xl space-y-6">
          <ConversionProgress
            isConverting={importing}
            playlistName={sharedPlaylist.playlistName}
            sourceService={sharedPlaylist.sourceService}
            targetService={importTarget || "spotify"}
            progress={conversionProgress}
            currentTrack={currentTrack}
            recentTracks={recentTracks}
            result={conversionResult}
          />
          
          {/* Track Match Report for manual matching */}
          {conversionResult?.success && conversionResult.matches && conversionResult.matches.length > 0 && (
            <TrackMatchReport
              matches={conversionResult.matches}
              targetService={importTarget || "spotify"}
              playlistId={conversionResult.newPlaylistId}
              appleUserToken={importTarget === "apple" ? (appleUserToken || sessionStorage.getItem("appleUserToken") || undefined) : undefined}
            />
          )}
          
          {conversionResult?.success && (
            <Stack direction="horizontal" justify="center">
              <Button onClick={() => router.push("/dashboard")}>
                Go to dashboard
              </Button>
            </Stack>
          )}
        </Stack>
      </Stack>
    );
  }

  const spotifyConnected = !!spotifySession;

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
            {/* Spotify Button */}
            <Stack direction="horizontal" align="center" className="gap-3">
              {spotifyLoading ? (
                <Button disabled className="flex-1 gap-2">
                  <IconLoader2 className="h-4 w-4 animate-spin" />
                  Checking Spotify...
                </Button>
              ) : spotifyConnected ? (
                <Button
                  onClick={() => handleImport("spotify")}
                  disabled={importing}
                  className="flex-1 gap-2"
                >
                  {importing && importTarget === "spotify" ? (
                    <IconLoader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <SpotifyLogo className="h-4 w-4" />
                  )}
                  {importing && importTarget === "spotify" ? "Importing..." : "Import to Spotify"}
                </Button>
              ) : (
                <Button
                  onClick={connectSpotify}
                  variant="outline"
                  className="flex-1 gap-2"
                >
                  <SpotifyLogo className="h-4 w-4" />
                  Connect Spotify to import
                </Button>
              )}
            </Stack>

            {/* Apple Music Button */}
            <Stack direction="horizontal" align="center" className="gap-3">
              {appleLoading ? (
                <Button disabled className="flex-1 gap-2">
                  <IconLoader2 className="h-4 w-4 animate-spin" />
                  Connecting Apple Music...
                </Button>
              ) : appleConnected ? (
                <Button
                  onClick={() => handleImport("apple")}
                  disabled={importing}
                  className="flex-1 gap-2"
                >
                  {importing && importTarget === "apple" ? (
                    <IconLoader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <AppleLogo className="h-4 w-4" />
                  )}
                  {importing && importTarget === "apple" ? "Importing..." : "Import to Apple Music"}
                </Button>
              ) : (
                <Button
                  onClick={connectApple}
                  variant="outline"
                  className="flex-1 gap-2"
                >
                  <AppleLogo className="h-4 w-4" />
                  Connect Apple Music to import
                </Button>
              )}
            </Stack>

            {/* TIDAL Button (official OAuth) */}
            {tidal.configured && (
              <Stack direction="horizontal" align="center" className="gap-3">
                {tidal.connected ? (
                  <Button
                    onClick={() => handleExternalImport("tidal")}
                    disabled={Boolean(externalImporting) || importing}
                    className="flex-1 gap-2"
                  >
                    {externalImporting === "tidal" ? (
                      <IconLoader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <TidalLogo className="h-4 w-4" />
                    )}
                    {externalImporting === "tidal" ? "Importing..." : "Import to TIDAL"}
                  </Button>
                ) : (
                  <Button
                    onClick={() => {
                      const returnTo = encodeURIComponent(window.location.pathname);
                      window.location.href = `/api/tidal/auth?returnTo=${returnTo}`;
                    }}
                    variant="outline"
                    className="flex-1 gap-2"
                  >
                    <TidalLogo className="h-4 w-4" />
                    Connect TIDAL to import
                  </Button>
                )}
              </Stack>
            )}

            {/* YouTube Music Button (shown when OAuth is configured) */}
            {youtube.configured && (
              <Stack direction="horizontal" align="center" className="gap-3">
                {youtube.connected ? (
                  <Button
                    onClick={() => handleExternalImport("youtube")}
                    disabled={Boolean(externalImporting) || importing}
                    className="flex-1 gap-2"
                  >
                    {externalImporting === "youtube" ? (
                      <IconLoader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <YouTubeMusicLogo className="h-4 w-4" />
                    )}
                    {externalImporting === "youtube" ? "Importing..." : "Import to YouTube Music"}
                  </Button>
                ) : (
                  <Button
                    onClick={() => {
                      const returnTo = encodeURIComponent(window.location.pathname);
                      window.location.href = `/api/youtube/auth?returnTo=${returnTo}`;
                    }}
                    variant="outline"
                    className="flex-1 gap-2"
                  >
                    <YouTubeMusicLogo className="h-4 w-4" />
                    Connect YouTube to import
                  </Button>
                )}
              </Stack>
            )}

            {/* Deezer Button (advanced ARL connection) */}
            {deezer.configured && (
              <Stack direction="horizontal" align="center" className="gap-3">
                {deezer.connected ? (
                  <Button
                    onClick={() => handleExternalImport("deezer")}
                    disabled={Boolean(externalImporting) || importing}
                    className="flex-1 gap-2"
                  >
                    {externalImporting === "deezer" ? (
                      <IconLoader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <DeezerLogo className="h-4 w-4" />
                    )}
                    {externalImporting === "deezer" ? "Importing..." : "Import to Deezer"}
                  </Button>
                ) : (
                  <Button
                    onClick={() => setDeezerDialogOpen(true)}
                    variant="outline"
                    className="flex-1 gap-2"
                  >
                    <DeezerLogo className="h-4 w-4" />
                    Connect Deezer (advanced)
                  </Button>
                )}
              </Stack>
            )}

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
      <DeezerConnectDialog
        open={deezerDialogOpen}
        onOpenChange={setDeezerDialogOpen}
        onConnected={(userName) => {
          setDeezer((current) => ({ ...current, connected: true }));
          toast.success(userName ? `Connected to Deezer as ${userName}` : "Connected to Deezer");
        }}
      />
    </Stack>
  );
}
