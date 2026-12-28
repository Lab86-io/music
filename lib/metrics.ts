import { asc, count, desc, inArray, max, sql } from "drizzle-orm";
import sitemap from "@/app/sitemap";
import { db, indexDaily, pageIndex, searchDaily, type IndexDay, type SearchDay } from "@/lib/db";
import { hasSearchConsoleKey, openSearchConsole, type SearchRow } from "@/lib/search-console";
import type { Section } from "@/lib/metrics-view";
import { SEO_PAGES } from "@/lib/seo-pages";
import { CONVERSION_PAIRS } from "@/lib/seo-pairs";

type SearchConsole = Awaited<ReturnType<typeof openSearchConsole>>;

const DAY_MS = 24 * 60 * 60 * 1000;
/** As far back as Google goes. */
const HISTORY_DAYS = 480;
/** Google corrects its numbers for a few days. */
const REFRESH_DAYS = 7;
/** Google allows 2,000 a day. At once an hour this is 1,800. */
const PAGES_PER_RUN = 75;
const MIN_GAP_MS = 50 * 60 * 1000;
const INSPECT_AT_ONCE = 5;

const GUIDES = new Set([...CONVERSION_PAIRS, ...SEO_PAGES].map((page) => `/${page.slug}`));

export function sectionOf(url: string): Section {
  const { pathname } = new URL(url);
  if (pathname.startsWith("/link/")) return "songs";
  return GUIDES.has(pathname) ? "guides" : "other";
}

const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Adds up pages by section and day. The average position counts each impression once. */
export function sumSections(rows: SearchRow[]): SearchDay[] {
  const days = new Map<string, SearchDay>();
  for (const { keys, clicks, impressions, position } of rows) {
    const [date, url] = keys;
    const section = sectionOf(url);
    const day = days.get(`${section} ${date}`) ?? {
      section, date, clicks: 0, impressions: 0, position: 0,
    };
    const total = day.impressions + impressions;
    if (total) day.position = (day.position * day.impressions + position * impressions) / total;
    day.clicks += clicks;
    day.impressions = total;
    days.set(`${section} ${date}`, day);
  }
  return [...days.values()];
}

async function syncSearch(google: SearchConsole) {
  const [{ last }] = await db.select({ last: max(searchDaily.date) }).from(searchDaily);
  const now = Date.now();
  const start = last ? Date.parse(last) - REFRESH_DAYS * DAY_MS : now - HISTORY_DAYS * DAY_MS;
  const range = [toDay(start), toDay(now)] as const;
  const [totals, pages] = await Promise.all([
    google.query(...range, ["date"]),
    google.query(...range, ["date", "page"]),
  ]);
  const rows = [
    ...totals.map(({ keys, clicks, impressions, position }) => ({
      section: "all", date: keys[0], clicks, impressions, position,
    })),
    ...sumSections(pages),
  ];
  // One transaction, so a failure can't leave a gap that later runs would skip.
  await db.transaction(async (tx) => {
    for (let i = 0; i < rows.length; i += 1000) {
      await tx
        .insert(searchDaily)
        .values(rows.slice(i, i + 1000))
        .onConflictDoUpdate({
          target: [searchDaily.section, searchDaily.date],
          set: {
            clicks: sql`excluded.clicks`,
            impressions: sql`excluded.impressions`,
            position: sql`excluded.position`,
          },
        });
    }
  });
}

/**
 * The pages to ask about next: never checked first, then the oldest answers.
 * New ones go in random order, so the first days are a fair sample of the site.
 */
export function pickPages(urls: string[], checked: Map<string, Date>, amount: number): string[] {
  return urls
    .map((url) => ({ url, time: checked.get(url)?.getTime() ?? 0, random: Math.random() }))
    .sort((a, b) => a.time - b.time || a.random - b.random)
    .slice(0, amount)
    .map(({ url }) => url);
}

async function syncIndex(google: SearchConsole) {
  const known = await db
    .select({ url: pageIndex.url, checkedAt: pageIndex.checkedAt })
    .from(pageIndex);
  const checked = new Map(known.map((row) => [row.url, row.checkedAt]));
  // Each deploy starts a new timer, and the daily allowance is shared.
  const latest = known.reduce((time, row) => Math.max(time, row.checkedAt.getTime()), 0);
  if (Date.now() - latest < MIN_GAP_MS) return;

  const urls = (await sitemap()).map((entry) => entry.url);
  const queue = pickPages(urls, checked, PAGES_PER_RUN);
  let failure: unknown;
  await Promise.all(
    Array.from({ length: INSPECT_AT_ONCE }, async () => {
      for (let url = queue.shift(); url && !failure; url = queue.shift()) {
        try {
          const page = { ...(await google.inspect(url)), checkedAt: new Date() };
          await db
            .insert(pageIndex)
            .values({ url, ...page })
            .onConflictDoUpdate({ target: pageIndex.url, set: page });
        } catch (error) {
          failure = error;
        }
      }
    })
  );

  const inSitemap = new Set(urls);
  const gone = known.map((row) => row.url).filter((url) => !inSitemap.has(url));
  for (let i = 0; i < gone.length; i += 1000) {
    await db.delete(pageIndex).where(inArray(pageIndex.url, gone.slice(i, i + 1000)));
  }

  const [totals] = await db
    .select({
      checkedPages: count(),
      indexedPages: sql<number>`count(*) filter (where ${pageIndex.isIndexed})`.mapWith(Number),
    })
    .from(pageIndex);
  const today = { sitemapPages: urls.length, ...totals };
  await db
    .insert(indexDaily)
    .values({ date: toDay(Date.now()), ...today })
    .onConflictDoUpdate({ target: indexDaily.date, set: today });
  if (failure) throw failure;
}

/** Runs every hour. The two halves don't depend on each other. */
export async function syncMetrics() {
  if (!hasSearchConsoleKey()) return;
  try {
    const google = await openSearchConsole();
    const results = await Promise.allSettled([syncSearch(google), syncIndex(google)]);
    for (const result of results) {
      if (result.status === "rejected") console.error("Failed to update metrics:", result.reason);
    }
  } catch (error) {
    console.error("Failed to update metrics:", error);
  }
}

export interface Metrics {
  search: SearchDay[];
  index: IndexDay[];
  reasons: { reason: string; isIndexed: boolean; pages: number }[];
}

export async function loadMetrics(): Promise<Metrics> {
  const [search, index, reasons] = await Promise.all([
    db.select().from(searchDaily).orderBy(asc(searchDaily.date)),
    db.select().from(indexDaily).orderBy(asc(indexDaily.date)),
    db
      .select({ reason: pageIndex.reason, isIndexed: pageIndex.isIndexed, pages: count() })
      .from(pageIndex)
      .groupBy(pageIndex.reason, pageIndex.isIndexed)
      .orderBy(desc(count())),
  ]);
  return { search, index, reasons };
}
