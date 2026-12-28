import type { SearchDay } from "@/lib/db/schema";

/** Turns saved days into what the metrics page draws. Safe to use in the browser. */

export const SECTIONS = {
  songs: "Song pages",
  guides: "Guides",
  other: "Home and other",
} as const;
export type Section = keyof typeof SECTIONS;

export const RANGES = { "28": "28 days", "90": "3 months", "365": "12 months", all: "All" } as const;
export type Range = keyof typeof RANGES;

export interface Totals {
  clicks: number;
  impressions: number;
  /** Null without impressions: no rate or position exists then. */
  ctr: number | null;
  position: number | null;
}

export interface Point {
  /** The first day this point covers, as YYYY-MM-DD. */
  date: string;
  value: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

export function sumDays(days: SearchDay[]): Totals {
  let clicks = 0;
  let impressions = 0;
  let weighted = 0;
  for (const day of days) {
    clicks += day.clicks;
    impressions += day.impressions;
    weighted += day.position * day.impressions;
  }
  return {
    clicks,
    impressions,
    ctr: impressions ? clicks / impressions : null,
    position: impressions ? weighted / impressions : null,
  };
}

/**
 * The chosen days up to the last one we have, and as many before them.
 * `before` is null if we don't have them all. `days` must be in order.
 */
export function splitRange<Day extends { date: string }>(days: Day[], range: Range) {
  const first = days[0]?.date ?? "";
  const last = days.at(-1)?.date ?? "";
  if (range === "all" || !last) return { start: first, last, now: days, before: null };
  const length = Number(range);
  const start = addDays(last, 1 - length);
  const beforeStart = addDays(start, -length);
  return {
    start: start < first ? first : start,
    last,
    now: days.filter((day) => day.date >= start),
    before:
      beforeStart < first
        ? null
        : days.filter((day) => day.date >= beforeStart && day.date < start),
  };
}

/** Single days get too noisy to read past this many. */
const MAX_DAILY_POINTS = 120;

/**
 * One entry per day, or per full week in long ranges: a few leftover days shown
 * as a week would look like a crash. Google leaves out days without data; those are 0.
 */
export function toPeriods(days: SearchDay[], start: string, last: string) {
  if (!days.length) return { step: 1, periods: [] };
  const byDate = new Map(days.map((day) => [day.date, day]));
  const length = Math.round((Date.parse(last) - Date.parse(start)) / DAY_MS) + 1;
  const step = length > MAX_DAILY_POINTS ? 7 : 1;
  const periods: { date: string; totals: Totals }[] = [];
  // Count weeks back from the last day, so the newest one is never cut short.
  for (let from = addDays(last, 1 - step); from >= start; from = addDays(from, -step)) {
    const dates = Array.from({ length: step }, (_, i) => byDate.get(addDays(from, i)));
    periods.unshift({ date: from, totals: sumDays(dates.filter((day) => day !== undefined)) });
  }
  return { step, periods };
}
