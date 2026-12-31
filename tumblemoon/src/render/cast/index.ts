import type { RunState } from "../../engine/types.ts";
import { gouge } from "../carve.ts";
import { LANDS, type Inks, type Pelt } from "../inks.ts";
import { BALL_REACH, sizeFor, type Box } from "../keepout.ts";
import type { CastPainter, Painting } from "../types.ts";
import { createEffects } from "./effects.ts";
import { createRig, restingFigure } from "./figure.ts";
import { requestLettering } from "./lettering.ts";
import { createPangolin, type Outline } from "./pangolin.ts";
import { createPickups } from "./pickups.ts";
import { createTape } from "./tape.ts";

export function createCast(): CastPainter {
  const artist = createPangolin(), effects = createEffects(), pickups = createPickups();
  const player = createRig(), rival = createRig();
  const line: Outline = { paper: "", key: "", width: 2 };
  let subject: RunState | null = null, racing: RunState | null = null;
  /** Where the ghost is cut out before it is laid on the print. */
  let block: HTMLCanvasElement | null = null;

  const tape = createTape(); let reach: Box = BALL_REACH;
  /** The scales and the two outlines stand this far out from the silhouette. */
  const SKIN = 7;
  /** Grows with the pose at once and shrinks slowly, so words beside it hold still while the tail wags. */
  function measure(dt: number): void {
    artist.silhouette(tape.ctx, player.figure, () => undefined);
    const now = tape.take(), k = Math.exp(-3 * dt);
    const out = (was: number, is: number, grow: 1 | -1) => (grow * is >= grow * was ? is : is + (was - is) * k);
    reach = { left: out(reach.left, now.left - SKIN, -1), top: out(reach.top, now.top - SKIN, -1), right: out(reach.right, now.right + SKIN, 1), bottom: out(reach.bottom, now.bottom + SKIN, 1) };
  }

  requestLettering();

  const ghostX = (p: Painting, g: RunState) => g.prevX + (g.x - g.prevX) * p.view.alpha;
  const ghostY = (p: Painting, g: RunState) => g.prevY + (g.y - g.prevY) * p.view.alpha;

  /** Small cut z's that rise from the nose, larger as they go. */
  function snores(p: Painting, inks: Inks): void {
    const { ctx, view } = p, f = player.figure;
    if (view.run.phase !== "asleep" || f.eye !== "asleep" || (f.sleep < 0.9 && !view.run.inWater) || f.sink > 30) return;
    const k = sizeFor(p.camera.zoom), nose = artist.mouth(f), w = Math.max(2, 2 / p.camera.zoom) / k;
    for (let i = 0; i < 3; i++) {
      const t = (view.time * 0.34 + i / 3) % 1, s = 5.6 * (0.55 + 0.85 * t) * Math.min(1, t * 7, (1 - t) * 7);
      if (s < 0.6) continue;
      ctx.save();
      ctx.translate(p.bodyX + nose.x * k, p.bodyY + nose.y * k); ctx.scale(k, k);
      ctx.translate(2 + t * 34 + Math.sin(t * 7 + i) * 3, -15 - t * 80); ctx.rotate(-0.12 + Math.sin(t * 5 + i) * 0.14);
      ctx.beginPath();
      ctx.moveTo(-s, -s); ctx.lineTo(s, -s * 1.05); ctx.lineTo(s * 0.95, -s * 0.4); ctx.lineTo(-s * 0.15, s * 0.42); ctx.lineTo(s, s * 0.4); ctx.lineTo(s * 1.05, s);
      ctx.lineTo(-s, s * 1.05); ctx.lineTo(-s * 1.02, s * 0.45); ctx.lineTo(s * 0.12, -s * 0.42); ctx.lineTo(-s, -s * 0.38); ctx.closePath();
      ctx.lineJoin = "round"; ctx.strokeStyle = inks.key; ctx.lineWidth = w * 4; ctx.stroke(); ctx.strokeStyle = inks.paper; ctx.lineWidth = w * 2; ctx.stroke();
      ctx.fillStyle = inks.key; ctx.fill(); ctx.restore();
    }
  }

  const cast: CastPainter = {
    get reach() { return reach; },
    reset() { player.reset(); rival.reset(); effects.reset(); subject = racing = null; reach = BALL_REACH; },
    notify(events, run) {
      for (const e of events) {
        if (e.type === "land") {
          player.kick(e.grade === "thud" ? 11 : e.grade === "smooth" ? 3.2 : 4.5 + e.impact * 2);
          player.face(e.grade === "thud" ? "wince" : "happy", e.grade === "thud" ? 0.55 : e.grade === "smooth" ? 0.6 : 0);
        } else if (e.type === "launch") player.kick(-3.4);
        else if (e.type === "curl") player.kick(2.2);
        else if (e.type === "uncurl") player.kick(-2.6);
        else if (e.type === "splash") { player.kick(7); player.face("wince", 0.5); }
        else if (e.type === "leap" || e.type === "cloud") player.face("happy", 0.9);
      }
      effects.notify(events, run);
    },
    pose({ run, ghost, dt, time }, bodyX, rivalX) {
      if (subject && subject !== run) cast.reset();
      subject = run;
      // A long frame is taken in small bites, or the springs would blow up.
      const bites = Math.max(1, Math.ceil(dt / 0.02));
      for (let i = 0; i < bites; i++) player.advance(run, bodyX, Math.min(dt, 0.1) / bites, time);
      if (ghost) {
        if (racing !== ghost) { rival.reset(); racing = ghost; }
        for (let i = 0; i < bites; i++) rival.advance(ghost, rivalX, Math.min(dt, 0.1) / bites, time + 1.3);
      }
      measure(dt);
    },
    update(p) { effects.update(p); },
    drawPickups(p, inks) { p.toWorld(); pickups.draw(p, inks); effects.drawUnder(p, inks); },

    drawGhost(p, ghost, inks) {
      const gx = ghostX(p, ghost), gy = ghostY(p, ghost), { zoom } = p.camera;
      if (gx < p.left - 110 || gx > p.right + 110 || gy < p.top - 110 || gy > p.bottom + 110 || typeof document === "undefined") return;
      const k = sizeFor(zoom) * zoom, reach = 108 * k, size = Math.ceil(reach * 2 * p.dpr);
      block ??= document.createElement("canvas");
      const cut = block.getContext("2d"); if (!cut) return;
      if (block.width < size || block.width > size * 1.6) block.width = block.height = Math.ceil(size * 1.15);
      else { cut.setTransform(1, 0, 0, 1, 0, 0); cut.clearRect(0, 0, block.width, block.height); }
      cut.setTransform(k * p.dpr, 0, 0, k * p.dpr, reach * p.dpr, reach * p.dpr);
      cut.lineJoin = "round";
      const w = Math.max(1.5, 1.5 / k), f = rival.figure;
      // Stroke every part, then cut every part's inside away: what is left is one outline round the whole animal.
      cut.strokeStyle = inks.key; cut.lineWidth = w * 5.4; artist.silhouette(cut, f, () => cut.stroke());
      cut.strokeStyle = inks.paper; cut.lineWidth = w * 3; cut.setLineDash([6, 3.4]); artist.silhouette(cut, f, () => cut.stroke()); cut.setLineDash([]);
      cut.globalCompositeOperation = "destination-out"; artist.silhouette(cut, f, () => cut.fill()); cut.globalCompositeOperation = "source-over";
      cut.lineWidth = w * 1.3; artist.inside(cut, f); cut.stroke();
      p.toScreen();
      const { ctx } = p, sx = (gx - p.camera.x) * zoom + p.width / 2, sy = (gy - p.camera.y) * zoom + p.height / 2;
      ctx.drawImage(block, 0, 0, size, size, sx - reach, sy - reach, size / p.dpr, size / p.dpr);
      p.toWorld();
    },

    drawPangolin(p, inks, pelt) {
      const { ctx, bodyX, bodyY } = p, { zoom } = p.camera, k = sizeFor(zoom), f = player.figure, wet = f.sink > 0.8;
      p.toWorld();
      line.paper = inks.paper; line.key = inks.key; line.width = Math.max(2, 2 / zoom) / k;
      ctx.save();
      const wave = (x: number) => bodyY + Math.sin(x * 0.11 + p.view.time * 2.4) * 1.6 + 1;
      if (wet) {
        // The water is already printed; what is under the surface is simply not printed over it.
        const reach = 120 * k;
        ctx.beginPath(); ctx.moveTo(bodyX - reach, bodyY - reach * 1.4);
        for (let i = 0; i <= 16; i++) { const x = bodyX - reach + (i / 16) * reach * 2; ctx.lineTo(x, wave(x)); }
        ctx.lineTo(bodyX + reach, bodyY - reach * 1.4); ctx.closePath(); ctx.clip();
      }
      ctx.translate(bodyX, bodyY); ctx.scale(k, k);
      artist.draw(ctx, f, pelt, line);
      ctx.restore();
      if (wet) {
        const drift = p.view.reducedMotion ? 0 : Math.sin(p.view.time * 2.4) * 5;
        ctx.beginPath();
        for (const [from, to, dy, w] of RIPPLES) gouge(ctx, bodyX + (from + drift) * k, wave(bodyX + from * k) + dy, bodyX + (to + drift) * k, wave(bodyX + to * k) + dy, w * k, 1.5);
        ctx.fillStyle = inks.waterCut; ctx.fill();
      }
    },
    drawEffects(p, inks) { p.toWorld(); snores(p, inks); effects.drawOver(p, inks, reach); },
  };
  return cast;
}

/** Wavelets along the pangolin's waterline: from, to, below the surface, thickness. */
const RIPPLES = [[-84, -30, 1, 4], [-38, 14, 2.5, 5], [6, 60, 1, 4.4], [-60, -12, 11, 3.4], [18, 78, 10, 3.2]] as const;

/** The pangolin in one of its inks, for the buttons on the Goals page. */
export function drawPeltSwatch(ctx: CanvasRenderingContext2D, width: number, height: number, pelt: Pelt, curl: number): void {
  const open = 1 - Math.min(1, Math.max(0, curl)), k = Math.min(width / (54 + 92 * open), height / 56);
  const { paper, key } = LANDS[0]!;
  ctx.save();
  ctx.translate(width / 2 + 9 * open * k, height / 2 + (22 - 3 * open) * k); ctx.scale(k, k);
  createPangolin().draw(ctx, { ...restingFigure(), curl: 1 - open }, pelt, { paper, key, width: Math.min(2.4, Math.max(1.5, 1.5 / k)) });
  ctx.restore();
}
