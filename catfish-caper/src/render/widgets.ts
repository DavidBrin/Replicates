/**
 * The text box, the menu and the portrait frame (SPEC §8.5, lane 02 §2 rows
 * 5–6): paper fill, a three-step border with clipped corners, the bobbing
 * "more" bubble, and the fish cursor. Geometry comes from `layout.ts`.
 */
import { drawSprite, drawSpriteCentred } from "./atlas";
import { CELL, drawText, drawTextRight, textWidth } from "./font";
import { BORDER, dialogLines, type MenuLayout, type Rect } from "./layout";
import { UI } from "./palette";
import { rect } from "./pixels";
import type { DialogBox, MenuView, Portrait } from "./scene";

/** Paper box with the ink → blue → pale three-step border, corners clipped 1 px. */
export function drawBox(ctx: CanvasRenderingContext2D, r: Rect): void {
  const { x, y, w, h } = r;
  // Ink ring with clipped corners.
  rect(ctx, x + 1, y, w - 2, h, UI.border1);
  rect(ctx, x, y + 1, w, h - 2, UI.border1);
  // Blue ring.
  rect(ctx, x + 1, y + 1, w - 2, h - 2, UI.border2);
  // Pale ring.
  rect(ctx, x + 2, y + 2, w - 4, h - 4, UI.border3);
  // Paper.
  rect(ctx, x + BORDER, y + BORDER, w - 2 * BORDER, h - 2 * BORDER, UI.paper);
  // Two tiny bubbles in the top-right border.
  rect(ctx, x + w - 7, y + 1, 1, 1, UI.paper);
  rect(ctx, x + w - 5, y + 1, 1, 1, UI.border3);
}

/** A text box with the typewriter applied: `shown` characters across both lines. */
export function drawDialog(ctx: CanvasRenderingContext2D, dialog: DialogBox, box: Rect, frame: number): void {
  drawBox(ctx, box);
  const { x, ys } = dialogLines(box);
  let budget = Math.max(0, Math.floor(dialog.shown));
  dialog.lines.slice(0, 2).forEach((line, i) => {
    const visible = Array.from(line).slice(0, budget).join("");
    budget -= Math.min(budget, Array.from(line).length);
    drawText(ctx, visible, x, ys[i] as number, UI.text);
  });
  const total = dialog.lines.slice(0, 2).reduce((n, l) => n + Array.from(l).length, 0);
  if (dialog.more && dialog.shown >= total) {
    const bob = Math.floor(frame / 15) % 2;
    drawSprite(ctx, { kind: "more", frame: bob }, box.x + box.w - 11, box.y + box.h - 10 + bob);
  }
  if (dialog.portrait) drawPortrait(ctx, dialog.portrait, box, frame);
}

/** A framed portrait sitting on the text box's top-left corner. */
export function drawPortrait(ctx: CanvasRenderingContext2D, portrait: Portrait, box: Rect, frame: number): void {
  const frameRect: Rect = { x: box.x, y: box.y - 24, w: 26, h: 26 };
  drawBox(ctx, frameRect);
  const cx = frameRect.x + 13;
  const cy = frameRect.y + 13;
  const f = Math.floor(frame / 20) % 2;
  if (portrait === "cat") drawSpriteCentred(ctx, { kind: "cat", dir: "down", frame: f }, cx, cy);
  else if (portrait === "catnip") drawSpriteCentred(ctx, { kind: "catnip", frame: f }, cx, cy);
  else drawSpriteCentred(ctx, { kind: "shark", palette: portrait, dir: "right", frame: f }, cx, cy);
}

/** A menu in a text box: title, one item per row, ◀ value ▶, the bobbing fish cursor. */
export function drawMenu(ctx: CanvasRenderingContext2D, menu: MenuView, layout: MenuLayout, frame: number): void {
  drawBox(ctx, layout.box);
  if (layout.title && menu.title) drawText(ctx, menu.title, layout.title.x, layout.title.y, UI.dimText);
  layout.rows.forEach((row) => {
    const item = menu.items[row.index];
    if (!item) return;
    const colour = item.disabled ? UI.border3 : UI.text;
    drawText(ctx, item.label, row.labelX, row.textY, colour);
    if (row.adjust) {
      drawText(ctx, "◀", row.adjust.left.x, row.textY, UI.dimText);
      drawText(ctx, "▶", row.adjust.right.x, row.textY, UI.dimText);
      const v = item.value ?? "";
      drawText(ctx, v, row.adjust.field.x + Math.floor((row.adjust.field.w - textWidth(v)) / 2), row.textY, colour);
    } else if (item.value) {
      drawTextRight(ctx, item.value, row.valueRight, row.textY, colour);
    }
  });
  const selected = layout.rows[menu.index];
  if (selected) {
    const bob = Math.floor(frame / 30) % 2;
    drawSprite(ctx, { kind: "cursor" }, selected.cursorX + bob, selected.cursorY);
  }
}

/** Width a text box needs for `chars` characters of text. */
export function boxWidthFor(chars: number): number {
  return chars * CELL + 2 * (BORDER + 5);
}
