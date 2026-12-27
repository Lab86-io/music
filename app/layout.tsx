import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionProvider } from "next-auth/react";
import { AppShell } from "@astryxdesign/core/AppShell";
import { ThemeProvider } from "@/components/theme-provider";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { ConnectErrorBanner } from "@/components/connect-error-banner";
import { JsonLd } from "@/components/json-ld";
import { auth } from "@/lib/auth";
import { HOME_DESCRIPTION, HOME_TITLE, pageMetadata, SITE_NAME, SITE_SCHEMA, SITE_URL } from "@/lib/seo";
import "./layers.css";
import "./globals.css";

export const metadata: Metadata = {
  ...pageMetadata({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: "/" }),
  // Pages inherit this, so a canonical here would call every page without its
  // own (404s, share pages) a copy of the home page. The home page sets it.
  alternates: undefined,
  title: {
    default: `${HOME_TITLE} | ${SITE_NAME}`,
    template: `%s | ${SITE_NAME}`,
  },
  metadataBase: new URL(SITE_URL),
  icons: {
    icon: { url: "/icon.svg", type: "image/svg+xml" },
    apple: "/apple-touch-icon.png",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "Lab86 Music",
    statusBarStyle: "black-translucent",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (
    <html
      lang="en"
      data-theme="system"
      data-astryx-theme="music"
      suppressHydrationWarning
    >
      <head>
        {["400", "700"].map((weight) => (
          <link
            key={weight}
            rel="preload"
            href={`/fonts/cooper-${weight}.woff2`}
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
        ))}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var stored = localStorage.getItem('theme');
                  var theme = stored === 'light' || stored === 'dark'
                    ? stored
                    : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
                  document.documentElement.dataset.theme = theme;
                  document.documentElement.dataset.astryxTheme = 'music';
                } catch (e) {}
              })();
            `,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              document.addEventListener('musickitloaded', function() {
                if (window.MusicKit) {
                  console.log('MusicKit loaded');
                }
              });
            `,
          }}
        />
        <script
          src="https://js-cdn.music.apple.com/musickit/v3/musickit.js"
          async
          data-web-components
        />
        <JsonLd data={SITE_SCHEMA} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
          <SessionProvider session={session}>
            <AppShell height="auto" variant="surface" contentPadding={0}>
              <Header />
              <Suspense fallback={null}>
                <ConnectErrorBanner />
              </Suspense>
              {children}
              <Footer />
            </AppShell>
          </SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
