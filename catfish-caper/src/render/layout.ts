/**
 * Where every interactive thing sits on the 216×272 screen. Both the
 * painters and `hitTest` read these functions, so a tap and the pixels it
 * lands on can never disagree (SPEC §7, D11). Pure geometry: no drawing.
 */
import { NAME_GRID, SCREEN_H, SCREEN_W, type MenuView } from "./scene";
import { CELL, textWidth } from "./font";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export function contains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
}

/** The text box frame: 3 px of border, then padding (SPEC §8.5). */
export const BORDER = 3;
export const PAD = 5;

/* --------------------------------------------------------- dialog --- */

/** A full-width two-line text box: 24 characters a line (SPEC §8.5). */
export const DIALOG_W = 208;
export const DIALOG_H = 40;
export const DIALOG_CHARS = 24;

export function dialogRect(y: number): Rect {
  return { x: Math.floor((SCREEN_W - DIALOG_W) / 2), y, w: DIALOG_W, h: DIALOG_H };
}

/** Text baseline positions inside a dialog: line 1, then a blank row, line 2. */
export function dialogLines(box: Rect): { x: number; ys: readonly [number, number] } {
  const top = box.y + BORDER + PAD;
  return { x: box.x + BORDER + PAD, ys: [top, top + 2 * CELL] };
}

/** Bottom-of-screen dialogs (story, guide). */
export const DIALOG_BOTTOM_Y = SCREEN_H - DIALOG_H - 4;
/** Dialogs over the play field sit across the maze's middle. */
export const DIALOG_PLAY_Y = 16 + 120 - DIALOG_H / 2;

/* ----------------------------------------------------------- menus --- */

export const MENU_PITCH = 14;
/** Room for the fish cursor left of each label. */
const CURSOR_ROOM = 11;
/** Adjustable values show ◀ value ▶ with the value centred in a fixed field. */
const VALUE_FIELD = 6 * CELL;

export type MenuPlacement =
  /** Centred on (cx, cy), sized to its content. */
  | { readonly kind: "centred"; readonly cx: number; readonly cy: number }
  /** Full width (the options screen), top at y. */
  | { readonly kind: "wide"; readonly y: number };

export interface MenuRowLayout {
  readonly index: number;
  /** The whole row: a tap anywhere here selects the item. */
  readonly row: Rect;
  readonly labelX: number;
  readonly textY: number;
  readonly cursorX: number;
  readonly cursorY: number;
  /** Right edge for a plain value. */
  readonly valueRight: number;
  /** For adjustable rows: the ◀ and ▶ cells and the value field. */
  readonly adjust: { readonly left: Rect; readonly right: Rect; readonly field: Rect } | null;
}

export interface MenuLayout {
  readonly box: Rect;
  readonly title: { readonly x: number; readonly y: number } | null;
  readonly rows: readonly MenuRowLayout[];
}

export function layoutMenu(menu: MenuView, placement: MenuPlacement): MenuLayout {
  const hasTitle = !!menu.title;
  const contentW = Math.max(
    hasTitle ? textWidth(menu.title ?? "") : 0,
    ...menu.items.map((item) => {
      const label = CURSOR_ROOM + textWidth(item.label);
      if (item.adjustable) return label + CELL + CELL + VALUE_FIELD + CELL;
      if (item.value) return label + CELL + textWidth(item.value);
      return label;
    }),
  );
  const innerPad = BORDER + PAD + 1;
  const titleH = hasTitle ? CELL + 8 : 0;
  const h = innerPad * 2 + titleH + menu.items.length * MENU_PITCH - (MENU_PITCH - CELL) + 2;
  const w = placement.kind === "wide" ? DIALOG_W : Math.min(DIALOG_W, contentW + innerPad * 2 + 2);
  const x = placement.kind === "wide" ? Math.floor((SCREEN_W - w) / 2) : Math.round(placement.cx - w / 2);
  const y = placement.kind === "wide" ? placement.y : Math.round(placement.cy - h / 2);
  const box: Rect = { x, y, w, h };
  const left = x + innerPad;
  const right = x + w - innerPad;
  const firstText = y + innerPad + 1 + titleH;
  const rows = menu.items.map((item, index): MenuRowLayout => {
    const textY = firstText + index * MENU_PITCH;
    const row: Rect = { x: x + BORDER, y: textY - (MENU_PITCH - CELL) / 2, w: w - 2 * BORDER, h: MENU_PITCH };
    let adjust: MenuRowLayout["adjust"] = null;
    if (item.adjustable) {
      const rightArrow: Rect = { x: right - CELL, y: row.y, w: CELL + innerPad - BORDER, h: MENU_PITCH };
      const field: Rect = { x: right - CELL - VALUE_FIELD, y: row.y, w: VALUE_FIELD, h: MENU_PITCH };
      const leftArrow: Rect = { x: field.x - CELL, y: row.y, w: CELL, h: MENU_PITCH };
      adjust = { left: leftArrow, right: rightArrow, field };
    }
    return {
      index,
      row,
      labelX: left + CURSOR_ROOM,
      textY,
      cursorX: left + 1,
      cursorY: textY + 1,
      valueRight: right,
      adjust,
    };
  });
  return { box, title: hasTitle ? { x: left + 1, y: y + innerPad + 1 } : null, rows };
}

/* ------------------------------------------------------ name entry --- */

export const NAME_CELL_W = 22;
export const NAME_CELL_H = 18;

/** The letter grid box and its cells (SPEC §7.5). */
export function nameGridLayout(): { box: Rect; cells: { col: number; row: number; rect: Rect }[] } {
  const cols = Math.max(...NAME_GRID.map((r) => r.length));
  const rows = NAME_GRID.length;
  const gridW = cols * NAME_CELL_W;
  const gridH = rows * NAME_CELL_H;
  const box: Rect = { x: Math.floor((SCREEN_W - gridW - 16) / 2), y: 104, w: gridW + 16, h: gridH + 16 };
  const cells: { col: number; row: number; rect: Rect }[] = [];
  NAME_GRID.forEach((line, row) => {
    line.forEach((_, col) => {
      cells.push({
        col,
        row,
        rect: { x: box.x + 8 + col * NAME_CELL_W, y: box.y + 8 + row * NAME_CELL_H, w: NAME_CELL_W, h: NAME_CELL_H },
      });
    });
  });
  return { box, cells };
}

/* ----------------------------------------------------------- guide --- */

/** The Field Guide's page arrows either side of the page counter. */
export function guideArrows(): { left: Rect; right: Rect; counterY: number } {
  const counterY = 168;
  return {
    left: { x: 40, y: counterY - 4, w: 24, h: 16 },
    right: { x: SCREEN_W - 64, y: counterY - 4, w: 24, h: 16 },
    counterY,
  };
}

/** Placements the scenes use. */
export const TITLE_MENU: MenuPlacement = { kind: "centred", cx: SCREEN_W / 2, cy: 186 };
export const PAUSE_MENU: MenuPlacement = { kind: "centred", cx: SCREEN_W / 2, cy: 16 + 120 };
export const OPTIONS_MENU: MenuPlacement = { kind: "wide", y: 44 };
