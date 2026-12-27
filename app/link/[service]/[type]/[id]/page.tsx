import type { Metadata } from "next";
import Image from "next/image";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { Record } from "@/components/record";
import { OnSleeve } from "@/components/surface";
import { ServiceRow, CopyPageUrlButton } from "./service-rows";
import { pageMetadata } from "@/lib/seo";
import { isPlaylistService, SERVICE_NAME } from "@/lib/services";
import { loadConversion, loadRelatedLinks, type PageParams } from "./conversion";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<PageParams>;
}): Promise<Metadata> {
  const resolvedParams = await params;
  const result = await loadConversion(resolvedParams);
  if (!result) return { title: "Link not found", robots: { index: false } };
  const { source, type } = result;
  const canonical = `/link/${resolvedParams.service}/${resolvedParams.type}/${resolvedParams.id}`;
  const title =
    type === "artist" ? source.title : `${source.title} by ${source.artist}`;
  const description = `Find ${title} on Spotify, Apple Music, Deezer, TIDAL, YouTube Music, and Amazon Music. These links are completely free. No account needed. No ads.`;
  // The card image comes from the opengraph-image route.
  return pageMetadata({
    title,
    description,
    path: canonical,
    hasOwnCard: true,
    cardType: type === "track" ? "music.song" : type === "album" ? "music.album" : "website",
  });
}

export default async function UniversalLinkPage({
  params,
}: {
  params: Promise<PageParams>;
}) {
  const resolvedParams = await params;
  const result = await loadConversion(resolvedParams);
  if (!result) notFound();

  const { source, links, type, sourceService, sourceGone } = result;
  const related = await loadRelatedLinks(resolvedParams, source);

  const pageUrl = `https://music.lab86.io/link/${resolvedParams.service}/${resolvedParams.type}/${resolvedParams.id}`;
  const musicJsonLd =
    type === "track"
      ? {
          "@context": "https://schema.org",
          "@type": "MusicRecording",
          name: source.title,
          url: pageUrl,
          ...(source.artist ? { byArtist: { "@type": "MusicGroup", name: source.artist } } : {}),
          ...(source.album ? { inAlbum: { "@type": "MusicAlbum", name: source.album } } : {}),
          ...(source.artworkUrl ? { image: source.artworkUrl } : {}),
        }
      : type === "album"
        ? {
            "@context": "https://schema.org",
            "@type": "MusicAlbum",
            name: source.title,
            url: pageUrl,
            ...(source.artist ? { byArtist: { "@type": "MusicGroup", name: source.artist } } : {}),
            ...(source.artworkUrl ? { image: source.artworkUrl } : {}),
          }
        : {
            "@context": "https://schema.org",
            "@type": "MusicGroup",
            name: source.title,
            url: pageUrl,
            ...(source.genres?.length ? { genre: source.genres } : {}),
            ...(source.artworkUrl ? { image: source.artworkUrl } : {}),
          };

  // Source first, then the other services in engine order
  const rows = [
    ...(sourceGone
      ? []
      : [{ service: sourceService, url: source.url, kind: "direct" as const, isSource: true }]),
    ...links.map((link) => ({
      service: link.service,
      url: link.url,
      kind: link.kind,
      isSource: false,
    })),
  ];

  return (
    <Stack className="min-h-screen bg-body">
      <JsonLd data={musicJsonLd} />
      <OnSleeve>
        <Stack className="on-sleeve px-4 pb-16 pt-10 sm:pt-14">
          <Stack className="mx-auto w-full max-w-md items-center">
            {source.artworkUrl && (
              <Stack className="relative mr-18">
                <Record
                  label={{ title: source.title, byline: type === "artist" ? undefined : source.artist }}
                  spinning={false}
                  className="absolute inset-y-0 left-1/3"
                />
                <Image
                  src={source.artworkUrl}
                  alt={source.title}
                  width={224}
                  height={224}
                  priority
                  className="relative h-56 w-56 object-cover shadow-med"
                />
              </Stack>
            )}

            <Heading
              level={1}
              className="mt-8 text-balance text-center text-4xl font-bold leading-tight text-sleeve-yellow"
            >
              {source.title}
            </Heading>
            <Text as="p" className="mt-2 text-balance text-center text-primary">
              {type === "artist"
                ? "Artist"
                : type === "track" && source.album
                  ? `${source.artist}, from ${source.album}`
                  : source.artist}
            </Text>
          </Stack>
        </Stack>
      </OnSleeve>

      <Stack className="mx-auto w-full max-w-md px-4 pb-16">
        <Stack
          as="ul"
          className="relative z-10 -mt-8 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card"
        >
          {rows.map((row) => (
            <ServiceRow key={row.service} {...row} />
          ))}
        </Stack>

        {sourceGone && isPlaylistService(sourceService) && (
          <Text as="p" className="mt-4 text-center text-sm text-secondary">
            {SERVICE_NAME[sourceService]} no longer has this {type}. You can still find it here.
          </Text>
        )}

        <CopyPageUrlButton className="mt-6" />

        {related.length > 0 && (
          <Stack className="mt-12 gap-3">
            <Heading level={2} className="text-lg font-semibold">
              More songs
            </Heading>
            <Stack
              as="ul"
              className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card"
            >
              {related.map((song) => (
                <Stack as="li" key={song.path} className="px-4 py-3">
                  <Link href={song.path} type="inherit" className="truncate text-sm font-medium text-primary hover:underline">
                    {song.title}
                  </Link>
                  {song.artist && (
                    <Text type="supporting" color="secondary" className="truncate">
                      {song.artist}
                    </Text>
                  )}
                </Stack>
              ))}
            </Stack>
          </Stack>
        )}

        <Text as="p" className="mt-10 text-center text-sm text-secondary">
          Made with{" "}
          <Link href="/" type="inherit" className="font-medium text-primary hover:underline">
            Lab86 Convert
          </Link>
          . Paste any music link, get every service.
        </Text>
      </Stack>
    </Stack>
  );
}
