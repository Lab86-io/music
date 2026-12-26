"use client";

import { useCallback, useEffect, useState } from "react";
import type { PlaylistService } from "@/lib/services";
import { toast } from "@/lib/toast";

interface MusicKitInstance {
  authorize: () => Promise<string>;
  unauthorize: () => Promise<void>;
  isAuthorized: boolean;
}

declare global {
  interface Window {
    MusicKit?: {
      configure: (config: {
        developerToken: string;
        app: { name: string; build: string };
      }) => Promise<MusicKitInstance>;
    };
  }
}

export interface ServiceStatus {
  /** Whether this server has what it needs to offer the service. */
  configured: boolean;
  connected: boolean;
  /** Still finding out, or busy signing in. */
  loading: boolean;
  /** When they signed in, if it was on this page. A new sign-in changes it. */
  connectedAt?: number;
  userName?: string;
  userImage?: string;
}

export type ServiceStatuses = Record<PlaylistService, ServiceStatus>;

const CHECKING: ServiceStatus = { configured: true, connected: false, loading: true };
// Not every deployment has these, so they stay hidden until the server says so.
const CHECKING_OPTIONAL: ServiceStatus = { ...CHECKING, configured: false };

// Kept for this browser session only, and the one token scripts can read:
// MusicKit hands it to the page, never to the server.
const APPLE_TOKEN_KEY = "appleUserToken";

async function fetchStatus(service: PlaylistService): Promise<ServiceStatus> {
  if (service === "spotify") {
    const { session } = await fetch("/api/spotify/session").then((r) => r.json());
    return {
      configured: true,
      connected: Boolean(session),
      loading: false,
      userName: session?.user.name || undefined,
      userImage: session?.user.image || undefined,
    };
  }
  const data = await fetch(`/api/${service}/status`).then((r) => r.json());
  return {
    configured: Boolean(data.configured),
    connected: Boolean(data.connected),
    loading: false,
    userName: data.userName,
  };
}

/**
 * Which services the visitor is signed in to, and how to change that.
 * `returnTo` is where a sign-in that leaves the site comes back to; by
 * default, the page it started from.
 */
export function useServices({ returnTo }: { returnTo?: string } = {}) {
  const [services, setServices] = useState<ServiceStatuses>({
    spotify: CHECKING,
    apple: CHECKING,
    tidal: CHECKING_OPTIONAL,
    youtube: CHECKING_OPTIONAL,
    deezer: CHECKING_OPTIONAL,
  });
  const [appleUserToken, setAppleUserToken] = useState<string | null>(null);
  const [musicKit, setMusicKit] = useState<MusicKitInstance | null>(null);
  const [deezerDialogOpen, setDeezerDialogOpen] = useState(false);

  const update = useCallback((service: PlaylistService, change: Partial<ServiceStatus>) => {
    setServices((current) => ({ ...current, [service]: { ...current[service], ...change } }));
  }, []);

  useEffect(() => {
    for (const service of ["spotify", "tidal", "youtube", "deezer"] as const) {
      fetchStatus(service).then(
        (status) => update(service, status),
        (error) => {
          console.error(`Couldn't check ${service}:`, error);
          update(service, { loading: false });
        }
      );
    }
  }, [update]);

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      if (!window.MusicKit) return;
      try {
        const response = await fetch("/api/apple/token");
        const data = await response.json();
        if (!data.success) {
          if (!cancelled) update("apple", { configured: response.status !== 503, loading: false });
          return;
        }
        const instance = await window.MusicKit.configure({
          developerToken: data.data.token,
          app: { name: "Lab86 Convert", build: "1.0.0" },
        });
        const storedToken = sessionStorage.getItem(APPLE_TOKEN_KEY);
        // MusicKit remembers a sign-in longer than we keep its token.
        if (!storedToken && instance.isAuthorized) await instance.unauthorize();
        if (cancelled) return;
        setMusicKit(instance);
        setAppleUserToken(storedToken);
        update("apple", { connected: Boolean(storedToken), loading: false });
      } catch (error) {
        console.error("Failed to initialize MusicKit:", error);
        if (!cancelled) update("apple", { loading: false });
      }
    };

    if (window.MusicKit) void init();
    else document.addEventListener("musickitloaded", init);
    return () => {
      cancelled = true;
      document.removeEventListener("musickitloaded", init);
    };
  }, [update]);

  const connectApple = useCallback(async () => {
    if (!musicKit) {
      toast.error("Apple Music isn't available right now. Reload the page to try again.");
      return;
    }
    update("apple", { loading: true });
    try {
      const token = await musicKit.authorize();
      sessionStorage.setItem(APPLE_TOKEN_KEY, token);
      setAppleUserToken(token);
      update("apple", { connected: true, loading: false, connectedAt: Date.now() });
      toast.success("Connected to Apple Music");
    } catch (error) {
      console.error("Apple Music authorization failed:", error);
      update("apple", { loading: false });
      toast.error("Apple Music wasn't connected");
    }
  }, [musicKit, update]);

  const connect = useCallback(
    (service: PlaylistService) => {
      if (service === "apple") return void connectApple();
      if (service === "deezer") return setDeezerDialogOpen(true);
      const back = encodeURIComponent(returnTo ?? window.location.pathname);
      const parameter = service === "spotify" ? "returnUrl" : "returnTo";
      window.location.href = `/api/${service}/auth?${parameter}=${back}`;
    },
    [connectApple, returnTo]
  );

  const disconnect = useCallback(
    async (service: PlaylistService) => {
      try {
        if (service === "apple") {
          sessionStorage.removeItem(APPLE_TOKEN_KEY);
          setAppleUserToken(null);
          update(service, { connected: false });
          // Without the token we are signed out, whatever MusicKit answers.
          await musicKit?.unauthorize().catch((error) => {
            console.error("MusicKit sign-out failed:", error);
          });
        } else {
          const route = service === "spotify" ? "session" : "status";
          const response = await fetch(`/api/${service}/${route}`, { method: "DELETE" });
          if (!response.ok) throw new Error(`Status ${response.status}`);
        }
        update(service, { connected: false, userName: undefined, userImage: undefined });
      } catch (error) {
        console.error(`Failed to disconnect ${service}:`, error);
        toast.error("Couldn't disconnect. Try again.");
      }
    },
    [musicKit, update]
  );

  return {
    services,
    connect,
    disconnect,
    appleUserToken,
    /** Props for the DeezerConnectDialog that `connect("deezer")` opens. */
    deezerDialog: {
      open: deezerDialogOpen,
      onOpenChange: setDeezerDialogOpen,
      onConnected: (userName?: string) => {
        update("deezer", { connected: true, connectedAt: Date.now(), userName });
        toast.success(userName ? `Connected to Deezer as ${userName}` : "Connected to Deezer");
      },
    },
  };
}
