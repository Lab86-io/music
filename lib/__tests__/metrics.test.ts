import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({}));
vi.mock("@/app/sitemap", () => ({ default: vi.fn() }));

import { getTicks } from "@/components/trend-chart";
import { pickPages, sectionOf, sumSections } from "@/lib/metrics";
import { canSeeMetrics } from "@/lib/metrics-access";
import { splitRange, sumDays, toPeriods } from "@/lib/metrics-view";

const day = (date: string, clicks: number, impressions: number, position = 1) => ({
  section: "all", date, clicks, impressions, position,
});

describe("saving Search Console data", () => {
  it("knows which part of the site a page is in", () => {
    expect(sectionOf("https://music.lab86.io/link/tidal/track/1")).toBe("songs");
    expect(sectionOf("https://music.lab86.io/spotify-to-tidal")).toBe("guides");
    expect(sectionOf("https://music.lab86.io/")).toBe("other");
  });

  it("weighs the average position by impressions", () => {
    const page = (id: number, impressions: number, position: number) => ({
      keys: ["2026-12-01", `https://music.lab86.io/link/tidal/track/${id}`],
      clicks: 1, impressions, position,
    });
    expect(sumSections([page(1, 90, 10), page(2, 10, 20)])).toEqual([
      { section: "songs", date: "2026-12-01", clicks: 2, impressions: 100, position: 11 },
    ]);
  });

  it("asks about unchecked pages first, then the oldest answers", () => {
    const checked = new Map([["old", new Date(1)], ["recent", new Date(2)]]);
    expect(pickPages(["recent", "old", "new"], checked, 2)).toEqual(["new", "old"]);
  });
});

describe("showing it", () => {
  it("has no rate or position without impressions", () => {
    expect(sumDays([])).toEqual({ clicks: 0, impressions: 0, ctr: null, position: null });
  });

  it("compares with the period before only when all of it is there", () => {
    const days = Array.from({ length: 60 }, (_, i) =>
      day(new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), 1, 10)
    );
    const month = splitRange(days, "28");
    expect([month.now.length, month.before?.length]).toEqual([28, 28]);
    expect(splitRange(days, "90")).toMatchObject({ start: days[0].date, before: null });
  });

  it("goes by date when days are missing", () => {
    const days = [day("2026-11-01", 1, 1), day("2026-12-28", 1, 1)];
    expect(splitRange(days, "28").now).toEqual([days[1]]);
  });

  it("works before there is any data", () => {
    for (const range of ["28", "all"] as const) {
      const { start, last, now } = splitRange([], range);
      expect(toPeriods(now, start, last).periods).toEqual([]);
    }
  });

  it.each([[0, 0], [10, 10], [3.2, 3.2]])("has a scale for a flat line at %d", (low, high) => {
    const ticks = getTicks(low, high);
    expect(ticks.length).toBeGreaterThan(1);
    expect(ticks[0]).toBeLessThanOrEqual(low);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(high);
  });

  it("counts a day Google left out as 0", () => {
    const { periods } = toPeriods(
      [day("2026-12-01", 5, 10), day("2026-12-03", 2, 10)], "2026-12-01", "2026-12-03"
    );
    expect(periods.map((period) => period.totals.clicks)).toEqual([5, 0, 2]);
  });

  it("uses whole weeks in long ranges, up to the last day", () => {
    const { step, periods } = toPeriods([day("2026-12-31", 7, 10)], "2026-01-01", "2026-12-31");
    expect(step).toBe(7);
    expect(periods.at(-1)).toMatchObject({ date: "2026-12-25", totals: { clicks: 7 } });
    expect(periods[0].date >= "2026-01-01").toBe(true);
  });
});

describe("the metrics password", () => {
  const login = (text: string) => `Basic ${Buffer.from(text).toString("base64")}`;
  afterEach(() => vi.unstubAllEnvs());

  it("lets in only the right one", () => {
    vi.stubEnv("METRICS_PASSWORD", "a:b");
    expect(canSeeMetrics(login("me:a:b"))).toBe(true);
    expect(canSeeMetrics(login("me:wrong"))).toBe(false);
    expect(canSeeMetrics(null)).toBe(false);
  });

  it("lets nobody in when none is set", () => {
    vi.stubEnv("METRICS_PASSWORD", "");
    expect(canSeeMetrics(login("me:"))).toBe(false);
  });
});
