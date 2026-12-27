import { ImageResponse } from "next/og";
import { OG_SIZE, SITE_NAME } from "@/lib/seo";

// The sleeve colours from app/globals.css. next/og cannot read CSS variables.
const SLEEVE = "#14613b";
const SLEEVE_YELLOW = "#ffd447";
const SLEEVE_INK = "#13241a";

const OFFER_LABELS = ["Completely free", "No account needed", "No ads"];

/** The link preview card for the site and the conversion pages. */
export function ogCard(title: string) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: SLEEVE,
          color: "#ffffff",
          padding: 72,
        }}
      >
        <div style={{ display: "flex", fontSize: 36 }}>{SITE_NAME}</div>
        <div style={{ display: "flex", fontSize: 88, lineHeight: 1.05, color: SLEEVE_YELLOW }}>
          {title}
        </div>
        <div style={{ display: "flex", gap: 20 }}>
          {OFFER_LABELS.map((label) => (
            <div
              key={label}
              style={{
                display: "flex",
                fontSize: 34,
                background: SLEEVE_YELLOW,
                color: SLEEVE_INK,
                borderRadius: 999,
                padding: "14px 32px",
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    OG_SIZE
  );
}
