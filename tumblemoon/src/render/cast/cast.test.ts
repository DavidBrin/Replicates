import { describe, expect, it } from "vitest";
import { autopilot } from "../../engine/autopilot.ts";
import { createRng } from "../../engine/prng.ts";
import { createRun, step } from "../../engine/step.ts";
import type { GameEvent, RunState } from "../../engine/types.ts";
import { LANDS, negative, PELTS } from "../inks.ts";
import { createCameraRig } from "../camera.ts";
import { bodyBox, labelCorner } from "../keepout.ts";
import type { Painting } from "../types.ts";
import { restingFigure } from "./figure.ts";
import { createCast, drawPeltSwatch } from "./index.ts";
import { createPangolin } from "./pangolin.ts";
import { createParticles, PARTICLE_CAP, SHAVING } from "./particles.ts";
import { bendSpine, createSpine, SAMPLES } from "./spine.ts";
import { createTape } from "./tape.ts";

class FakePath { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} closePath() {} }
Object.assign(globalThis, { Path2D: FakePath });
// jsdom has no 2D canvas; without this the ghost's cut-out block logs an error for every frame.
HTMLCanvasElement.prototype.getContext = (() => null) as never;

/** A context that writes down everything done to it. */
function recorder(): { ctx: CanvasRenderingContext2D; log: string[]; bad: () => string | undefined } {
  const log: string[] = [], state: Record<string, unknown> = { globalAlpha: 1 };
  const ctx = new Proxy(state, {
    get: (s, k) => (k in s ? s[k as string] : (...args: unknown[]) => { log.push(`${String(k)}(${args.map((a) => (a instanceof FakePath ? "path" : String(a))).join(",")})`); }),
    set: (s, k, v) => { s[k as string] = v; log.push(`${String(k)}=${String(v)}`); return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, log, bad: () => log.find((l) => /NaN|Infinity|undefined/.test(l)) };
}

function painting(run: RunState, ghost: RunState | null, ctx: CanvasRenderingContext2D, over: Partial<Painting["view"]> = {}): Painting {
  return {
    ctx, width: 1440, height: 900, dpr: 2, camera: { x: run.x, y: run.y, zoom: 1 }, bodyX: run.x, bodyY: run.y,
    left: run.x - 720, right: run.x + 720, top: run.y - 450, bottom: run.y + 450, toWorld() {}, toScreen() {},
    view: { run, ghost, alpha: 1, time: run.tick / 120, dt: 1 / 60, scene: "play", pelt: "moss", moonPhase: 0.5, reducedMotion: false, hint: "hold", ...over },
  };
}

describe("the spine", () => {
  it("stays finite and never tears, whatever the curl and pose", () => {
    const s = createSpine();
    for (let i = 0; i <= 100; i++) for (const pose of [{}, { air: 1, wag: 0.7 }, { swim: 1 }, { sleep: 1, breath: 1 }]) {
      bendSpine(s, { ...restingFigure(), ...pose, curl: i / 100 });
      for (const v of [s.neckX, s.neckY, s.neckAngle, s.x[0]!, s.y[0]!, s.x[SAMPLES - 1]!, s.y[SAMPLES - 1]!]) expect(Number.isFinite(v)).toBe(true);
      for (let k = 1; k < SAMPLES; k++) expect(Math.hypot(s.x[k]! - s.x[k - 1]!, s.y[k]! - s.y[k - 1]!)).toBeLessThan(5);
    }
  });
  it("moves a little for a little curl: no pop anywhere between stretched and ball", () => {
    const s = createSpine(); let before: number[] | null = null;
    for (let i = 0; i <= 200; i++) {
      bendSpine(s, { ...restingFigure(), curl: i / 200 });
      const now = [...s.x, ...s.y, s.neckX, s.neckY];
      if (before) now.forEach((v, k) => expect(Math.abs(v - before![k]!)).toBeLessThan(2.5));
      before = now;
    }
  });
  it("closes into a ball of the engine's size", () => {
    const s = createSpine(); bendSpine(s, { ...restingFigure(), curl: 1 });
    for (let i = 0; i < SAMPLES; i++) { const r = Math.hypot(s.x[i]!, s.y[i]!); expect(r).toBeGreaterThan(17); expect(r).toBeLessThan(22.5); }
  });
});

describe("particles", () => {
  it("never exceed the cap, and all end", () => {
    const p = createParticles(createRng(1));
    for (let i = 0; i < 1000; i++) p.spawn({ kind: SHAVING, ink: "paper", x: 0, y: 0, vx: 1, vy: 1, size: 5, life: 0.5, gravity: 0 });
    expect(p.live).toBe(PARTICLE_CAP);
    for (let i = 0; i < 40; i++) p.update(1 / 60);
    expect(p.live).toBe(0);
  });
});

describe("the cast", () => {
  it("draws a whole run without a bad number, and drawing changes nothing", () => {
    const run = createRun({ mode: "roll", seed: 7 }), ghost = createRun({ mode: "roll", seed: 7 }), cast = createCast(), out: GameEvent[] = [];
    let compared = 0;
    for (let frame = 0; frame < 1500; frame++) {
      for (let i = 0; i < 2; i++) { step(run, autopilot(run), out); step(ghost, false, []); }
      cast.notify(out, run); out.length = 0;
      const rec = recorder(), p = painting(run, ghost, rec.ctx, { reducedMotion: frame > 1200, hint: frame % 90 < 45 ? "hold" : null });
      cast.pose(p.view, p.bodyX, p.view.ghost?.x ?? 0); cast.update(p);
      if (frame % 10) continue;
      const paint = () => { const from = rec.log.length, k = negative(LANDS[0]!); cast.drawPickups(p, k); cast.drawGhost(p, ghost, k); cast.drawPangolin(p, k, PELTS[1]!); cast.drawEffects(p, k); return rec.log.slice(from); };
      const once = paint(), twice = paint();
      expect(twice).toEqual(once); expect(rec.bad()).toBeUndefined(); compared++;
      expect(once.filter((l) => l === "save()").length).toBe(once.filter((l) => l === "restore()").length);
      expect(once.some((l) => /^(globalAlpha|filter|shadowBlur)=/.test(l))).toBe(false);
    }
    expect(compared).toBe(150);
  });
  it("sleeps, and a time step of zero or a whole second does no harm", () => {
    const run = createRun({ mode: "roll", seed: 5 }), cast = createCast();
    while (run.phase === "rolling") step(run, false, []);
    for (const dt of [0, 1, 1 / 60, 0.1, 0]) for (let i = 0; i < 40; i++) {
      step(run, false, []);
      const rec = recorder(), p = painting(run, null, rec.ctx, { dt, hint: null });
      cast.pose(p.view, p.bodyX, p.view.ghost?.x ?? 0); cast.update(p); cast.drawPangolin(p, LANDS[1]!, PELTS[0]!); cast.drawEffects(p, LANDS[1]!); expect(rec.bad()).toBeUndefined();
    }
  });
  it("never prints a word on the pangolin or under the score, on any screen", () => {
    let words = 0; const sides = new Set<string>();
    for (const [width, height] of [[568, 300], [664, 390], [844, 340], [1280, 800], [700, 900]] as const) for (const seed of [3, 8]) {
      const run = createRun({ mode: "roll", seed }), cast = createCast(), rig = createCameraRig(), out: GameEvent[] = [];
      rig.reset(run, width, height, "play");
      for (let frame = 0; frame < 2400 && run.phase === "rolling"; frame++) {
        for (let i = 0; i < 4; i++) step(run, autopilot(run), out);
        const rec = recorder(), hint = frame % 240 < 120 ? (run.holding ? "hold" : "release") : null;
        cast.pose(painting(run, null, rec.ctx, { hint, dt: 1 / 30 }).view, run.x, 0);
        rig.update(run, run.x, run.y, width, height, 1 / 30, false, "play", -cast.reach.top);
        const p = { ...painting(run, null, rec.ctx, { hint, dt: 1 / 30 }), width, height, camera: rig.camera };
        cast.notify(out, run); out.length = 0; cast.update(p);
        const from = rec.log.length; cast.drawEffects(p, LANDS[0]!);
        const { x, y, zoom } = rig.camera, body = bodyBox(cast.reach, (run.x - x) * zoom + width / 2, (run.y - y) * zoom + height / 2, zoom), corner = labelCorner(height);
        expect(body.top).toBeGreaterThanOrEqual(corner.bottom);
        rec.log.slice(from).forEach((line, i, log) => {
          if (!line.startsWith("fillText")) return;
          const text = line.slice(9, -5), start = log.slice(0, i).lastIndexOf("save()");
          const [wx, wy] = log[start + 1]!.slice(10, -1).split(",").map(Number) as [number, number];
          const pop = Number(log[start + 3]!.slice(6).split(",")[0]), px = Number(/900 ([\d.]+)px/.exec(log.slice(start).find((l) => l.startsWith("font="))!)![1]);
          // Measured in the browser: no word is wider than 0.45 of its size a letter, plus the outlines.
          const half = ((text.length * 0.45 + 0.36) * px * pop) / 2, tall = px * 0.55 * pop;
          const beside = wx - half >= body.right || wx + half <= body.left || wy + tall <= body.top || wy - tall >= body.bottom;
          if (!beside) throw new Error(`${width}x${height} "${text}" at ${wx},${wy} is on the pangolin ${JSON.stringify(body)}`);
          expect(wx - half >= corner.right || wy - tall >= corner.bottom - 2).toBe(true);
          words++; sides.add(wx > body.right ? "ahead" : "above");
        });
      }
    }
    expect(words).toBeGreaterThan(1000); expect([...sides].sort()).toEqual(["above", "ahead"]);
  });
  it("measures the pose it draws: longer stretched out than rolled up", () => {
    const tape = createTape(), artist = createPangolin();
    const wide = (curl: number) => { artist.silhouette(tape.ctx, { ...restingFigure(), curl }, () => undefined); const b = tape.take(); return b.right - b.left; };
    expect(wide(1)).toBeGreaterThan(38); expect(wide(1)).toBeLessThan(56); expect(wide(0)).toBeGreaterThan(110); expect(wide(0)).toBeLessThan(190);
  });
  it("gives no points in a stroll", () => {
    const run = createRun({ mode: "stroll", seed: 7 }), cast = createCast(), rec = recorder(), p = painting(run, null, rec.ctx, { hint: null });
    cast.notify([{ type: "leap", points: 100 }], run); cast.pose(p.view, p.bodyX, p.view.ghost?.x ?? 0); cast.update(p); cast.drawEffects(p, LANDS[0]!);
    const text = rec.log.filter((l) => l.startsWith("fillText"));
    expect(text.length).toBe(1); expect(text[0]).toContain("Leap"); expect(text[0]).not.toContain("+");
  });
  it("draws a swatch at any curl", () => {
    for (const pelt of PELTS) for (const curl of [0, 0.5, 1]) { const rec = recorder(); drawPeltSwatch(rec.ctx, 120, 60, pelt, curl); expect(rec.bad()).toBeUndefined(); expect(rec.log.length).toBeGreaterThan(50); }
  });
});
