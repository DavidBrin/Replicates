import "server-only";

import { config } from "@/config/env";
import type { BlobKey } from "@/ports/blob-store";

import mirrorKeys from "./media-mirror-keys.json";

/**
 * The published library's files, copied to a static host (D22).
 *
 * The list is explicit rather than "try the mirror, then the store": the app
 * can be told a key is there without asking, and anything uploaded since is
 * simply not on it and is read from the store as before. Both files are written
 * by `scripts/build-media-mirror.mjs`.
 */
const MIRRORED: ReadonlySet<string> = new Set(mirrorKeys);

/** Where a key lives on the mirror, or `null` if it is only in the store. */
export function mirrorUrl(key: BlobKey): string | null {
  const base = config().env.MEDIA_MIRROR_BASE_URL;
  if (!base || !MIRRORED.has(key)) return null;
  return `${base.replace(/\/+$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
}
