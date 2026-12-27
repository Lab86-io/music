import type { Metadata } from "next";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/converter-hero", () => ({
  ConverterHero: ({ description }: { description: React.ReactNode }) => <p>{description}</p>,
}));

import PairPage, { generateMetadata } from "@/app/[pair]/page";
import { metadata as playlist } from "@/app/playlist-converter/page";
import { metadata as songlink } from "@/app/songlink-alternative/page";
import { metadata as soundiiz } from "@/app/soundiiz-alternative/page";
import { metadata as tunemymusic } from "@/app/tunemymusic-alternative/page";
import { GET as getLlmsTxt } from "@/app/llms.txt/route";
import { JsonLd } from "@/components/json-ld";
import { HOME_DESCRIPTION, HOME_TITLE, OFFER, pageMetadata } from "@/lib/seo";
import { CONVERSION_PAIRS } from "@/lib/seo-pairs";

const pairParams = (pair: string) => ({ params: Promise.resolve({ pair }) });

function expectOffer(metadata: Metadata) {
  const description = metadata.description ?? "";
  expect(description).toMatch(/^Completely free/);
  expect(description).toContain("No account needed.");
  expect(description).toContain("No ads.");
  // Search engines cut a description at approximately 160 characters.
  expect(description.length).toBeLessThanOrEqual(165);
  expect(metadata.openGraph).toMatchObject({ description, siteName: "Lab86 Music" });
  expect(metadata.twitter).toMatchObject({ description });
}

describe("search metadata", () => {
  it.each(CONVERSION_PAIRS.map((pair) => pair.slug))("states the offer on /%s", async (slug) => {
    const metadata = await generateMetadata(pairParams(slug));
    expectOffer(metadata);
    expect((metadata.title as { absolute: string }).absolute).toMatch(/: Free, No Account, No Ads$/);
    expect(metadata.alternates?.canonical).toBe(`/${slug}`);
  });

  it.each(Object.entries({ playlist, songlink, soundiiz, tunemymusic }))(
    "states the offer on the %s page",
    (_name, metadata) => expectOffer(metadata)
  );

  it("states the offer on the home page", () => {
    expectOffer(pageMetadata({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: "/" }));
  });
});

describe("page content", () => {
  it("states the offer in the text, because search engines can use it as the snippet", async () => {
    const html = renderToStaticMarkup(await PairPage(pairParams("deezer-to-tidal")));
    const text = new DOMParser().parseFromString(html, "text/html").body.textContent ?? "";
    expect(text).toContain(OFFER);
    expect(text).toContain("converter is completely free. No account needed. No ads.");
  });

  it("escapes structured data that comes from other services", () => {
    const html = renderToStaticMarkup(<JsonLd data={{ name: "</script><script>alert(1)" }} />);
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });

  it("gives AI assistants the offer and every conversion page", async () => {
    const text = await getLlmsTxt().text();
    expect(text).toContain(OFFER);
    for (const pair of CONVERSION_PAIRS) expect(text).toContain(`/${pair.slug})`);
  });
});
