"use client";

import { useEffect, useRef, useState } from "react";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import type { Point } from "@/lib/metrics-view";

const HEIGHT = 168;
const TOP = 12;
const BOTTOM = 24;
const RIGHT = 8;

/** Round numbers around the data. Always at least 2, so a flat line has a scale too. */
export function getTicks(low: number, high: number): number[] {
  const rough = (high - low || Math.abs(high) || 1) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough;
  const ticks: number[] = [];
  for (let n = Math.floor(low / step); ; n++) {
    ticks.push(Number((n * step).toPrecision(6)));
    if (ticks.length > 1 && n * step >= high) return ticks;
  }
}

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** One number over time. Point at the chart, or use the arrow keys, to read a day. */
export function TrendChart({
  title,
  value,
  note,
  points,
  format,
  formatTick = format,
  isWeekly = false,
  isLowerBetter = false,
}: {
  title: string;
  /** For the whole range. */
  value: string;
  note: string;
  points: Point[];
  format: (value: number) => string;
  formatTick?: (value: number) => string;
  isWeekly?: boolean;
  /** Puts low numbers at the top, so up is always good. */
  isLowerBetter?: boolean;
}) {
  const frame = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  const values = points.flatMap((point) => (point.value === null ? [] : [point.value]));
  const ticks = values.length
    ? getTicks(isLowerBetter ? Math.min(...values) : 0, Math.max(...values))
    : [0, 1];
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];
  const left = Math.max(...ticks.map((tick) => formatTick(tick).length)) * 8 + 10;
  const plotWidth = Math.max(0, width - left - RIGHT);
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const x = (index: number) =>
    left + (points.length > 1 ? (index / (points.length - 1)) * plotWidth : plotWidth / 2);
  const y = (number: number) => {
    const share = (number - low) / (high - low);
    return TOP + (isLowerBetter ? share : 1 - share) * plotHeight;
  };

  let path = "";
  points.forEach((point, index) => {
    if (point.value === null) return;
    const isStart = index === 0 || points[index - 1].value === null;
    path += `${isStart ? "M" : "L"}${x(index).toFixed(1)} ${y(point.value).toFixed(1)}`;
  });

  const lastIndex = points.findLastIndex((point) => point.value !== null);
  const shownIndex = active !== null && active < points.length ? active : null;
  const shown = shownIndex === null ? null : points[shownIndex];
  const marked = shownIndex ?? lastIndex;
  const markedValue = points[marked]?.value ?? null;
  const labels = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];

  const move = (step: number) =>
    setActive((index) => Math.min(points.length - 1, Math.max(0, (index ?? lastIndex) + step)));

  return (
    <Card>
      <Heading level={2} className="text-sm font-medium">
        {title}
      </Heading>
      <Text display="block" size="2xl" weight="semibold" aria-live="polite">
        {!shown ? value : shown.value === null ? "No data" : format(shown.value)}
      </Text>
      <Text type="supporting" display="block">
        {shown ? `${isWeekly ? "Week of " : ""}${formatDate(shown.date)}` : note}
      </Text>
      <Stack ref={frame} className="mt-3">
        {values.length === 0 ? (
          <Stack justify="center" align="center" height={HEIGHT}>
            <Text type="supporting">No data yet</Text>
          </Stack>
        ) : (
          <svg
            width="100%"
            height={HEIGHT}
            role="img"
            aria-label={`${title}: ${value}. ${note}`}
            tabIndex={0}
            className="touch-pan-y"
            onPointerMove={(event) => {
              const offset = event.clientX - event.currentTarget.getBoundingClientRect().left - left;
              const index = Math.round((offset / (plotWidth || 1)) * (points.length - 1));
              setActive(Math.min(points.length - 1, Math.max(0, index)));
            }}
            onPointerLeave={() => setActive(null)}
            onBlur={() => setActive(null)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") move(-1);
              else if (event.key === "ArrowRight") move(1);
              else if (event.key === "Escape") setActive(null);
              else return;
              event.preventDefault();
            }}
          >
            {width > 0 && (
              <>
                {ticks.map((tick) => (
                  <g key={tick}>
                    <line
                      x1={left} x2={width - RIGHT} y1={y(tick)} y2={y(tick)}
                      stroke="var(--color-border)"
                    />
                    <text
                      x={left - 8} y={y(tick)} dy="0.35em" textAnchor="end"
                      className="fill-secondary text-xs tabular-nums"
                    >
                      {formatTick(tick)}
                    </text>
                  </g>
                ))}
                {labels.map((index) => (
                  <text
                    key={index} x={x(index)} y={HEIGHT - 4}
                    textAnchor={
                      points.length === 1 || (index > 0 && index < points.length - 1)
                        ? "middle"
                        : index === 0 ? "start" : "end"
                    }
                    className="fill-secondary text-xs"
                  >
                    {formatDate(points[index].date)}
                  </text>
                ))}
                {shownIndex !== null && (
                  <line
                    x1={x(shownIndex)} x2={x(shownIndex)} y1={TOP} y2={HEIGHT - BOTTOM}
                    stroke="var(--color-border-emphasized)"
                  />
                )}
                <path
                  d={path} fill="none" stroke="var(--color-accent)" strokeWidth={2}
                  strokeLinejoin="round" strokeLinecap="round"
                />
                {markedValue !== null && (
                  <circle
                    cx={x(marked)} cy={y(markedValue)} r={4} fill="var(--color-accent)"
                    stroke="var(--color-background-card)" strokeWidth={2}
                  />
                )}
              </>
            )}
          </svg>
        )}
      </Stack>
    </Card>
  );
}
