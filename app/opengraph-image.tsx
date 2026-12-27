import { ogCard } from "@/lib/og-card";
import { OFFER, OG_SIZE, SITE_NAME } from "@/lib/seo";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = `${SITE_NAME}. ${OFFER}`;

export default function OpengraphImage() {
  return ogCard("Convert music links and playlists");
}
