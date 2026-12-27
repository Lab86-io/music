import type { Metadata } from "next";
import { Stack } from "@astryxdesign/core/Stack";
import { ConverterHero } from "@/components/converter-hero";
import { ConversionHistory } from "@/components/link-converter";
import { OFFER, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Convert a Music Link: Free, No Account, No Ads",
  description: `${OFFER} Convert song, album, and artist links between Spotify, Apple Music, Deezer, TIDAL, YouTube Music, and Amazon Music.`,
  path: "/convert",
});

function extractUrl(params: { [key: string]: string | string[] | undefined }): string | undefined {
  const direct = typeof params.url === "string" ? params.url : undefined;
  if (direct?.startsWith("http")) return direct;
  // Android share sheets often put the link inside shared text
  const text = typeof params.text === "string" ? params.text : "";
  const match = text.match(/https?:\/\/\S+/);
  return match?.[0];
}

export default async function ConvertPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sharedUrl = extractUrl(await searchParams);
  return (
    <Stack className="min-h-screen bg-body">
      <ConverterHero
        title="Convert a link"
        description={`One link in, every service out. Playlists become 48-hour share links. ${OFFER}`}
        initialUrl={sharedUrl}
      />
      <ConversionHistory className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6" />
    </Stack>
  );
}
