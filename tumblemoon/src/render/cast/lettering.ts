import type { Inks } from "../inks.ts";

const FAMILY = '"Londrina Solid", "Arial Black", system-ui, sans-serif';

/** A canvas never asks for a web font by itself, so ask once; until it lands the fallback shows. */
export function requestLettering(): void {
  if (typeof document !== "undefined" && document.fonts) void document.fonts.load(`900 40px ${FAMILY}`).catch(() => undefined);
}

/** Cut lettering with the double outline, centred on (x, y), in screen pixels. `loud` fills it with the accent. */
export function letter(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, inks: Inks, loud: boolean, scaleX = 1, scaleY = 1, lean = 0): void {
  if (scaleX <= 0.02 || scaleY <= 0.02) return;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(lean); ctx.scale(scaleX, scaleY);
  ctx.font = `900 ${px}px ${FAMILY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  const line = Math.max(2, px * 0.07), inner = loud ? line * 0.8 : 0;
  ctx.strokeStyle = inks.key; ctx.lineWidth = (line * 2 + inner) * 2; ctx.strokeText(text, 0, 0);
  ctx.strokeStyle = inks.paper; ctx.lineWidth = (line + inner) * 2; ctx.strokeText(text, 0, 0);
  if (loud) { ctx.strokeStyle = inks.key; ctx.lineWidth = inner * 2; ctx.strokeText(text, 0, 0); }
  ctx.fillStyle = loud ? inks.accent : inks.key; ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** Rough width, good enough for keeping a word on the screen without measuring it every frame. */
export const roughWidth = (text: string, px: number): number => text.length * px * 0.46 + px * 0.4;
