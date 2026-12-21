import type { Metadata } from "next";

import { Gallery } from "./Gallery";

/**
 * A static dev page for reviewing the art (not linked from the game): every
 * sprite, frame and palette at a large integer scale, the font, the four
 * zone mazes, and one sample frame of each scene, optionally animated.
 */
export const metadata: Metadata = {
  title: "Catfish Caper — art gallery",
  robots: { index: false, follow: false },
};

export default function GalleryPage() {
  return <Gallery />;
}
