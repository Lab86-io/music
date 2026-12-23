"use client";

import { useEffect, useId, useRef } from "react";
import { animate, m, LazyMotion, domAnimation, useMotionValue, useReducedMotion } from "motion/react";
import { Stack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { cn } from "@/lib/utils";

// Non-breaking spaces: SVG collapses ordinary ones, which would run the names together.
const RIM_TEXT = ["Spotify", "Apple Music", "Deezer", "TIDAL", "YouTube Music", "Amazon Music"]
  .map((name) => `${name}\u00a0\u00a0\u00a0\u00a0`)
  .join("");

export interface RecordLabel {
  title: string;
  byline?: string;
}

/**
 * The record on the sleeve. It spins while a link is being matched, then comes
 * to rest upright with the matched song printed on its label.
 */
export function Record({
  label,
  spinning,
  className,
}: {
  label: RecordLabel;
  spinning: boolean;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  const rotate = useMotionValue(0);
  const wasSpinning = useRef(false);
  const rimId = useId();

  useEffect(() => {
    if (reducedMotion) return;
    if (spinning) {
      wasSpinning.current = true;
      const from = rotate.get() % 360;
      const spin = animate(rotate, [from, from + 360], {
        duration: 1.8, // 33 1/3 rpm
        ease: "linear",
        repeat: Infinity,
      });
      return () => spin.stop();
    }
    if (!wasSpinning.current) return;
    wasSpinning.current = false;
    const current = rotate.get();
    const rest = animate(rotate, Math.ceil((current + 90) / 360) * 360, {
      duration: 1.1,
      ease: "easeOut",
    });
    return () => rest.stop();
  }, [spinning, reducedMotion, rotate]);

  return (
    <LazyMotion features={domAnimation}>
      <Stack aria-hidden className={cn("record-in pointer-events-none aspect-square", className)}>
        <m.div className="relative h-full w-full" style={{ rotate }}>
          <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full">
            <circle cx="200" cy="200" r="200" className="fill-vinyl" />
            <g fill="none" className="stroke-vinyl-groove">
              {/* Track bands: tight grooves with wider gaps between songs */}
              {[192, 188, 184, 180, 176, 168, 164, 160, 156, 152, 148, 140, 136, 132, 128, 120, 116, 112, 108].map(
                (r) => (
                  <circle key={r} cx="200" cy="200" r={r} strokeWidth="1" />
                )
              )}
            </g>
            {/* Two opposite wedges of light, so the turn is visible */}
            <g className="fill-on-dark" opacity="0.07">
              <path d="M200 200 L262 10 A200 200 0 0 1 318 38 Z" />
              <path d="M200 200 L138 390 A200 200 0 0 1 82 362 Z" />
            </g>
            <circle cx="200" cy="200" r="90" className="fill-sleeve-yellow" />
            <path
              id={rimId}
              d="M200 200 m0 76 a76 76 0 1 1 0 -152 a76 76 0 1 1 0 152"
              fill="none"
            />
            <text className="fill-sleeve-ink" fontSize="10" fontWeight="600">
              <textPath href={`#${rimId}`} textLength="477" lengthAdjust="spacing">
                {RIM_TEXT}
              </textPath>
            </text>
            <circle cx="200" cy="200" r="5" className="fill-sleeve" />
          </svg>
          <Stack className="record-label absolute text-center text-sleeve-ink">
            <Stack className="h-1/2 justify-end">
              <Text as="p" className="record-title line-clamp-2 font-bold text-balance text-sleeve-ink">
                {label.title}
              </Text>
            </Stack>
            <Stack className="h-1/2">
              {label.byline && (
                <Text as="p" className="line-clamp-2 text-balance font-semibold text-sleeve-ink">
                  {label.byline}
                </Text>
              )}
            </Stack>
          </Stack>
        </m.div>
      </Stack>
    </LazyMotion>
  );
}
