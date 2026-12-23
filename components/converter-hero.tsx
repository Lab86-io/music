"use client";

import { useState } from "react";
import { Heading } from "@astryxdesign/core/Heading";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { LinkConverter, type ConverterStatus } from "@/components/link-converter";
import { Record, type RecordLabel } from "@/components/record";
import { OnSleeve } from "@/components/surface";
import { cn } from "@/lib/utils";

const BLANK_LABEL: RecordLabel = { title: "Your song", byline: "on every service" };

function labelFor({ isConverting, result }: ConverterStatus): RecordLabel {
  if (isConverting || !result) return BLANK_LABEL;
  if (result.kind === "playlist") {
    return { title: result.playlistName, byline: `${result.trackCount} tracks` };
  }
  const meta = result.primary?.metadata ?? result.source;
  return {
    title: meta.title,
    byline: result.type === "artist" ? undefined : meta.artist,
  };
}

/** The sleeve: headline and converter on the left, the record on the right. */
export function ConverterHero({
  title,
  description,
  size = "md",
  initialUrl,
}: {
  title: React.ReactNode;
  description: React.ReactNode;
  size?: "md" | "lg";
  initialUrl?: string;
}) {
  const [status, setStatus] = useState<ConverterStatus>({ isConverting: false, result: null });

  return (
    <OnSleeve>
      <Stack as="section" className="on-sleeve relative overflow-hidden">
        <Stack
          className={cn(
            "relative mx-auto w-full max-w-6xl px-4 pt-8 sm:px-6 lg:pb-20 lg:pt-14",
            size === "lg" ? "lg:min-h-152" : "lg:min-h-112"
          )}
        >
          <Stack className="relative z-10 w-full lg:max-w-2xl">
            <Heading
              level={1}
              className={cn(
                "text-balance font-bold leading-none text-sleeve-yellow",
                size === "lg" ? "hero-title-lg" : "hero-title"
              )}
            >
              {title}
            </Heading>
            <Text as="p" className="mt-5 max-w-xl text-lg leading-relaxed text-primary">
              {description}
            </Text>
            <Stack className="mt-8">
              <LinkConverter initialUrl={initialUrl} onStatusChange={setStatus} />
            </Stack>
          </Stack>
          <Record
            label={labelFor(status)}
            spinning={status.isConverting}
            className="hero-record"
          />
        </Stack>
      </Stack>
    </OnSleeve>
  );
}
