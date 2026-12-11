import type { Metadata, Viewport } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";
import AppFooter from "@/components/AppFooter";
import KitScripts from "@/components/KitScripts";
import { AuthProvider } from "@/lib/AuthContext";

export const metadata: Metadata = {
  title: "Irfan: movie recommendations built from your own taste",
  description:
    "Irfan blends what millions of MovieLens viewers rated with each film's plot, genre and cast to pick your next film from about 10,000 titles.",
  icons: { icon: "/favicon.svg" },
  openGraph: {
    type: "website",
    title: "Irfan: movie recommendations built from your own taste",
    description: "A film recommender trained on 32 million MovieLens ratings and read by plot, genre and cast.",
    images: ["/share.jpg"],
  },
  twitter: { card: "summary_large_image" },
  other: { "site-kind": "software", "page-type": "software" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a0a0a",
};

/* the hero's entrance and the moments' guard, set before the first paint (design kit, motion.md) */
const headScript =
  "document.documentElement.classList.add('m-enter');setTimeout(function(){document.documentElement.classList.add('m-enter-done')},700);" +
  "document.documentElement.classList.add('mo-js');setTimeout(function(){document.documentElement.classList.add('mo-safe')},2500);";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-type="software"
      data-radius="soft"
      data-buttons="solid"
      data-motion=""
      data-tone="dark"
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Great+Vibes&family=Hanken+Grotesk:wght@400..600&family=JetBrains+Mono:wght@400..500&display=swap"
          rel="stylesheet"
        />
        {/* the hover and press layer (design kit), unlayered so it answers on every screen */}
        {/* eslint-disable-next-line @next/next/no-css-tags */}
        <link rel="stylesheet" href="/assets/motion/motion.css" />
        <script dangerouslySetInnerHTML={{ __html: headScript }} />
      </head>
      <body suppressHydrationWarning>
        <AuthProvider>
          <Navbar />
          <main id="top">{children}</main>
          <AppFooter />
        </AuthProvider>
        <KitScripts />
      </body>
    </html>
  );
}
