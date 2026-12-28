import { expect, it, vi } from "vitest";

const getRecentUniversalLinks = vi.hoisted(() => vi.fn());
vi.mock("@/lib/universal-links", () => ({ getRecentUniversalLinks }));

import robots from "@/app/robots";
import sitemap, { dynamic } from "@/app/sitemap";
import { metadata as home } from "@/app/page";
import { metadata as dashboard } from "@/app/dashboard/layout";

it("lists every saved song page in the sitemap", async () => {
  getRecentUniversalLinks.mockResolvedValue([{ service: "tidal", type: "track", itemId: "1" }]);
  const urls = (await sitemap()).map((entry) => entry.url);
  expect(urls).toContain("https://music.lab86.io/");
  expect(urls).toContain("https://music.lab86.io/link/tidal/track/1");
});

it("fails instead of serving a sitemap without the song pages", async () => {
  // The build has no database, so a sitemap made there would leave them out.
  expect(dynamic).toBe("force-dynamic");
  getRecentUniversalLinks.mockRejectedValue(new Error("database down"));
  await expect(sitemap()).rejects.toThrow("database down");
});

it("lets crawlers open the pages that say noindex", () => {
  expect(dashboard.robots).toMatchObject({ index: false });
  expect(robots().rules).toEqual([{ userAgent: "*", allow: "/", disallow: ["/api/"] }]);
});

it("sets the home page as its own canonical", () => {
  expect(home.alternates?.canonical).toBe("/");
});
