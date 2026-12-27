"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Checks the Spotify session after the page shows, and moves signed-in users to the dashboard. */
export function SignedInRedirect() {
  const router = useRouter();

  useEffect(() => {
    const checkSession = async () => {
      try {
        const response = await fetch("/api/spotify/session");
        const data = await response.json();
        if (data.session) {
          router.replace("/dashboard");
        }
      } catch (error) {
        console.error("Failed to check session:", error);
      }
    };
    checkSession();
  }, [router]);

  return null;
}
