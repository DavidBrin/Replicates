import { rngAt } from "../carve.ts";
import type { Painting } from "../types.ts";

const TILE = 320;

/** Ink salt: pinholes of paper, on a tile. Baked at the screen's own pixels so each one stays a crisp dot. */
export function createGrain() {
  let tile: HTMLCanvasElement | null = null; let pattern: CanvasPattern | null = null; let scale = 1; let owner: CanvasRenderingContext2D | null = null;
  const bake = (paper: string): void => {
    tile = document.createElement("canvas"); const size = Math.round(TILE * scale); tile.width = tile.height = size;
    const c = tile.getContext("2d"); if (!c) return;
    const rng = rngAt(3, 160); c.fillStyle = paper;
    // About a tenth of a percent of the sheet, and none of it at full strength.
    for (let i = 0; i < 110; i++) { c.globalAlpha = rng.range(0.12, 0.34); const s = rng.chance(0.15) ? 1.5 : rng.chance(0.5) ? 1 : 0.5; c.fillRect(Math.floor(rng.range(0, size)), Math.floor(rng.range(0, size)), Math.round(s * scale), Math.round(s * scale)); }
  };
  return {
    resize(_width: number, _height: number, dpr: number): void { if (dpr !== scale) { scale = dpr; tile = null; } },
    draw(p: Painting, paper: string): void {
      if (!tile) { bake(paper); pattern = null; }
      if (!pattern || owner !== p.ctx) { pattern = p.ctx.createPattern(tile!, "repeat"); owner = p.ctx; }
      if (!pattern) return;
      p.ctx.save(); p.ctx.scale(1 / scale, 1 / scale); p.ctx.fillStyle = pattern; p.ctx.fillRect(0, 0, p.width * scale, p.height * scale); p.ctx.restore();
    },
  };
}
