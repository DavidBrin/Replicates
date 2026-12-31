/**
 * Renders docs/tumblemoon.mp4 and docs/tumblemoon.gif from the debug build, frame by frame, so the
 * clip is smooth on any machine. Needs ffmpeg. First: VITE_TUMBLEMOON_DEBUG=1 pnpm exec vite build --outDir dist-e2e
 */
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const FPS = 30, WORKERS = 5, TICKS = 120 / FPS;
/** The bot plays well for this long; then it lets go, the clip skips ahead, and dawn arrives. */
const PLAY_SECONDS = 21, DAWN_SECONDS = 9;
const html = readFileSync(fileURLToPath(new URL("../dist-e2e/index.html", import.meta.url)));
const server = createServer((_, res) => { res.setHeader("content-type", "text/html"); res.end(html); }).listen(0);
const frames = mkdtempSync(join(tmpdir(), "tumblemoon-")); const total = FPS * (PLAY_SECONDS + DAWN_SECONDS);
const browser = await chromium.launch();

await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
  const from = Math.floor((total * w) / WORKERS), to = Math.floor((total * (w + 1)) / WORKERS);
  // The same date gives every worker the same trail, and the same clock gives it the same moon.
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.clock.setFixedTime(new Date("2026-12-24T22:00:00"));
  const page = await context.newPage();
  // Frames are drawn faster than they play, so the water warning would hang about. Someone who has leapt before never sees it.
  await page.addInitScript(() => localStorage.setItem("tumblemoon:progress:v1", JSON.stringify({ version: 2, totals: { leaps: 1 } })));
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.getByRole("button", { name: /^Tonight/ }).click();
  await page.evaluate(() => { window.__tumblemoon.freeze(true); });
  // Clip frame i to engine tick: straight through the good part, then a jump to the last seconds.
  const advance = (i) => page.evaluate(([frame, play, ticks]) => {
    const s = window.__tumblemoon; const step = () => { s.setBot(s.run.tick < play * ticks); s.advance(ticks); };
    if (frame < play) { while (s.run.tick <= frame * ticks) step(); return; }
    if (!window.__cut) { while (s.run.x - s.run.dawnX > 1250 && s.run.phase === "rolling") step(); window.__cut = s.run.tick; }
    while (s.run.tick < window.__cut + (frame - play) * ticks) step();
  }, [i, PLAY_SECONDS * FPS, TICKS]);
  for (let i = from; i < to; i++) { await advance(i); await page.screenshot({ path: join(frames, `${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 95 }); }
  await context.close();
}));
await browser.close(); server.close();
const docs = fileURLToPath(new URL("../docs/", import.meta.url));
const run = (...args) => execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-framerate", String(FPS), "-i", join(frames, "%05d.jpg"), ...args]);
run("-c:v", "libx264", "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", join(docs, "tumblemoon.mp4"));
run("-t", "12", "-vf", "fps=15,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=none", join(docs, "tumblemoon.gif"));
rmSync(frames, { recursive: true });
