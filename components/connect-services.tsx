"use client";

import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { DeezerConnectDialog } from "@/components/deezer-connect-dialog";
import { ServiceConnect } from "@/components/service-connect";
import { useServices } from "@/hooks/use-services";

/** The part of the home page that depends on the visitor's sign-ins. */
export function ConnectServices() {
  const { deezerDialog, ...account } = useServices({ returnTo: "/dashboard" });
  const connected = Object.values(account.services).some((service) => service.connected);

  return (
    <>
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
          {connected && (
            <Stack direction="horizontal">
              <Button label="Open your library" variant="primary" href="/dashboard" />
            </Stack>
          )}
        </Stack>
        <Stack className="lg:col-span-3">
          <ServiceConnect {...account} />
        </Stack>
      </Stack>
      <DeezerConnectDialog {...deezerDialog} />
    </>
  );
}
