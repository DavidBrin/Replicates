import { dawnCloseness } from "../engine/step.ts";
import type { RunState } from "../engine/types.ts";
import { createCameraRig } from "./camera.ts";
import { createCast } from "./cast/index.ts";
import { inksFor, negative, PELTS } from "./inks.ts";
import { bodyBox, type Box } from "./keepout.ts";
import type { Painting, Renderer } from "./types.ts";
import { createWorld } from "./world/index.ts";

const WIPE_SECONDS = 0.55;

/** Draws one frame: the world in the land's inks, and, while moonstruck, its negative through a growing disc. */
export function createRenderer(canvas: HTMLCanvasElement): Renderer {
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("This browser cannot draw a 2D canvas.");
  const ctx: CanvasRenderingContext2D = context;
  const world = createWorld(); const cast = createCast(); const rig = createCameraRig();
  let width = 1, height = 1, dpr = 1;
  /** The shortest time either face of the print is shown, so a quick loss never flickers. */
  let held = 1;
  let wipe = 0; let dawnShown = 0; let needsReset = true;
  let goal: 0 | 1 = 0;
  let subject: RunState | null = null;
  let body: Box = { left: 0, top: 0, right: 0, bottom: 0 };

  /** Each land's sky starts where the land does: the next print slides in beside the last. */
  function backdrops(p: Painting, flip: boolean): void {
    const { terrain } = p.view.run;
    for (let land = terrain.landAt(p.left); land.x0 < p.right; land = terrain.land(land.index + 1)) {
      const from = Math.max(0, (land.x0 - p.left) * p.camera.zoom), to = Math.min(width, (land.x1 - p.left) * p.camera.zoom);
      const k = flip ? negative(inksFor(land.index)) : inksFor(land.index);
      p.toScreen();
      if (from <= 0 && to >= width) { world.drawBackdrop(p, k, dawnShown); return; }
      ctx.save(); ctx.beginPath(); ctx.rect(from, 0, to - from, height); ctx.clip();
      world.drawBackdrop(p, k, dawnShown); ctx.restore();
    }
  }

  return {
    get body() { return body; },
    resize(w, h, ratio) {
      width = Math.max(1, w); height = Math.max(1, h); dpr = Math.min(2, Math.max(1, ratio));
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      world.resize(width, height, dpr); needsReset = true;
    },
    reset(run) { subject = run; cast.reset(); wipe = 0; goal = 0; held = 1; dawnShown = dawnCloseness(run); needsReset = true; },
    notify(events, run) { cast.notify(events, run); },
    draw(view) {
      const { run } = view;
      if (needsReset || subject !== run) { rig.reset(run, width, height, view.scene); needsReset = false; subject = run; }
      const bodyX = run.prevX + (run.x - run.prevX) * view.alpha;
      const bodyY = run.prevY + (run.y - run.prevY) * view.alpha;
      cast.pose(view, bodyX, view.ghost ? view.ghost.prevX + (view.ghost.x - view.ghost.prevX) * view.alpha : 0);
      rig.update(run, bodyX, bodyY, width, height, view.dt, view.reducedMotion, view.scene, -cast.reach.top);
      const { camera } = rig;
      const halfW = width / 2 / camera.zoom, halfH = height / 2 / camera.zoom;
      const p: Painting = {
        ctx, width, height, dpr, camera, view, bodyX, bodyY,
        left: camera.x - halfW, right: camera.x + halfW, top: camera.y - halfH, bottom: camera.y + halfH,
        toWorld() {
          const k = camera.zoom * dpr;
          ctx.setTransform(k, 0, 0, k, (width / 2) * dpr - camera.x * k, (height / 2) * dpr - camera.y * k);
        },
        toScreen() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); },
      };
      dawnShown += (dawnCloseness(run) - dawnShown) * (1 - Math.exp(-3 * view.dt));
      held += view.dt;
      const wanted = run.moonstruck > 0 ? 1 : 0;
      if (wanted !== goal && held >= 1) { goal = wanted; held = 0; }
      wipe = wipe < goal ? Math.min(goal, wipe + view.dt / WIPE_SECONDS) : Math.max(goal, wipe - view.dt / WIPE_SECONDS);

      cast.update(p);
      body = bodyBox(cast.reach, (bodyX - camera.x) * camera.zoom + width / 2, (bodyY - camera.y) * camera.zoom + height / 2, camera.zoom);
      const inks = inksFor(run.landIndex); const pelt = PELTS.find((x) => x.id === view.pelt) ?? PELTS[0]!;
      const paint = (flip: boolean) => {
        const k = flip ? negative(inks) : inks;
        backdrops(p, flip);
        p.toWorld(); world.drawGround(p, flip ? negative : null);
        cast.drawPickups(p, k);
        if (view.ghost) cast.drawGhost(p, view.ghost, k);
        cast.drawPangolin(p, k, pelt);
        cast.drawEffects(p, k);
      };
      if (wipe < 1) paint(false);
      if (wipe > 0) {
        ctx.save();
        if (wipe < 1 && view.reducedMotion) ctx.globalAlpha = wipe;
        else if (wipe < 1) {
          p.toScreen();
          const sx = (bodyX - camera.x) * camera.zoom + width / 2, sy = (bodyY - camera.y) * camera.zoom + height / 2;
          const eased = wipe * wipe * (3 - 2 * wipe);
          ctx.beginPath(); ctx.arc(sx, sy, eased * Math.hypot(Math.max(sx, width - sx), Math.max(sy, height - sy)), 0, Math.PI * 2); ctx.clip();
        }
        paint(true);
        ctx.restore();
      }
      p.toScreen(); world.drawGrain(p);
    },
  };
}
