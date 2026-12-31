import { TUNING } from "../../engine/tuning.ts";
import type { GameEvent, RunState } from "../../engine/types.ts";
import { createRng } from "../../engine/prng.ts";
import { gouge } from "../carve.ts";
import type { Inks } from "../inks.ts";
import { bodyBox, stack, type Box, type Item, type Side } from "../keepout.ts";
import type { Painting } from "../types.ts";
import { letter, roughWidth } from "./lettering.ts";
import { createParticles, DROP, DUST, LINE, NICK, SHAVING, type ParticleInk } from "./particles.ts";

interface Word { text: string; age: number; life: number; px: number; slot: number; loud: boolean }
interface Mark { kind: "swish" | "rays" | "crown" | "ring"; age: number; life: number; x: number; y: number; angle: number; size: number }

const TRAIL = 30, TRAIL_GAP = 15;
const SHAVING_INKS: readonly ParticleInk[] = ["hillCut", "hillCut", "paper", "hill"];
const out3 = (t: number): number => 1 - (1 - t) ** 3;

export interface Effects {
  readonly particles: number;
  reset(): void;
  notify(events: readonly GameEvent[], run: RunState): void;
  update(p: Painting): void;
  /** Under the pangolin: its trail, and the coach's marks on the slopes ahead. */
  drawUnder(p: Painting, inks: Inks): void;
  /** `reach` is how far the pangolin's pose stretches; words keep out of it. */
  drawOver(p: Painting, inks: Inks, reach: Box): void;
}

export function createEffects(): Effects {
  const rng = createRng(0x70616e67);
  const particles = createParticles(rng);
  const words: Word[] = []; const marks: Mark[] = [];
  const trailX = new Float32Array(TRAIL), trailY = new Float32Array(TRAIL);
  let trailHead = 0, trailCount = 0, trailFade = 0, streakFor = 0;
  let calm = false, toRoll = 0, toRush = 0;
  let hint: Painting["view"]["hint"] = null, hintAge = 1;
  let wordSide: Side = "above", sideAge = 1;

  /** Always thrown back and up: nothing may land on the ground the player is reading. */
  function shavings(count: number, x: number, y: number, run: RunState, power: number): void {
    const n = Math.ceil(count * (calm ? 0.25 : 1)), v = Math.hypot(run.vx, run.vy) || 1, tx = run.vx / v, ty = run.vy / v;
    for (let i = 0; i < n; i++) {
      const back = rng.range(-0.1, 0.62) * v, up = rng.range(90, 480) * power;
      particles.spawn({
        kind: SHAVING, ink: rng.pick(SHAVING_INKS), x: x - tx * rng.range(4, 20), y: y - rng.range(2, 9),
        vx: tx * back - rng.range(0, 210) + ty * up * 0.35, vy: ty * back - up, size: rng.range(6.5, 13) * (0.75 + power * 0.25), life: rng.range(0.55, 1.05), gravity: 380,
      });
    }
  }
  function burst(count: number, kind: number, inks: readonly ParticleInk[], x: number, y: number, power: number, size: number, gravity: number, carryX = 0): void {
    const n = Math.ceil(count * (calm ? 0.35 : 1));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng.range(-0.25, 0.25), v = power * rng.range(0.6, 1.1);
      particles.spawn({ kind, ink: inks[i % inks.length]!, x: x + Math.cos(a) * 12, y: y + Math.sin(a) * 12, vx: Math.cos(a) * v + carryX, vy: Math.sin(a) * v, size: size * rng.range(0.75, 1.2), life: rng.range(0.28, 0.5), gravity, angle: kind === NICK ? a : undefined });
    }
  }
  /** Water, up and mostly back, so it never crowns the pangolin's own head. */
  function spray(n: number, x: number, y: number, power: number, carryX: number): void {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + rng.range(-1, 0.5), v = rng.range(150, 420) * power;
      particles.spawn({ kind: DROP, ink: i % 3 ? "waterCut" : "paper", x: x + rng.range(-26, 12), y: y - 3, vx: Math.cos(a) * v + carryX, vy: Math.sin(a) * v, size: rng.range(4, 7.5), life: rng.range(0.45, 0.8), gravity: 950 });
    }
  }
  function say(text: string, points: number, px: number, life: number, loud: boolean, run: RunState): void {
    let slot = 0; while (words.some((w) => w.slot === slot)) slot++;
    if (slot > 2) slot = words.shift()!.slot;
    words.push({ text: points > 0 && run.mode !== "stroll" ? `${text} +${points}` : text, age: 0, life, px, slot, loud });
  }
  const mark = (kind: Mark["kind"], life: number, x: number, y: number, angle: number, size: number) => { if (marks.length > 7) marks.shift(); marks.push({ kind, age: 0, life, x, y, angle, size }); };

  function on(e: GameEvent, run: RunState): void {
    const { x, y } = run, cy = y - TUNING.radius;
    switch (e.type) {
      case "launch": shavings(6 + e.speed / 90, x, y, run, 0.75); break;
      case "land": {
        const lean = Math.atan(run.terrain.slope(e.x));
        if (e.grade === "smooth") {
          shavings(12 + Math.min(e.streak, 5) * 2, e.x, e.y, run, 0.9);
          mark("swish", 0.62, e.x, e.y, lean, 1 + Math.min(e.streak, 5) * 0.09);
          say("Smooth", e.points, 32 + Math.min(e.streak, 4) * 2, 0.95, true, run);
        } else if (e.grade === "thud") {
          burst(10, DUST, ["hillDeep", "hill"], e.x - 6, e.y - 8, 210, 8.5, -30, run.vx * 0.25); shavings(4, e.x, e.y, run, 0.5);
        } else shavings(7, e.x, e.y, run, 0.6);
        break;
      }
      case "firefly": burst(7, NICK, ["accent", "accent", "paper"], e.x, e.y, 210, 7, 0, run.vx * 0.3); break;
      case "dew": streakFor = 0.9; spray(calm ? 5 : 16, e.x - 14, e.y, 0.55, run.vx * 0.3); break;
      case "cloud": say(run.mode !== "stroll" ? "Dawn falls back" : "Cloud", e.points, 36, 1.2, true, run); mark("ring", 0.7, x, cy, 0, 1); burst(9, DUST, ["paper"], x, cy, 170, 8, 30, run.vx * 0.5); break;
      case "leap": say("Leap", e.points, 46, 1.4, true, run); mark("rays", 0.55, x, cy, 0, 1); shavings(14, x, y, run, 1.25); break;
      case "moonstruck": if (e.on) { say("Moonstruck", 0, 46, 1.5, true, run); mark("rays", 0.7, x, cy, 0, 1.5); } break;
      case "splash": {
        mark("crown", 0.55, e.x, e.y, 0, 0.8 + Math.min(1, e.speed / 1100) * 0.6);
        spray(calm ? 6 : 22, e.x, e.y, 0.7 + e.speed / 2400, 60);
        break;
      }
      default: break;
    }
  }

  function trail(p: Painting, ctx: CanvasRenderingContext2D, inks: Inks): void {
    if (trailCount < 3) return;
    const zoom = p.camera.zoom; ctx.lineJoin = "round";
    // Three lanes of separate cuts, as a printmaker shows a path of light.
    for (let lane = 0; lane < 3; lane++) {
      ctx.beginPath();
      for (let i = lane; i + 2 < trailCount; i += 3) {
        const at = (k: number) => (trailHead - 1 - k + TRAIL * 2) % TRAIL, a = at(i + 2), b = at(i);
        const near = 1 - i / TRAIL, off = (lane - 1) * 8 * near;
        const ax = trailX[a]!, ay = trailY[a]!, bx = trailX[b]!, by = trailY[b]!, l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * off, ny = (bx - ax) / l * off;
        gouge(ctx, ax + nx, ay + ny, bx + nx, by + ny, (lane === 1 ? 7 : 4.6) * near + 0.6, 0, 0.62);
      }
      ctx.strokeStyle = inks.key; ctx.lineWidth = Math.max(1.8, 2 / zoom); ctx.stroke();
      ctx.fillStyle = streakFor > 0 && p.view.run.moonstruck <= 0 ? inks.waterCut : lane === 1 ? inks.paper : inks.accent; ctx.fill();
    }
  }

  /** A row of small arrowheads just above each downhill ahead: here is where to hold. */
  function slopes(p: Painting, ctx: CanvasRenderingContext2D, inks: Inks): void {
    const { terrain } = p.view.run, zoom = p.camera.zoom, GAP = 38, k = Math.max(1, 0.85 / zoom);
    ctx.beginPath(); let any = false;
    for (let x = Math.ceil((p.bodyX + 46) / GAP) * GAP; x < p.right + 10; x += GAP) {
      const slope = terrain.slope(x); if (slope <= 0.05) continue;
      const kind = terrain.kindAt(x); if (kind === "cliff" || kind === "water") continue;
      const c = 1 / Math.sqrt(1 + slope * slope), s = slope * c, u = 6.2 * k, y = terrain.height(x);
      const px = (a: number, b: number) => x + a * u * c - (b * u - 13 * k) * s, py = (a: number, b: number) => y + a * u * s + (b * u - 13 * k) * c;
      ctx.moveTo(px(-0.9, -1), py(-0.9, -1)); ctx.lineTo(px(0.1, -1), py(0.1, -1)); ctx.lineTo(px(1.1, 0), py(1.1, 0)); ctx.lineTo(px(0.1, 1), py(0.1, 1)); ctx.lineTo(px(-0.9, 1), py(-0.9, 1)); ctx.lineTo(px(0.1, 0), py(0.1, 0)); ctx.closePath();
      any = true;
    }
    if (!any) return;
    ctx.lineJoin = "round"; ctx.strokeStyle = inks.key; ctx.lineWidth = Math.max(2.6, 2.6 / zoom); ctx.stroke(); ctx.fillStyle = inks.accent; ctx.fill();
  }

  function drawMark(p: Painting, ctx: CanvasRenderingContext2D, inks: Inks, m: Mark): void {
    const t = Math.min(1, m.age / m.life), grow = out3(Math.min(1, t * 1.7)), thin = 1 - t * t, zoom = p.camera.zoom;
    ctx.lineJoin = "round"; ctx.strokeStyle = inks.key; // The key line thins with the cut, or a dead mark would leave a bare wire behind.
    ctx.lineWidth = Math.max(3, 3 / zoom) * Math.min(1, thin * 1.7);
    if (thin < 0.06) return;
    if (m.kind === "swish") {
      // One long clean cut along the slope, with a short one riding on it.
      ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.angle); ctx.scale(m.size, m.size);
      const l = 40 + 150 * grow;
      ctx.beginPath(); gouge(ctx, -l, -30 * grow - 4, 26, -5, 11 * thin, 15 * grow, 0.62); ctx.stroke(); ctx.fillStyle = inks.paper; ctx.fill();
      ctx.beginPath(); gouge(ctx, -l * 0.86, -48 * grow - 6, -14, -24, 6 * thin, 11 * grow, 0.6); ctx.stroke(); ctx.fillStyle = inks.accent; ctx.fill();
      ctx.restore();
    } else if (m.kind === "crown") {
      ctx.beginPath();
      for (let i = -3; i <= 3; i++) { const a = -Math.PI / 2 + i * 0.3, r0 = 14 + 26 * grow, r1 = r0 + (52 - Math.abs(i) * 7) * m.size * Math.sin(Math.PI * Math.min(1, t * 1.05)); gouge(ctx, m.x + Math.cos(a) * r0 * 1.3, m.y - 2, m.x + Math.cos(a) * r1 * 1.5, m.y + Math.sin(a) * r1, 7 * thin, i * 2.5, 0.35); }
      ctx.stroke(); ctx.fillStyle = inks.waterCut; ctx.fill();
    } else {
      // Rays and ring go with the pangolin, or they would be off the screen before they were seen.
      const cx = p.bodyX, cy = p.bodyY - TUNING.radius, n = m.kind === "rays" ? 18 : 12, r0 = 34 + 74 * grow * m.size;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + 0.2;
        // Nothing below the horizon: that is where the next slope is.
        if (Math.sin(a) > 0.2) continue;
        if (m.kind === "rays") { const r1 = r0 + (34 + (i & 1) * 18) * thin; gouge(ctx, cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, 6 * thin, 0, 0.35); }
        else { const b = a + 0.44; gouge(ctx, cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(b) * r0, cy + Math.sin(b) * r0, 6.5 * thin, -r0 * 0.04, 0.5); }
      }
      ctx.stroke(); ctx.fillStyle = inks.paper; ctx.fill();
    }
  }

  /** The coach's word and the score words, printed where they cannot cover the pangolin. */
  function drawWords(p: Painting, ctx: CanvasRenderingContext2D, inks: Inks, reach: Box): void {
    const sx = (p.bodyX - p.camera.x) * p.camera.zoom + p.width / 2, sy = (p.bodyY - p.camera.y) * p.camera.zoom + p.height / 2;
    const small = Math.min(p.width, p.height) < 640 ? 0.78 : 1, lines = [...words].sort((a, b) => a.slot - b.slot);
    // The coach's word keeps its place at the head of the stack; the rest close up behind it.
    const items: Item[] = [];
    const text = hint === "hold" ? "Hold" : "Let go", hintPx = 50 * small;
    // Room for each word at its largest, when it has just been stamped.
    if (hint) items.push({ half: roughWidth(text, hintPx) * 0.62, tall: hintPx * 1.35 });
    for (const w of lines) items.push({ half: roughWidth(w.text, w.px * small) * 0.56, tall: w.px * small * 1.3 });
    const { side, at } = stack(items, bodyBox(reach, sx, sy, p.camera.zoom), sx, p.height, wordSide);
    // Changing sides is a fresh stamp, not a slide across the pangolin.
    if (side !== wordSide) { wordSide = side; sideAge = 0; }
    const stamp = calm ? 1 : Math.min(1, 0.4 + sideAge / 0.1);
    if (hint) {
      const pop = stamp * (calm ? 1 : 1 + 0.32 * Math.max(0, 1 - hintAge / 0.13) ** 2);
      letter(ctx, text, at[0]!.x, at[0]!.y, hintPx, inks, hint === "hold", pop, pop, -0.05);
    }
    lines.forEach((w, i) => {
      const t = w.age, end = Math.min(1, (w.life - t) / 0.12), { x, y } = at[i + (hint ? 1 : 0)]!;
      const pop = stamp * (calm ? 1 : t < 0.09 ? 0.55 + 6.7 * t : 1 + 0.15 * Math.max(0, 1 - (t - 0.09) / 0.12));
      letter(ctx, w.text, x, y, w.px * small, inks, w.loud, pop, pop * Math.max(0, end), -0.045);
    });
  }

  return {
    get particles() { return particles.live; },
    reset() { particles.clear(); words.length = 0; marks.length = 0; trailCount = 0; streakFor = 0; toRoll = 0; toRush = 0; hint = null; hintAge = 1; wordSide = "above"; sideAge = 1; },
    notify(events, run) { for (const e of events) on(e, run); },
    update(p) {
      const { view, bodyX, bodyY } = p, { run, dt } = view;
      calm = view.reducedMotion;
      particles.update(dt);
      for (let i = words.length - 1; i >= 0; i--) { const w = words[i]!; w.age += dt; if (w.age >= w.life) words.splice(i, 1); }
      for (let i = marks.length - 1; i >= 0; i--) { const m = marks[i]!; m.age += dt; if (m.age >= m.life) marks.splice(i, 1); }
      if (view.hint !== hint) { hint = view.hint; hintAge = 0; } else hintAge += dt;
      sideAge += dt;
      if (dt <= 0) return;

      const speed = Math.hypot(run.vx, run.vy);
      if (run.grounded && !run.inWater && run.curl > 0.6 && run.phase === "rolling" && speed > 330) {
        toRoll += dt * Math.min(54, (speed - 330) * 0.075) * (calm ? 0.2 : 1);
        while (toRoll >= 1) { toRoll--; shavings(1, bodyX, bodyY, run, 0.42 + speed / 2600); }
      }
      if (!calm && speed > 1080) {
        toRush += dt * Math.min(46, (speed - 1080) * 0.12);
        const c = run.vx / speed, s = run.vy / speed;
        while (toRush >= 1) {
          toRush--;
          const size = rng.range(30, 62), back = size + rng.range(34, 80), side = run.grounded ? rng.range(16, 62) : rng.range(-30, 60);
          particles.spawn({ kind: LINE, ink: "paper", x: bodyX - c * back + s * side, y: bodyY - s * back - c * side, vx: run.vx * 0.35, vy: run.vy * 0.35, size, life: 0.22, gravity: 0, angle: Math.atan2(run.vy, run.vx) });
        }
      }

      streakFor = Math.max(0, streakFor - dt);
      const cy = bodyY - TUNING.radius;
      if (run.moonstruck > 0 || streakFor > 0) {
        const last = (trailHead - 1 + TRAIL) % TRAIL;
        if (trailCount === 0 || Math.hypot(bodyX - trailX[last]!, cy - trailY[last]!) >= TRAIL_GAP) { trailX[trailHead] = bodyX; trailY[trailHead] = cy; trailHead = (trailHead + 1) % TRAIL; trailCount = Math.min(TRAIL, trailCount + 1); }
        trailFade = 0;
      } else if (trailCount > 0) { trailFade += dt * 90; while (trailFade >= 1 && trailCount > 0) { trailFade--; trailCount--; } }
    },
    drawUnder(p, inks) {
      const { ctx } = p;
      if (p.view.hint) slopes(p, ctx, inks);
      trail(p, ctx, inks);
      for (const m of marks) if (m.kind === "swish") drawMark(p, ctx, inks, m);
    },
    drawOver(p, inks, reach) {
      const { ctx } = p;
      for (const m of marks) if (m.kind !== "swish") drawMark(p, ctx, inks, m);
      particles.draw(ctx, inks, p.camera.zoom);
      if (hint || words.length > 0) { p.toScreen(); drawWords(p, ctx, inks, reach); p.toWorld(); }
    },
  };
}
