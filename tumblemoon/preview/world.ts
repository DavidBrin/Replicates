/**
 * The world slice on its own. Query parameters:
 *   land=0..5 (or "all" for a sheet), x=offset into the land or "ramp" or "water", dawn=0..1, phase=0..1,
 *   neg=1, w= h= size, dpr=, high=units off the ground, speed= camera speed 0..1, t=time, grey=1 quarter-size grey,
 *   flush=1 with perf reads a pixel back after each frame, so the figure includes rasterising;
 *   live=1 scrolls, perf=1 measures at 1500 units a second and prints figures.
 */
import { createRun } from "../src/engine/step.ts";
import { TUNING } from "../src/engine/tuning.ts";
import { createCameraRig } from "../src/render/camera.ts";
import { inksFor, negative, PELTS } from "../src/render/inks.ts";
import type { FrameView, Painting } from "../src/render/types.ts";
import { createWorld } from "../src/render/world/index.ts";

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const W = num("w", innerWidth), H = num("h", innerHeight), DPR = num("dpr", devicePixelRatio);
const stage = document.getElementById("stage")!, log = document.getElementById("log")!;

function scene(landIndex: number, w: number, h: number, dpr: number, cssWidth = w) {
  const canvas = document.createElement("canvas"); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.style.width = `${cssWidth}px`; stage.append(canvas);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const world = createWorld(), rig = createCameraRig(); world.resize(w, h, dpr);
  const run = createRun({ mode: "roll", seed: num("seed", 20261230) });
  const land = run.terrain.land(landIndex); const at = q.get("x") ?? "1500";
  const put = (x: number) => {
    const high = num("high", 0), speed = num("speed", 0.35) * TUNING.maxSpeed;
    run.x = run.prevX = x; run.y = run.prevY = run.terrain.height(x) - high; run.vx = speed; run.vy = 0; run.landIndex = run.terrain.landAt(x).index;
  };
  put(at === "ramp" ? land.lipX - 60 : at === "water" ? land.waterX0 + 260 : land.x0 + Number(at) + (landIndex === 0 ? 4000 : 0));
  rig.reset(run, w, h, "over");
  const times = { back: 0, ground: 0, grain: 0 };
  const draw = (time: number, dt: number) => {
    if (dt > 0) rig.update(run, run.x, run.y, w, h, dt, false, "over", 50);
    const { camera } = rig; const halfW = w / 2 / camera.zoom, halfH = h / 2 / camera.zoom;
    const view: FrameView = { run, ghost: null, alpha: 1, time, dt, scene: "play", pelt: "persimmon", moonPhase: num("phase", 0.66), reducedMotion: q.has("calm"), hint: null };
    const p: Painting = {
      ctx, width: w, height: h, dpr, camera, view, bodyX: run.x, bodyY: run.y, left: camera.x - halfW, right: camera.x + halfW, top: camera.y - halfH, bottom: camera.y + halfH,
      toWorld() { const k = camera.zoom * dpr; ctx.setTransform(k, 0, 0, k, (w / 2) * dpr - camera.x * k, (h / 2) * dpr - camera.y * k); },
      toScreen() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); },
    };
    const flip = q.has("neg"), dawn = num("dawn", 0); const t0 = performance.now();
    for (let l = run.terrain.landAt(p.left); l.x0 < p.right; l = run.terrain.land(l.index + 1)) {
      const from = Math.max(0, (l.x0 - p.left) * camera.zoom), to = Math.min(w, (l.x1 - p.left) * camera.zoom); const k = flip ? negative(inksFor(l.index)) : inksFor(l.index);
      p.toScreen(); ctx.save(); ctx.beginPath(); ctx.rect(from, 0, to - from, h); ctx.clip(); world.drawBackdrop(p, k, dawn); ctx.restore();
    }
    const t1 = performance.now(); p.toWorld(); world.drawGround(p, flip ? negative : null); const t2 = performance.now();
    // Stand-in for the pangolin: size and double outline only.
    const pelt = PELTS[0]!, r = Math.max(TUNING.radius, 17 / camera.zoom); const inks = inksFor(run.landIndex);
    for (const [extra, ink] of [[7, inks.key], [4, inks.paper], [0, pelt.scale]] as const) { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(run.x, run.y - TUNING.radius, r + extra, 0, 7); ctx.fill(); }
    const t3 = performance.now(); p.toScreen(); world.drawGrain(p); const t4 = performance.now();
    times.back = t1 - t0; times.ground = t2 - t1; times.grain = t4 - t3;
    return times.back + times.ground + times.grain;
  };
  return { canvas, draw, put, run, times, world };
}

function squint(source: HTMLCanvasElement, w: number, h: number) {
  const small = document.createElement("canvas"); small.width = Math.round(w / 4); small.height = Math.round(h / 4); const c = small.getContext("2d")!;
  c.imageSmoothingQuality = "high"; c.drawImage(source, 0, 0, small.width, small.height); const d = c.getImageData(0, 0, small.width, small.height);
  for (let i = 0; i < d.data.length; i += 4) d.data[i] = d.data[i + 1] = d.data[i + 2] = 0.2126 * d.data[i]! + 0.7152 * d.data[i + 1]! + 0.0722 * d.data[i + 2]!;
  c.putImageData(d, 0, 0); return small;
}

if (q.get("land") === "all") {
  const cols = num("cols", 2), cell = Math.floor(innerWidth / cols); stage.style.cssText = `display:grid;grid-template-columns:repeat(${cols},${cell}px)`;
  for (let i = 0; i < 6; i++) {
    const s = scene(i, W, H, DPR, cell); s.draw(0, 0);
    if (q.has("grey")) { const g = squint(s.canvas, W, H); s.canvas.replaceWith(g); g.style.width = q.has("actual") ? "" : `${cell}px`; }
  }
} else {
  const s = scene(num("land", 0), W, H, DPR); s.draw(num("t", 0), 0);
  if (q.has("grey")) { const g = squint(s.canvas, W, H); s.canvas.replaceWith(g); }
  if (q.has("live") || q.has("perf")) {
    const seen = new Set<number>(), all: number[] = [], gaps: number[] = []; const sums = { back: 0, ground: 0, grain: 0 }; let last = performance.now(), n = 0; const start = s.run.x;
    const tick = (now: number) => {
      const dt = q.has("perf") ? 1 / 60 : Math.min(0.05, (now - last) / 1000); gaps.push(now - last); last = now; n++;
      s.put(start + (n / 60) * (q.has("perf") ? 1500 : 600)); const t0 = performance.now(); let ms = s.draw(n / 60, dt); seen.add(Math.floor(s.run.x / 420));
      if (q.has("flush")) { s.canvas.getContext("2d")!.getImageData(5, 5, 1, 1); ms = performance.now() - t0; }
      if (n > 5) { all.push(ms); sums.back += s.times.back; sums.ground += s.times.ground; sums.grain += s.times.grain; }
      if (q.has("perf") && n >= num("frames", 900)) {
        const o = [...all].sort((a, b) => a - b), g = gaps.slice(5).sort((a, b) => a - b); const mean = all.reduce((a, b) => a + b, 0) / all.length;
        log.textContent = `frames ${all.length}  script mean ${mean.toFixed(2)} ms  p50 ${o[o.length >> 1]!.toFixed(2)}  p95 ${o[Math.floor(o.length * 0.95)]!.toFixed(2)}  p99 ${o[Math.floor(o.length * 0.99)]!.toFixed(2)}  max ${o.at(-1)!.toFixed(2)}\nbackdrop ${(sums.back / all.length).toFixed(2)}  ground ${(sums.ground / all.length).toFixed(2)}  grain ${(sums.grain / all.length).toFixed(3)}\nframe gap p50 ${g[g.length >> 1]!.toFixed(1)}  p95 ${g[Math.floor(g.length * 0.95)]!.toFixed(1)}\nchunks cached ${s.world.cached}, stretches of 420 units crossed ${seen.size}, end land ${s.run.landIndex}`;
        document.title = "done"; console.info(log.textContent); return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
