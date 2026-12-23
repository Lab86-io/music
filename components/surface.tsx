"use client";

import { Theme } from "@astryxdesign/core/theme";
import { musicTheme } from "@/lib/theme/music";

/** Content on the green sleeve: takes the light-on-dark side of the theme. */
export function OnSleeve({ children }: { children: React.ReactNode }) {
  return (
    <Theme theme={musicTheme} mode="dark">
      {children}
    </Theme>
  );
}

/** White paper on the sleeve (the input and results), in either page mode. */
export function OnPaper({
  isActive = true,
  children,
}: {
  isActive?: boolean;
  children: React.ReactNode;
}) {
  if (!isActive) return children;
  return (
    <Theme theme={musicTheme} mode="light">
      {children}
    </Theme>
  );
}
