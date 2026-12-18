import type { Metadata, Viewport } from "next";

import "./globals.css";

/**
 * PLACEHOLDER — the shell slice (S5) owns this file. No web font is loaded:
 * every glyph the game shows is drawn on the canvas from code (SPEC §8.5).
 */
export const metadata: Metadata = {
  title: "Catfish Caper",
  description: "An original ocean maze-chase: a mercat, four sharks and a reef full of krill.",
  applicationName: "Catfish Caper",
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
