import { notFound } from "next/navigation";
import { ogCard } from "@/lib/og-card";
import { OFFER, OG_SIZE, SITE_NAME } from "@/lib/seo";
import { findPair } from "@/lib/seo-pairs";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = `${SITE_NAME}. ${OFFER}`;

export default async function OpengraphImage({ params }: { params: Promise<{ pair: string }> }) {
  const pair = findPair((await params).pair);
  if (!pair) notFound();
  return ogCard(`Convert ${pair.from.name} to ${pair.to.name}`);
}
