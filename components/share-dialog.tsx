"use client";

import { useState, useEffect } from "react";
import { toast } from "@/lib/toast";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Code } from "@astryxdesign/core/Code";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { Spinner } from "@astryxdesign/core/Spinner";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { IconCopy, IconCheck, IconShare } from "@tabler/icons-react";
import { SERVICE_LOGO } from "@/components/icons";
import { SERVICE_NAME, type LibraryPlaylist } from "@/lib/services";

interface ShareDialogProps {
  playlist: LibraryPlaylist;
  appleUserToken: string | null;
  onClose: () => void;
}

export function ShareDialog({ playlist, appleUserToken, onClose }: ShareDialogProps) {
  const Logo = SERVICE_LOGO[playlist.service];
  const [loading, setLoading] = useState(true);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const createShareLink = async () => {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch("/api/share", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceService: playlist.service,
            playlistId: playlist.id,
            playlistName: playlist.name,
            playlistImage: playlist.image,
            appleUserToken: playlist.service === "apple" ? appleUserToken : undefined,
          }),
        });

        const data = await response.json();

        if (!data.success) {
          throw new Error(data.error || "Failed to create share link");
        }

        setShareUrl(data.data.shareUrl);
      } catch (err) {
        console.error("Share link creation error:", err);
        setError(err instanceof Error ? err.message : "Failed to create share link");
      } finally {
        setLoading(false);
      }
    };

    createShareLink();
  }, [playlist, appleUserToken]);

  const handleCopy = async () => {
    if (!shareUrl) return;

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Link copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  return (
    <Dialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} width={480} purpose="info">
      <Layout
        height="auto"
        header={
          <DialogHeader
            title="Share playlist"
            subtitle="Create a link that works with every music service."
            startContent={<IconShare size={20} />}
            onOpenChange={() => onClose()}
          />
        }
        content={
          <LayoutContent padding={4} isScrollable={false}>
            <VStack gap={4}>
              <Card variant="muted" padding={3}>
                <HStack gap={3} vAlign="center">
                  <Logo className="h-5 w-5" />
                  <VStack gap={0}>
                    <Text type="label" maxLines={1}>{playlist.name}</Text>
                    <Text type="supporting">{SERVICE_NAME[playlist.service]} playlist</Text>
                  </VStack>
                </HStack>
              </Card>

              {loading && <Spinner size="lg" label="Creating share link…" />}

              {error && !loading && (
                <Banner
                  status="error"
                  title="Could not create the link"
                  description={error}
                  endContent={<Button label="Close" variant="secondary" onClick={onClose} />}
                />
              )}

              {shareUrl && !loading && (
                <VStack gap={4}>
                  <VStack gap={2}>
                    <Text type="label">Share link</Text>
                    <Card variant="muted" padding={3}>
                      <Code>{shareUrl}</Code>
                    </Card>
                  </VStack>
                  <Banner
                    status="info"
                    title="Works for 48 hours"
                    description="Anyone with the link can import the playlist until then."
                  />
                  <Button
                    label={copied ? "Copied!" : "Copy link"}
                    icon={copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                    onClick={handleCopy}
                    variant="primary"
                    width="100%"
                  />
                </VStack>
              )}
            </VStack>
          </LayoutContent>
        }
      />
    </Dialog>
  );
}
