/**
 * Cosmetic effects (SPEC §8.6): score popups, the bubble burst when a shark
 * is eaten, the catnip splash, the ink puff and the emote bubbles. Each is a
 * pure function of its age; the shell spawns and ages them.
 */
import type { SharkKind } from "@/engine";

import { drawSprite } from "./atlas";
import { drawMiniCentred } from "./font";
import { BUBBLE, CATNIP, INK, POPUP } from "./palette";
import { hash2, rect } from "./pixels";
import { MAZE_TOP, TILE_PX, type Effect } from "./scene";

/** Screen position of a point in units. */
export function unitsToScreen(u: { x: number; y: number }): { x: number; y: number } {
  return { x: Math.round(u.x / 60), y: Math.round(u.y / 60) + MAZE_TOP };
}

export function tileCentreScreen(t: { x: number; y: number }): { x: number; y: number } {
  return { x: t.x * TILE_PX + 4, y: MAZE_TOP + t.y * TILE_PX + 4 };
}

export type ActorLocator = (actor: SharkKind | "cat") => { x: number; y: number } | null;

const POINTS_TICKS = 45;

export function drawEffect(ctx: CanvasRenderingContext2D, e: Effect, locate: ActorLocator, frame: number): void {
  switch (e.kind) {
    case "points": {
      if (e.age >= POINTS_TICKS) return;
      const at = tileCentreScreen(e.at);
      const big = e.points >= 800;
      drawMiniCentred(ctx, String(e.points), at.x, at.y - 6 - Math.floor(e.age / 2), big ? POPUP.gold : POPUP.text, POPUP.shadow);
      return;
    }
    case "bubbles": {
      if (e.age >= 40) return;
      const at = unitsToScreen(e.at);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + hash2(e.seed, i, 1) * 0.8;
        const speed = 0.35 + hash2(e.seed, i, 2) * 0.35;
        const x = at.x + Math.cos(a) * e.age * speed;
        const y = at.y + Math.sin(a) * e.age * speed - e.age * 0.25;
        const size = e.age < 12 ? 2 : e.age < 28 ? 1 : 0;
        drawSprite(ctx, { kind: "decorBubble", frame: size }, Math.round(x) - 2, Math.round(y) - 2);
      }
      return;
    }
    case "splash": {
      if (e.age >= 24) return;
      const at = unitsToScreen(e.at);
      const r = 3 + e.age * 0.6;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + (e.age % 2) * 0.2;
        const x = Math.round(at.x + Math.cos(a) * r);
        const y = Math.round(at.y + Math.sin(a) * r);
        rect(ctx, x, y, e.age < 12 ? 2 : 1, e.age < 12 ? 2 : 1, i % 2 === 0 ? CATNIP.light : BUBBLE.base);
      }
      return;
    }
    case "inkPuff": {
      if (e.age >= 24) return;
      const at = tileCentreScreen(e.at);
      const r = 3 + e.age * 0.6;
      const r2 = r * r;
      const inner = Math.max(0, r - 3) ** 2;
      for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
        for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
          const d = dx * dx + dy * dy;
          if (d > r2 || d < inner) continue;
          if ((dx + dy + frame) % 2 !== 0) continue;
          rect(ctx, at.x + dx, at.y + dy, 1, 1, INK);
        }
      }
      return;
    }
    case "emote": {
      if (e.age >= 60) return;
      const at = locate(e.actor);
      if (!at) return;
      drawSprite(ctx, { kind: "emote", palette: e.glyph }, at.x - 3, at.y - 8 - 12);
      return;
    }
  }
}
