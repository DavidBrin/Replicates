/**
 * Lay out every blob the production library refers to as a static site, and
 * write the list of keys the app may redirect to it (D22).
 *
 *   node scripts/build-media-mirror.mjs <output directory>
 *
 * Reads `DATABASE_URL` from `.env.production.local` (read only), and takes the
 * bytes from this machine: `.data/blobs` for the seeded corpus and
 * `public/demo-media` for the World Models Lab lectures. Nothing is fetched
 * from the blob store, so it works while that store is suspended.
 *
 * Fails, and writes no key list, if any file production refers to is missing.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { neon } from "@neondatabase/serverless";

const out = process.argv[2];
if (!out) throw new Error("Usage: node scripts/build-media-mirror.mjs <output directory>");

const BLOBS = ".data/blobs";
const LECTURES = "public/demo-media";
const KEY_LIST = "src/adapters/blob/media-mirror-keys.json";
/** GitHub refuses a file above 100 MB and a Pages site above 1 GB. */
const MAX_FILE = 100e6;
const MAX_SITE = 1e9;

const url = /^DATABASE_URL="?(.*?)"?$/m.exec(fs.readFileSync(".env.production.local", "utf8"))?.[1];
if (!url) throw new Error("No DATABASE_URL in .env.production.local.");
const prod = neon(url);

// A copy, because PGlite's directory belongs to whichever dev server has it open.
const dbCopy = fs.mkdtempSync(path.join(os.tmpdir(), "media-mirror-db-"));
fs.cpSync(".data/db", dbCopy, { recursive: true });
fs.rmSync(path.join(dbCopy, "postmaster.pid"), { force: true });
const local = new PGlite(dbCopy);

const written = new Map();
function place(from, key) {
  const to = path.join(out, key);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to, fs.constants.COPYFILE_FICLONE);
  const { size } = fs.statSync(to);
  if (size > MAX_FILE) throw new Error(`${key} is ${size} bytes, over GitHub's file limit.`);
  written.set(key, size);
}

/* ---- channel art: ids are random per database, so match on the handle ---- */

const ART = "select handle, avatar_key, banner_key from channels where avatar_key is not null or banner_key is not null";
const localArt = new Map((await local.query(ART)).rows.map((row) => [row.handle, row]));
for (const row of await prod.query(ART)) {
  for (const column of ["avatar_key", "banner_key"]) {
    const from = localArt.get(row.handle)?.[column];
    if (row[column] && from) place(path.join(BLOBS, from), row[column]);
  }
}
await local.close();
fs.rmSync(dbCopy, { recursive: true, force: true });

/* ---- videos ---- */

const videos = await prod.query(
  "select id, progressive_key, thumbnail_key from videos where visibility = 'public'",
);

/** `seed-demo --replace` names a lecture's folder after a hash of its files. */
const lectures = new Map();
for (const name of fs.readdirSync(LECTURES)) {
  if (!/^wml-.*\.mp4$/.test(name)) continue;
  const stem = path.join(LECTURES, name.slice(0, -4));
  const hash = createHash("sha256");
  for (const extension of ["mp4", "jpg", "vtt"]) hash.update(fs.readFileSync(`${stem}.${extension}`));
  lectures.set(hash.digest("hex").slice(0, 12), stem);
}

for (const video of videos) {
  const revision = /^videos\/[^/]+\/([0-9a-f]{12})\//.exec(video.progressive_key ?? "")?.[1];
  if (revision) {
    const stem = lectures.get(revision);
    if (!stem) throw new Error(`No local lecture matches ${video.progressive_key}.`);
    const base = `videos/${video.id}/${revision}`;
    place(`${stem}.mp4`, `${base}/source.mp4`);
    place(`${stem}.jpg`, `${base}/thumb-maxres.jpg`);
    place(`${stem}.vtt`, `${base}/captions-uploaded-en.vtt`);
    continue;
  }
  const root = path.join(BLOBS, "videos", video.id);
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.endsWith(".meta.json")) continue;
    const from = path.join(entry.parentPath, entry.name);
    place(from, path.relative(BLOBS, from).split(path.sep).join("/"));
  }
}

/* ---- every key production names, and every segment its playlists name ---- */

const named = await prod.query(`
  select unnest(array[master_playlist_key, progressive_key, thumbnail_key, preview_key]) as key
    from videos where visibility = 'public'
  union select unnest(array[r.init_key, r.playlist_key])
    from video_renditions r join videos v on v.id = r.video_id where v.visibility = 'public'
  union select c.blob_key from captions c join videos v on v.id = c.video_id where v.visibility = 'public'
  union select unnest(array[avatar_key, banner_key]) from channels
`);
const wanted = new Set(named.map((row) => row.key).filter(Boolean));
for (const key of [...written.keys()].filter((k) => k.endsWith(".m3u8"))) {
  const text = fs.readFileSync(path.join(out, key), "utf8");
  const uris = [
    ...text.split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#")),
    ...[...text.matchAll(/URI="([^"]+)"/g)].map((match) => match[1]),
  ];
  for (const uri of uris) wanted.add(path.posix.join(path.posix.dirname(key), uri));
}
const missing = [...wanted].filter((key) => !written.has(key));
if (missing.length > 0) throw new Error(`Missing ${missing.length} files:\n${missing.join("\n")}`);

const total = [...written.values()].reduce((sum, size) => sum + size, 0);
if (total > MAX_SITE) throw new Error(`${total} bytes is over the 1 GB site limit.`);

// Without this file GitHub runs Jekyll, which drops paths that start with `_`.
fs.writeFileSync(path.join(out, ".nojekyll"), "");
fs.writeFileSync(KEY_LIST, `${JSON.stringify([...written.keys()].sort(), null, 1)}\n`);
console.log(`${videos.length} videos, ${written.size} files, ${(total / 1e6).toFixed(1)} MB in ${out}`);
