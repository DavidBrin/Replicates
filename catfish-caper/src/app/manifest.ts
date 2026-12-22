import type { MetadataRoute } from "next";

/**
 * The web app manifest, prerendered as a static file. There is no service
 * worker (SPEC §2 "Out"), so this only makes "add to home screen" open the
 * game full-bleed in the abyss colour. No orientation lock (D16's neighbour:
 * iOS cannot honour one, and the layout works both ways).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Catfish Caper",
    short_name: "Catfish",
    description: "An original ocean maze-chase: a mercat, four sharks and a reef full of krill.",
    start_url: "/",
    display: "standalone",
    background_color: "#081842",
    theme_color: "#081842",
    icons: [
      { src: "/icon-192/icon", sizes: "192x192", type: "image/png" },
      { src: "/icon-512/icon", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
