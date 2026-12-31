// Contact sheet (default) and live run (?live=1). See the parameters below.
import "@fontsource/londrina-solid/latin-900.css";
import { restingFigure, type Figure } from "../src/render/cast/figure.ts";
import { createPangolin } from "../src/render/cast/pangolin.ts";
import { LANDS, PELTS } from "../src/render/inks.ts";

const q = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>("#c")!;
const dpr = window.devicePixelRatio || 1, W = innerWidth, H = innerHeight;
canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
const ctx = canvas.getContext("2d")!;
ctx.scale(dpr, dpr);
const artist = createPangolin();
const fig = (o: Partial<Figure>): Figure => ({ ...restingFigure(), ...o });

function put(f: Figure, x: number, y: number, zoom: number, pelt = PELTS[0]!, land = LANDS[0]!): void {
  ctx.save(); ctx.translate(x, y); ctx.scale(zoom, zoom);
  artist.draw(ctx, f, pelt, { paper: land.paper, key: land.key, width: Math.max(2, 2 / zoom) });
  ctx.restore();
}
const CURLS = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1];
const POSES: [string, Figure][] = [
  ["walk", fig({ stride: 1, step: 0.4 })], ["walk 2", fig({ stride: 1, step: 2.2 })], ["air", fig({ air: 1, turn: -0.35 })], ["dive", fig({ air: 1, turn: 0.6, stretch: 0.12, heading: 0.6 })],
  ["swim", fig({ swim: 1, side: -1, stride: 1, step: 1 })], ["yawn", fig({ yawn: 1, eye: "blink" })], ["sleep", fig({ sleep: 1, eye: "asleep" })],
  ["squash", fig({ curl: 1, squash: 0.25 })], ["turned", fig({ curl: 1, turn: 2 })], ["wince", fig({ eye: "wince" })], ["happy", fig({ eye: "happy" })],
];
function sheet(): void {
  const bands = [LANDS[3]!.hill, LANDS[0]!.hill, LANDS[0]!.sky];
  bands.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, (H / 3) * i, W, H / 3 + 1); });
  const row = H / 3;
  CURLS.forEach((c, i) => { put(fig({ curl: c, stride: 1 }), W * (0.07 + i * 0.123), row * 0.55, 1.75); put(fig({ curl: c, stride: 1 }), W * (0.07 + i * 0.123), row * 0.85, 0.9); });
  POSES.forEach(([, f], i) => { const n = 6; put(f, W * (0.09 + (i % n) * 0.165), row + row * (i < n ? 0.42 : 0.9), 1.7); });
  PELTS.forEach((p, i) => { put(fig({ stride: 1, step: 0.8 }), W * (0.1 + i * 0.24), row * 2.42, 1.9, p); put(fig({ curl: 1 }), W * (0.2 + i * 0.24), row * 2.42, 1.9, p); put(fig({ stride: 1 }), W * (0.08 + i * 0.24), row * 2.8, 0.8, p); put(fig({ curl: 1, turn: 1 }), W * (0.16 + i * 0.24), row * 2.8, 0.8, p); });
}
function big(): void {
  const f = fig(JSON.parse(q.get("big")!) as Partial<Figure>);
  ctx.fillStyle = LANDS[0]!.sky; ctx.fillRect(0, 0, W, H); ctx.fillStyle = LANDS[0]!.hill; ctx.fillRect(0, H * 0.7, W, H);
  put(f, W * 0.5, H * 0.7, +(q.get("z") ?? 7), PELTS.find((p) => p.id === q.get("pelt")) ?? PELTS[0]!);
}
if (q.has("big")) big(); else if (!q.has("live")) sheet();

// ---- Live run: ?live=1 plus
//   seed, land (inks by index), negative=1, reduced=1, hint=auto|hold|release, pelt, ghost=1, bot=coach|auto|hold|none, mode
//   tick=N         run to a tick and freeze there; add play=1 to go on from it
//   at=smooth|soft|thud|leap|splash|cloud|moonstruck|dew|firefly|launch|asleep|swim, nth=1, after=ticks   freeze just after a moment
//   real=1         draw with the real renderer, world and all
//   bench=1        time the cast alone and print it
import { autopilot, createCoach } from "../src/engine/autopilot.ts";
import { createRun, step } from "../src/engine/step.ts";
import { TUNING } from "../src/engine/tuning.ts";
import type { GameEvent, Mode, RunState } from "../src/engine/types.ts";
import { createCameraRig } from "../src/render/camera.ts";
import { createRenderer } from "../src/render/index.ts";
import { createCast } from "../src/render/cast/index.ts";
import { inksFor, negative } from "../src/render/inks.ts";
import type { FrameView, Painting } from "../src/render/types.ts";

function live(): void {
  const seed = +(q.get("seed") ?? 7), mode = (q.get("mode") ?? "roll") as Mode, reduced = q.has("reduced");
  const run = createRun({ mode, seed }), ghost: RunState | null = q.has("ghost") ? createRun({ mode, seed }) : null;
  const held = q.get("bot"), makeBot = () => (held === "auto" ? autopilot : held === "hold" ? () => true : held === "none" ? () => false : createCoach());
  const bot = makeBot(), ghostBot = q.get("bot") === "auto" ? createCoach() : autopilot;
  const cast = createCast(), rig = createCameraRig(); rig.reset(run, W, H, "over");
  const pelt = PELTS.find((p) => p.id === q.get("pelt")) ?? PELTS[0]!;
  let real: ReturnType<typeof createRenderer> | null = null;
  if (q.has("real")) { const own = document.createElement("canvas"); own.style.cssText = `position:fixed;inset:0;width:${W}px;height:${H}px`; document.body.append(own); real = createRenderer(own); real.resize(W, H, dpr); real.reset(run); }
  const at = q.get("at"), nth = +(q.get("nth") ?? 1), after = +(q.get("after") ?? 12), stopTick = q.has("tick") ? +q.get("tick")! : Infinity;
  let seen = 0, stopAt = stopTick, time = 0, advice = false; const out: GameEvent[] = []; const spent: number[] = [];
  const hits = (e: GameEvent) => e.type === at || (e.type === "land" && e.grade === at);

  const frame = (ticks: number, paint: boolean) => {
    for (let i = 0; i < ticks; i++) {
      advice = bot(run); step(run, advice, out); if (ghost) step(ghost, ghostBot(ghost), []);
      if (at === "swim" && run.inWater && seen === 0) { seen = 1; stopAt = run.tick + after; }
      for (const e of out) if (hits(e) && ++seen === nth) stopAt = run.tick + after;
      cast.notify(out, run); real?.notify(out, run); out.length = 0;
    }
    const dt = ticks * TUNING.dt; time += dt;
    const { x: bodyX, y: bodyY } = run;
    rig.update(run, bodyX, bodyY, W, H, dt, reduced, "over", 50);
    const { camera } = rig, hw = W / 2 / camera.zoom, hh = H / 2 / camera.zoom, want = q.get("hint");
    const view: FrameView = { run, ghost, alpha: 1, time, dt, scene: "play", pelt: pelt.id, moonPhase: 0.5, reducedMotion: reduced, hint: want === "auto" ? (advice ? "hold" : "release") : want === "hold" || want === "release" ? want : null };
    if (real) { real.draw(view); return; }
    const p: Painting = {
      ctx, width: W, height: H, dpr, camera, view, bodyX, bodyY, left: camera.x - hw, right: camera.x + hw, top: camera.y - hh, bottom: camera.y + hh,
      toWorld() { const k = camera.zoom * dpr; ctx.setTransform(k, 0, 0, k, (W / 2) * dpr - camera.x * k, (H / 2) * dpr - camera.y * k); },
      toScreen() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); },
    };
    const land = q.has("land") ? LANDS[+q.get("land")!]! : inksFor(run.landIndex);
    const inks = q.has("negative") || (run.moonstruck > 0 && !q.has("plain")) ? negative(land) : land;
    const t0 = performance.now(); cast.pose(p.view, p.bodyX, p.view.ghost?.x ?? 0); cast.update(p); let used = performance.now() - t0;
    if (paint) {
      p.toScreen(); ctx.fillStyle = inks.sky; ctx.fillRect(0, 0, W, H); p.toWorld();
      for (const water of [false, true]) {
        ctx.beginPath(); ctx.moveTo(p.left, p.bottom);
        for (let x = p.left; x <= p.right + 6; x += 6) { const wet = run.terrain.kindAt(x) === "water"; ctx.lineTo(x, wet === water ? run.terrain.height(x) : p.bottom); }
        ctx.lineTo(p.right, p.bottom); ctx.fillStyle = water ? inks.water : inks.hill; ctx.fill();
      }
      const t1 = performance.now();
      cast.drawPickups(p, inks); if (ghost) cast.drawGhost(p, ghost, inks); cast.drawPangolin(p, inks, pelt); cast.drawEffects(p, inks);
      used += performance.now() - t1;
    }
    spent.push(used);
  };
  if (q.has("bench")) {
    for (let i = 0; i < 120; i++) frame(2, true);
    let i = 0; spent.length = 0;
    const loop = () => { frame(2, true); if (++i < 900) requestAnimationFrame(loop); else { const s = [...spent].sort((a, b) => a - b), mean = s.reduce((a, b) => a + b, 0) / s.length; document.title = `mean ${mean.toFixed(3)} p50 ${s[450]!.toFixed(3)} p95 ${s[855]!.toFixed(3)} p99 ${s[891]!.toFixed(3)} max ${s[899]!.toFixed(3)} ms, reached tick ${run.tick}`; } };
    loop(); return;
  }
  let guard = 0;
  while (run.tick < stopAt && (at || Number.isFinite(stopTick)) && guard++ < 60000) frame(2, false);
  document.title = `tick ${run.tick} x ${run.x.toFixed(0)} v ${Math.hypot(run.vx, run.vy).toFixed(0)} curl ${run.curl.toFixed(2)} zoom ${rig.camera.zoom.toFixed(2)}`;
  if (q.has("play") || (!at && !Number.isFinite(stopTick))) { const loop = () => { frame(2, true); requestAnimationFrame(loop); }; loop(); }
  else { frame(2, true); const { camera } = rig; document.title += ` at ${((run.x - camera.x) * camera.zoom + W / 2).toFixed(0)},${((run.y - camera.y) * camera.zoom + H / 2).toFixed(0)}`; }
}
if (q.has("live")) void document.fonts.load('900 40px "Londrina Solid"').then(live);
