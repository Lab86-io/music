"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Heading } from "@astryxdesign/core/Heading";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { ConverterHero } from "@/components/converter-hero";
import { DancingLetters } from "@/components/dancing-letters";
import { ConversionHistory } from "@/components/link-converter";
import { ServiceConnect } from "@/components/service-connect";

function Fact({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Stack className="gap-2">
      <Heading level={3} className="text-lg font-semibold">
        {title}
      </Heading>
      <Text as="p" className="leading-relaxed text-secondary">
        {children}
      </Text>
    </Stack>
  );
}

export default function HomePage() {
  const router = useRouter();

  // Check the Spotify session in the background and move signed-in users to
  // the dashboard. The page renders immediately — the old spinner gate made
  // the server-rendered HTML empty, which blocked search indexing.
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

  return (
    <Stack className="bg-body">
      <ConverterHero
        size="lg"
        title={
          <>
            I made a music converter. <DancingLetters text="I use it myself." />
          </>
        }
        description="Paste a song link and get the same song on Spotify, Apple Music, Deezer, TIDAL, YouTube Music and Amazon Music. Or just type its name. No account needed."
      />

      <Stack className="mx-auto w-full max-w-6xl gap-16 px-4 py-14 sm:px-6 sm:py-20">
        <ConversionHistory />

        <Stack as="section" className="grid gap-8 lg:grid-cols-5 lg:gap-12">
          <Stack className="gap-4 lg:col-span-2">
            <Heading level={2} className="text-balance text-4xl font-bold leading-tight">
              Move a whole playlist
            </Heading>
            <Text as="p" className="max-w-prose leading-relaxed text-secondary">
              Paste a public playlist link above to get a page you can share. Whoever opens it
              can import the playlist into their own account.
            </Text>
            <Text as="p" className="max-w-prose leading-relaxed text-secondary">
              To work from your own library, connect the services you use.
            </Text>
          </Stack>
          <Stack className="lg:col-span-3">
            <ServiceConnect />
          </Stack>
        </Stack>

        <Stack as="section" className="grid gap-8 border-t border-border pt-12 sm:grid-cols-3 sm:gap-10">
          <Fact title="It finds the same recording">
            Songs match by ISRC, the ID each recording gets when it&apos;s released. If a service
            doesn&apos;t share one, title, artist and album are compared instead, and you see how
            sure the match is.
          </Fact>
          <Fact title="Share pages last 48 hours">
            Send one to a friend who uses something else. They sign in on that page and the
            playlist lands in their library.
          </Fact>
          <Fact title="Your history stays with you">
            Links need no account, and your recent conversions are saved in this browser, not on
            a server.
          </Fact>
        </Stack>
      </Stack>
    </Stack>
  );
}
