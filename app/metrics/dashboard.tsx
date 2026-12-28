"use client";

import { useState } from "react";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Stack } from "@astryxdesign/core/Stack";
import { proportional, Table } from "@astryxdesign/core/Table";
import { Text } from "@astryxdesign/core/Text";
import { TrendChart } from "@/components/trend-chart";
import type { Metrics } from "@/lib/metrics";
import { RANGES, SECTIONS, splitRange, sumDays, toPeriods, type Range, type Totals } from "@/lib/metrics-view";

const COUNT = new Intl.NumberFormat("en-US");
const SHORT_COUNT = new Intl.NumberFormat("en-US", { notation: "compact" });
const count = (value: number) => COUNT.format(value);
const shortCount = (value: number) => SHORT_COUNT.format(value);
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
const shortPercent = (value: number) => `${Number((value * 100).toFixed(1))}%`;
const position = (value: number) => value.toFixed(1);
const orDash = (value: number | null, format: (value: number) => string) =>
  value === null ? "–" : format(value);

const SEARCH_CHARTS = [
  { key: "clicks", title: "Clicks", format: count, formatTick: shortCount },
  { key: "impressions", title: "Impressions", format: count, formatTick: shortCount },
  { key: "ctr", title: "Click rate", format: percent, formatTick: shortPercent },
  { key: "position", title: "Average position", format: position, formatTick: String, isLowerBetter: true },
] as const satisfies ReadonlyArray<{ key: keyof Totals; [option: string]: unknown }>;

/** Compares with the days before, in words rather than color. */
function describeChange(key: keyof Totals, now: Totals, before: Totals | null): string {
  const [value, old] = [now[key], before?.[key] ?? null];
  if (value === null || old === null) return "No earlier period to compare";
  if (key === "position") {
    const change = Math.abs(value - old).toFixed(1);
    if (change === "0.0") return "Same as the period before";
    return `${change} ${value < old ? "better" : "worse"} than the period before`;
  }
  if (key === "ctr") {
    const change = (Math.abs(value - old) * 100).toFixed(1);
    if (change === "0.0") return "Same as the period before";
    return `${value > old ? "Up" : "Down"} ${change} points from ${percent(old)}`;
  }
  if (!old) return "Up from 0";
  if (value === old) return "Same as the period before";
  return `${value > old ? "Up" : "Down"} ${Math.round((Math.abs(value - old) / old) * 100)}% from ${count(old)}`;
}

// Wide enough for the longest word: a table narrower than this scrolls sideways.
const numberColumns = [
  { key: "clicks", header: "Clicks", align: "end" as const, width: proportional(1, { minWidth: 64 }) },
  { key: "impressions", header: "Impressions", align: "end" as const, width: proportional(1, { minWidth: 128 }) },
  { key: "ctr", header: "Click rate", align: "end" as const, width: proportional(1, { minWidth: 60 }) },
  { key: "position", header: "Position", align: "end" as const, width: proportional(1, { minWidth: 80 }) },
];
const toRow = (name: string, totals: Totals) => ({
  name,
  clicks: count(totals.clicks),
  impressions: count(totals.impressions),
  ctr: orDash(totals.ctr, percent),
  position: orDash(totals.position, position),
});

export function MetricsDashboard({ metrics: { search, index, reasons } }: { metrics: Metrics }) {
  const [range, setRange] = useState<Range>("90");
  const all = search.filter((day) => day.section === "all");

  if (!all.length && !index.length) {
    return (
      <Stack className="min-h-screen bg-body px-4 py-16">
        <EmptyState
          title="No metrics yet"
          description="They appear within a few minutes of adding the Search Console key, and update every hour."
        />
      </Stack>
    );
  }

  const first = all[0]?.date ?? "";
  const last = all.at(-1)?.date ?? "";
  const { start, now, before } = splitRange(all, range, first, last);
  const totals = sumDays(now);
  const totalsBefore = before && sumDays(before);
  const { step, periods } = all.length ? toPeriods(now, start, last) : { step: 1, periods: [] };
  const isWeekly = step > 1;

  // These are about today, so a range that ends with Google's last day would cut them off.
  const indexDays = range === "all" ? index : index.slice(-Number(range));
  const today = index.at(-1);

  return (
    <Stack className="min-h-screen bg-body">
      <Stack gap={8} className="mx-auto w-full max-w-5xl px-4 pb-16 pt-12">
        <Stack gap={4}>
          <Heading level={1} className="text-3xl font-bold">
            Search metrics
          </Heading>
          <SegmentedControl
            label="Time range"
            value={range}
            onChange={(value) => setRange(value as Range)}
          >
            {(["28", "90", "365", "all"] as const).map((value) => (
              <SegmentedControlItem key={value} value={value} label={RANGES[value]} />
            ))}
          </SegmentedControl>
          <Text type="supporting" display="block">
            {last && `Google Search data through ${last}. Google is 2 to 3 days behind.`}
            {isWeekly && " Each point is one week."}
          </Text>
        </Stack>

        <Grid columns={{ minWidth: 300, max: 2 }} gap={4}>
          {SEARCH_CHARTS.map(({ key, ...chart }) => (
            <TrendChart
              key={key}
              {...chart}
              value={orDash(totals[key], chart.format)}
              note={describeChange(key, totals, totalsBefore)}
              points={periods.map((period) => ({ date: period.date, value: period.totals[key] }))}
              isWeekly={isWeekly}
            />
          ))}
          <TrendChart
            title="Pages on Google"
            value={today?.checkedPages ? percent(today.indexedPages / today.checkedPages) : "–"}
            note={
              today
                ? `${count(today.indexedPages)} of ${count(today.checkedPages)} pages checked so far`
                : "Starts with the first check"
            }
            points={indexDays.map((day) => ({
              date: day.date,
              value: day.checkedPages ? day.indexedPages / day.checkedPages : null,
            }))}
            format={percent}
            formatTick={shortPercent}
          />
          <TrendChart
            title="Pages in the sitemap"
            value={today ? count(today.sitemapPages) : "–"}
            note="Every page we ask Google to list"
            points={indexDays.map((day) => ({ date: day.date, value: day.sitemapPages }))}
            format={count}
            formatTick={shortCount}
          />
        </Grid>

        <Stack gap={3}>
          <Heading level={2} className="text-lg font-semibold">
            By part of the site
          </Heading>
          <Table
            idKey="name"
            density="compact"
            columns={[{ key: "name", header: "Pages" }, ...numberColumns]}
            data={Object.entries(SECTIONS).map(([section, name]) =>
              toRow(
                name,
                sumDays(search.filter((day) => day.section === section && day.date >= start))
              )
            )}
          />
        </Stack>

        <Stack gap={3}>
          <Heading level={2} className="text-lg font-semibold">
            What Google says about each page
          </Heading>
          <Table
            idKey="reason"
            density="compact"
            columns={[
              { key: "reason", header: "Status" },
              { key: "isOn", header: "On Google" },
              { key: "pages", header: "Pages", align: "end" },
            ]}
            data={reasons.map(({ reason, isIndexed, pages }) => ({
              reason,
              isOn: isIndexed ? "Yes" : "No",
              pages: count(pages),
            }))}
          />
        </Stack>

        <Collapsible trigger={isWeekly ? "Every week" : "Every day"} defaultIsOpen={false}>
          <Table
            idKey="name"
            density="compact"
            columns={[{ key: "name", header: isWeekly ? "Week of" : "Day" }, ...numberColumns]}
            data={periods.map((period) => toRow(period.date, period.totals)).reverse()}
          />
        </Collapsible>
      </Stack>
    </Stack>
  );
}
