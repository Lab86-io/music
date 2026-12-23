"use client";

import Image from "next/image";
import Link from "next/link";
import { HStack, Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { OnSleeve } from "@/components/surface";
import { ThemeToggle } from "@/components/theme-toggle";

/**
 * Minimal floating brand strip — the app is a single tool, so there is no
 * navigation. Just the wordmark (home link) and the theme toggle.
 */
export function Header() {
  return (
    <OnSleeve>
      <HStack
        as="header"
        justify="between"
        align="center"
        className="on-sleeve px-4 py-3 sm:px-6"
      >
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sleeve-yellow"
        >
          <Image
            src="/logo.png"
            alt=""
            width={34}
            height={28}
            className="rounded-sm"
          />
          <Text className="text-xl font-bold text-sleeve-yellow">
            Music
          </Text>
        </Link>
        <Stack>
          <ThemeToggle />
        </Stack>
      </HStack>
    </OnSleeve>
  );
}
