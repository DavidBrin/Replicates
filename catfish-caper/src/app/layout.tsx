import type { Metadata, Viewport } from "next";

import "./globals.css";

/**
 * No web font is loaded: every glyph the game shows is drawn on the canvas
 * from code (SPEC §8.5). The icon and the manifest are generated from code
 * too (`icon.tsx`, `apple-icon.tsx`, `manifest.ts`), all prerendered static.
 */
export const metadata: Metadata = {
  title: "Catfish Caper",
  description: "An original ocean maze-chase: a mercat, four sharks and a reef full of krill.",
  applicationName: "Catfish Caper",
  appleWebApp: { capable: true, title: "Catfish Caper", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#081842",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
