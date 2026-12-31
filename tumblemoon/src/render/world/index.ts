import type { Terrain } from "../../engine/terrain.ts";
import { WATER_Y } from "../../engine/terrain.ts";
import { TUNING } from "../../engine/tuning.ts";
import { boilFrame } from "../carve.ts";
import { inksFor, LANDS, type Inks } from "../inks.ts";
import type { Painting, WorldPainter } from "../types.ts";
import { createBackdrop, moonPlace } from "./backdrop.ts";
import { bakeCloud, CLOUD_SLOT, type Cloud } from "./clouds.ts";
import { createGrain } from "./grain.ts";
import { bakeChunk, bakeWater, BOIL_FRAMES, chunksIn, TIERS, type Chunk, type Water } from "./ground.ts";
import { hash, LENS, ribbon } from "./knife.ts";
import { LAYERS, type Plates } from "./plants.ts";

/** Chunks per land, at most, for keys. */
const STRIDE = 1000;
/** How far ahead art is made ready, one chunk a frame, and how far behind it is kept. */
const AHEAD = 1500, BEHIND = 700;
const RIM = 2.1;

export interface World extends WorldPainter { readonly cached: number }

export function createWorld(): World {
  const backdrop = createBackdrop(), grain = createGrain();
  const chunks = new Map<number, Chunk>(), waters = new Map<number, Water>(), clouds = new Map<number, Cloud>();
  let baked: Terrain | null = null;

  const chunkFor = (t: Terrain, land: number, index: number): Chunk => {
    const key = land * STRIDE + index; let c = chunks.get(key);
    if (!c) { c = bakeChunk(t, t.land(land), index, key); chunks.set(key, c); }
    return c;
  };
  const waterFor = (t: Terrain, land: number): Water => {
    let w = waters.get(land); if (!w) { w = bakeWater(t, t.land(land)); waters.set(land, w); }
    return w;
  };
  /** Calls back for every chunk that touches a stretch of ground, left to right. */
  const across = (t: Terrain, from: number, to: number, each: (land: number, index: number) => boolean | void): void => {
    for (let land = t.landAt(from); land.x0 < to; land = t.land(land.index + 1)) {
      const n = chunksIn(land), size = (land.waterX0 - land.x0) / n;
      const last = Math.min(n - 1, Math.floor((to - land.x0) / size));
      for (let i = Math.max(0, Math.floor((from - land.x0) / size)); i <= last; i++) if (each(land.index, i)) return;
    }
  };
  const evict = (from: number, to: number): void => {
    for (const [key, c] of chunks) if (c.x1 < from || c.x0 > to) chunks.delete(key);
    for (const [key, w] of waters) if (w.x1 < from || w.x0 > to) waters.delete(key);
    for (const key of clouds.keys()) if ((key + 1) * CLOUD_SLOT < from || key * CLOUD_SLOT > to) clouds.delete(key);
  };

  function drawClouds(p: Painting, ink: (land: number) => Inks): void {
    if (p.top > TUNING.cloudLine + 60) return;
    const { ctx } = p; const { terrain } = p.view.run;
    for (let slot = Math.floor(p.left / CLOUD_SLOT); slot * CLOUD_SLOT < p.right; slot++) {
      let c = clouds.get(slot); if (!c) { c = bakeCloud(slot); clouds.set(slot, c); }
      const k = ink(terrain.landAt((slot + 0.5) * CLOUD_SLOT).index);
      ctx.fillStyle = k.skyCut; ctx.fill(c.body); ctx.fillStyle = k.paper; ctx.fill(c.cuts);
    }
  }

  function drawPlates(p: Painting, plates: Plates, k: Inks): void {
    const { ctx } = p; const inks = { pale: k.plantCut, dark: k.plant, ground: k.hill, cut: k.plantCut, flower: k.accent, line: k.plant };
    for (const layer of LAYERS) {
      if (layer === "dark") {
        // The same shape, shifted toward the moon: a lit edge that lifts dark plants off a dark sky.
        ctx.translate(RIM, -RIM * 0.6); ctx.fillStyle = k.plantCut; ctx.fill(plates.dark); ctx.translate(-RIM, RIM * 0.6);
      }
      ctx.fillStyle = inks[layer]; ctx.fill(plates[layer]);
    }
  }

  function drawWater(p: Painting, w: Water, k: Inks, next: Inks): void {
    const { ctx } = p;
    ctx.fillStyle = k.water; ctx.fill(w.body);
    drawRipples(p, w, k);
    for (const [bed, ink] of [[w.nearBed, k], [w.farBed, next]] as const) { ctx.fillStyle = ink.hill; ctx.fill(bed.bank); ctx.fillStyle = ink.hillDeep; ctx.fill(bed.deep); }
    ctx.fillStyle = k.waterCut; ctx.fill(w.line);
  }

  function drawRipples(p: Painting, w: Water, k: Inks): void {
    const { ctx, camera } = p; ctx.fillStyle = k.waterCut;
    TIERS.forEach((min, i) => { if (min * camera.zoom >= 1.5) ctx.fill(w.ripples[i]!); });
    // The moon's path on the water hangs under the moon, wherever the camera goes.
    const moon = moonPlace(p.width, p.height); const mx = (moon.x - p.width / 2) / camera.zoom + camera.x;
    ctx.fillStyle = k.paper; ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const y = WATER_Y + 9 + i * (10 + i * 2.1), half = (moon.r / camera.zoom) * (0.62 - i * 0.045) * (0.65 + hash(i, 151) * 0.6), cx = mx + (hash(i, 152) - 0.5) * 34;
      const a = Math.max(w.x0 + 10 + i * 9, cx - half), b = Math.min(w.x1 - 10 - i * 9, cx + half);
      if (b - a > 40) ribbon(ctx, [[a, y], [a + (b - a) * 0.3, y - 1], [a + (b - a) * 0.6, y + 1], [b, y]], 7 - i * 0.35, LENS);
    }
    ctx.fill();
  }

  return {
    get cached() { return chunks.size; },
    resize(width, height, dpr) { grain.resize(width, height, dpr); },
    drawBackdrop(p, inks, dawn) { backdrop.draw(p, inks, dawn); },
    drawGround(p, override) {
      const { ctx, view, camera } = p; const { terrain } = view.run;
      if (terrain !== baked) { chunks.clear(); waters.clear(); baked = terrain; }
      const known = new Map<number, Inks>();
      const ink = (land: number): Inks => { let k = known.get(land); if (!k) { k = inksFor(land); if (override) k = override(k); known.set(land, k); } return k; };

      const seen: Chunk[] = [], wet: Water[] = [];
      across(terrain, p.left - 170, p.right + 120, (land, i) => { seen.push(chunkFor(terrain, land, i)); });
      for (let land = terrain.landAt(p.left); land.x0 < p.right; land = terrain.land(land.index + 1)) if (land.waterX1 > p.left && land.waterX0 < p.right) wet.push(waterFor(terrain, land.index));

      drawClouds(p, ink);
      const boil = boilFrame(view.time, view.reducedMotion) % BOIL_FRAMES;
      for (const c of seen) {
        const k = ink(c.land);
        ctx.fillStyle = k.hill; ctx.fill(c.grass[boil]!);
        drawPlates(p, c.rocks, k); drawPlates(p, c.plants[boil]!, k);
      }
      for (const w of wet) drawWater(p, w, ink(w.land), ink(w.land + 1));
      for (const c of seen) { ctx.fillStyle = ink(c.land).hill; ctx.fill(c.body); }
      for (const c of seen) { ctx.fillStyle = ink(c.land).hillDeep; ctx.fill(c.deep); }
      const shown = TIERS.map((min) => min * camera.zoom >= 1.5);
      ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = Math.max(3.4, 2 / camera.zoom);
      for (const c of seen) {
        const k = ink(c.land);
        ctx.fillStyle = k.hillCut; ctx.fill(c.contour);
        c.gouges.forEach((g, i) => { if (shown[i]) ctx.fill(g); });
        if (camera.zoom > 0.75) ctx.fill(c.salt);
        ctx.fillStyle = k.hill; c.deepGouges.forEach((g, i) => { if (shown[i]) ctx.fill(g); });
        ctx.strokeStyle = k.key; ctx.stroke(c.edge);
      }
      ctx.restore();

      // Get ready for what is coming, one piece at a time so that no frame pays for two.
      let made = false;
      across(terrain, p.right + 120, p.right + AHEAD, (land, i) => { if (chunks.has(land * STRIDE + i)) return false; chunkFor(terrain, land, i); return (made = true); });
      if (!made) { const next = terrain.landAt(p.right + AHEAD); if (next.waterX0 < p.right + AHEAD) waterFor(terrain, next.index); }
      evict(p.left - BEHIND, p.right + AHEAD + 900);
    },
    drawGrain(p) { grain.draw(p, LANDS[0]!.paper); },
  };
}
