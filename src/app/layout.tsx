import type { Metadata, Viewport } from "next";
import "./fonts.css";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

// Latin files of the three families: fetched up front so text doesn't swap late.
const PRELOAD_FONTS = ["texturina-latin", "fraunces-latin", "alegreya-sans-400-latin", "alegreya-sans-500-latin", "alegreya-sans-700-latin"];

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "https://coooked.netlify.app"),
  title: { default: "Cooked", template: "%s — Cooked" },
  description: "Your interactive cooking companion. Beautiful recipes, step-by-step guidance.",
  keywords: ["cooking", "recipes", "cookbook", "food"],
  authors: [{ name: "Cooked" }],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Cooked",
  },
  formatDetection: { telephone: false },
  openGraph: {
    siteName: "Cooked",
    title: "Cooked",
    description: "Your interactive cooking companion. Beautiful recipes, step-by-step guidance.",
    images: [{ url: "/noprecache/og.png", width: 1200, height: 630, alt: "Cooked — Your cooking companion" }],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Cooked",
    description: "Your interactive cooking companion. Beautiful recipes, step-by-step guidance.",
    images: ["/noprecache/og.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#FAF7F2",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {PRELOAD_FONTS.map((f) => (
          <link key={f} rel="preload" href={`/fonts/${f}.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      </head>
      <body className="font-sans bg-parchment-100 text-ink-900 antialiased">
        <div className="window-titlebar" aria-hidden="true"><div className="window-titlebar-drag" /></div>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
