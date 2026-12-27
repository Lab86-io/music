import { ImageResponse } from "next/og";
import { loadConversion, type PageParams } from "./conversion";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Listen on any music service";

const SERVICES = ["Spotify", "Apple Music", "Deezer", "TIDAL", "YouTube Music", "Amazon Music"];

// Scripts the image renderer can't draw. It writes right-to-left text backwards,
// and throws on Arabic without freeing that render's memory: a few dozen
// failures break every preview until the server restarts.
const UNSUPPORTED_SCRIPT =
  /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u;

interface Card {
  type: string;
  title?: string;
  artist?: string;
  artworkUrl?: string;
}

export default async function OpengraphImage({
  params,
}: {
  params: Promise<PageParams>;
}) {
  // A card without the song is better than a broken preview.
  const result = await loadConversion(await params).catch(() => null);
  const drawable = (text?: string) =>
    text && !UNSUPPORTED_SCRIPT.test(text) ? text : undefined;
  const type = result?.type ?? "track";
  const card: Card = {
    type,
    title: drawable(result?.source.title),
    artist: type === "artist" ? undefined : drawable(result?.source.artist),
    artworkUrl: result?.source.artworkUrl,
  };

  // Render fully before answering: a failure halfway drops the connection.
  let image: ArrayBuffer;
  try {
    image = await render(card).arrayBuffer();
  } catch (error) {
    console.error("Link preview failed:", error);
    image = await render({ type }).arrayBuffer();
  }
  return new Response(image, {
    headers: { "Content-Type": contentType, "Cache-Control": "public, max-age=86400" },
  });
}

function render({ type, title, artist, artworkUrl }: Card) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          background: "#09090b",
          color: "#fafafa",
          padding: 64,
          fontFamily: "sans-serif",
        }}
      >
        {artworkUrl ? (
          <img
            src={artworkUrl}
            alt=""
            width={440}
            height={440}
            style={{
              width: 440,
              height: 440,
              objectFit: "cover",
              borderRadius: type === "artist" ? 220 : 24,
              boxShadow: "0 24px 80px rgba(0,0,0,0.6)",
            }}
          />
        ) : (
          <div
            style={{
              width: 440,
              height: 440,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 24,
              background: "#18181b",
              fontSize: 160,
            }}
          >
            ♪
          </div>
        )}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginLeft: 56,
            flex: 1,
            minWidth: 0,
          }}
        >
          <div
            style={{
              fontSize: 24,
              textTransform: "uppercase",
              letterSpacing: 4,
              color: "#a1a1aa",
            }}
          >
            {type}
          </div>
          <div
            style={{
              fontSize: title && title.length > 40 ? 48 : 64,
              fontWeight: 700,
              marginTop: 12,
              lineHeight: 1.1,
            }}
          >
            {title ?? "Listen anywhere"}
          </div>
          {artist && (
            <div style={{ fontSize: 36, color: "#a1a1aa", marginTop: 16 }}>
              {artist}
            </div>
          )}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 10,
              marginTop: 40,
            }}
          >
            {SERVICES.map((name) => (
              <div
                key={name}
                style={{
                  display: "flex",
                  fontSize: 20,
                  color: "#d4d4d8",
                  border: "1px solid #3f3f46",
                  borderRadius: 999,
                  padding: "8px 18px",
                }}
              >
                {name}
              </div>
            ))}
          </div>
          <div style={{ fontSize: 24, color: "#71717a", marginTop: 40 }}>
            music.lab86.io
          </div>
        </div>
      </div>
    ),
    size
  );
}
