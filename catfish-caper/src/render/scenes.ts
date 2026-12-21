/**
 * Every screen but play (SPEC §7): title (with the attract mode), zone card,
 * story, Field Guide, options, name entry and high scores. Each is drawn
 * from its `Scene` alone; menus and grids take their geometry from
 * `layout.ts`, which `hitTest` reads too.
 */
import { GUIDE_PAGES, ZONE_NAMES } from "@/content/text";
import { SHARK_ORDER, type SharkKind, type ZoneId } from "@/engine";

import { drawSprite, drawSpriteCentred, sprite } from "./atlas";
import { CELL, drawText, drawTextCentred, drawTextRight, textWidth } from "./font";
import {
  DIALOG_BOTTOM_Y,
  NAME_CELL_H,
  OPTIONS_MENU,
  TITLE_MENU,
  dialogRect,
  guideArrows,
  layoutMenu,
  nameGridLayout,
} from "./layout";
import { HUD, INK, UI, WATER, ZONE_ORDER } from "./palette";
import { blit, rect } from "./pixels";
import { drawPlayField, drawPlayOverlay } from "./play";
import { NAME_GRID, NAME_MAX, SCREEN_H, SCREEN_W, type GuideSubject, type Scene } from "./scene";
import { drawSea, wallStrip } from "./sea";
import { drawBox, drawDialog, drawMenu } from "./widgets";

type SceneOf<K extends Scene["kind"]> = Extract<Scene, { kind: K }>;

/* ------------------------------------------------------------- title --- */

const SEABED_Y = 236;

/** Tidbit swims across the title with Gnash two tiles behind her (SPEC §7.1). */
function drawChase(ctx: CanvasRenderingContext2D, frame: number, y: number): void {
  const span = SCREEN_W + 80;
  const x = (Math.floor(frame * 0.6) % span) - 24;
  const f = Math.floor(frame / 8) % 2;
  const bob = Math.floor(frame / 16) % 2;
  drawSpriteCentred(ctx, { kind: "cat", dir: "right", frame: f }, x, y + bob);
  drawSpriteCentred(ctx, { kind: "shark", palette: "hunter", dir: "right", frame: f }, x - 22, y + 1 - bob);
}

function drawLogo(ctx: CanvasRenderingContext2D, y: number): void {
  const top = sprite({ kind: "logo", palette: "CATFISH" });
  const bottom = sprite({ kind: "logo", palette: "CAPER" });
  blit(ctx, top, Math.round((SCREEN_W - top.w) / 2), y);
  blit(ctx, bottom, Math.round((SCREEN_W - bottom.w) / 2), y + top.h + 2);
}

function drawTitle(ctx: CanvasRenderingContext2D, scene: SceneOf<"title">, reduce: boolean): void {
  const { frame } = scene;
  if (scene.attract) {
    drawPlayField(ctx, scene.attract);
    const r = { x: SCREEN_W / 2 - 30, y: 22, w: 60, h: 18 };
    drawBox(ctx, r);
    drawTextCentred(ctx, "DEMO", SCREEN_W / 2, r.y + 5, UI.text);
    if (reduce || Math.floor(frame / 30) % 2 === 0) {
      const p = { x: SCREEN_W / 2 - 52, y: 222, w: 104, h: 18 };
      drawBox(ctx, p);
      drawTextCentred(ctx, "PRESS START", SCREEN_W / 2, p.y + 5, UI.text);
    }
    return;
  }
  drawSea(ctx, frame, { zone: "shallows", surface: true, seabedY: SEABED_Y, bubbles: true, still: reduce });
  drawLogo(ctx, 24);
  // The mascot: Tidbit, big, bobbing under the logo.
  const bob = reduce ? 0 : Math.floor(frame / 24) % 2;
  drawSpriteCentred(ctx, { kind: "cat", dir: "down", frame: reduce ? 0 : Math.floor(frame / 48) % 2 }, SCREEN_W / 2, 98 + bob * 2, 3);
  drawChase(ctx, reduce ? 60 : frame, 138);
  if (scene.menu) {
    drawMenu(ctx, scene.menu, layoutMenu(scene.menu, TITLE_MENU), frame);
  } else if (reduce || Math.floor(frame / 30) % 2 === 0) {
    drawTextCentred(ctx, "PRESS START", SCREEN_W / 2, 176, HUD.text, { shadow: INK });
  }
  rect(ctx, 0, SCREEN_H - 14, SCREEN_W, 14, HUD.band);
  drawTextCentred(ctx, "AN ORIGINAL GAME · 2026", SCREEN_W / 2, SCREEN_H - 11, HUD.label);
}

/* --------------------------------------------------------- zone card --- */

function zoneNumber(zone: ZoneId): number {
  return ZONE_ORDER.indexOf(zone) + 1;
}

function drawZoneCard(ctx: CanvasRenderingContext2D, scene: SceneOf<"zoneCard">, reduce: boolean): void {
  const frame = reduce ? 0 : scene.frame;
  drawSea(ctx, frame, { zone: scene.zone, seabedY: null, bubbles: true, still: reduce });
  blit(ctx, wallStrip(scene.zone, 28, "bottom"), 0, 0);
  blit(ctx, wallStrip(scene.zone, 28, "top"), 0, SCREEN_H - 28);
  const box = { x: 8, y: 84, w: SCREEN_W - 16, h: 92 };
  drawBox(ctx, box);
  drawTextCentred(ctx, `ZONE ${zoneNumber(scene.zone)}`, SCREEN_W / 2, box.y + 10, UI.dimText);
  const name = ZONE_NAMES[scene.zone];
  const scale = textWidth(name) * 2 <= box.w - 16 ? 2 : 1;
  drawTextCentred(ctx, name, SCREEN_W / 2, box.y + 26, UI.text, { scale });
  drawTextCentred(ctx, scene.mazeName, SCREEN_W / 2, box.y + 52, UI.dimText);
  drawTextCentred(ctx, `LEVEL ${scene.level}`, SCREEN_W / 2, box.y + 70, UI.text);
  // Tidbit swims past underneath.
  const x = (Math.floor(scene.frame * 1.2) % (SCREEN_W + 32)) - 16;
  drawSpriteCentred(ctx, { kind: "cat", dir: "right", frame: Math.floor(frame / 8) % 2 }, reduce ? SCREEN_W / 2 : x, 204);
}

/* ------------------------------------------------------------- story --- */

/** Who appears on each story page: a cast that grows as the tale goes on. */
function drawStoryStage(ctx: CanvasRenderingContext2D, page: number, frame: number): void {
  const f = Math.floor(frame / 10) % 2;
  const bob = Math.floor(frame / 20) % 2;
  const stage = page % 6;
  if (stage === 0 || stage === 4) {
    drawSpriteCentred(ctx, { kind: "cat", dir: "down", frame: f }, SCREEN_W / 2, 150 + bob, 2);
  }
  if (stage === 1) {
    drawSpriteCentred(ctx, { kind: "cat", dir: "right", frame: f }, 70, 150 + bob, 2);
    for (let i = 0; i < 5; i++) drawSprite(ctx, { kind: "crumb", frame: (i + Math.floor(frame / 20)) % 4 === 0 ? 1 : 0 }, 110 + i * 14, 146, 2);
  }
  if (stage === 2 || stage === 3) {
    SHARK_ORDER.forEach((kind, i) => {
      const x = 40 + i * 46;
      drawSpriteCentred(ctx, { kind: "shark", palette: kind, dir: "down", frame: (f + i) % 2 }, x, 120 + ((bob + i) % 2), 2);
    });
    drawSpriteCentred(ctx, { kind: "cat", dir: "up", frame: f }, SCREEN_W / 2, 186, 2);
  }
  if (stage === 3) drawSpriteCentred(ctx, { kind: "emote", palette: "!" }, SCREEN_W / 2 + 4, 158);
  if (stage === 4) drawSpriteCentred(ctx, { kind: "catnip", frame: Math.floor(frame / 12) % 2 }, SCREEN_W / 2 + 40, 150, 2);
  if (stage === 5) drawSpriteCentred(ctx, { kind: "catCheer", frame: f }, SCREEN_W / 2, 150, 2);
}

function drawStory(ctx: CanvasRenderingContext2D, scene: SceneOf<"story">, reduce: boolean): void {
  const frame = reduce ? 0 : scene.frame;
  drawSea(ctx, frame, { zone: "shallows", surface: true, seabedY: 196, bubbles: true, still: reduce });
  drawStoryStage(ctx, scene.page, frame);
  drawDialog(ctx, scene.dialog, dialogRect(DIALOG_BOTTOM_Y), scene.frame);
}

/* ------------------------------------------------------------- guide --- */

/** Fallback titles; the content's `GUIDE_PAGES[page].title` wins when it matches. */
const GUIDE_TITLES: Readonly<Record<GuideSubject, string>> = {
  cat: "TIDBIT",
  food: "KRILL",
  catnip: "CATNIP",
  ink: "INK",
  bonus: "TREASURE",
  current: "CURRENTS",
  hunter: "GNASH",
  ambusher: "MALLET",
  pincer: "JAG",
  shy: "NUB",
};

/** The subject, animated, at 4× in a framed window. */
function drawGuideSubject(ctx: CanvasRenderingContext2D, subject: GuideSubject, cx: number, cy: number, frame: number): void {
  const f = Math.floor(frame / 12) % 2;
  switch (subject) {
    case "cat":
      drawSpriteCentred(ctx, { kind: "cat", dir: "right", frame: f }, cx, cy, 4);
      return;
    case "food":
      for (let i = -1; i <= 1; i++) drawSpriteCentred(ctx, { kind: "crumb", frame: i === 0 ? f : 0 }, cx + i * 18, cy, 3);
      return;
    case "catnip":
      drawSpriteCentred(ctx, { kind: "catnip", frame: f }, cx, cy, 4);
      return;
    case "ink":
      drawSpriteCentred(ctx, { kind: "shark", palette: "hunter", dir: "right", frame: f }, cx + 6, cy, 3);
      for (let y = -1; y <= 0; y++) for (let x = -2; x <= -1; x++) drawSprite(ctx, { kind: "ink", frame: f }, cx + x * 16, cy + y * 16, 2);
      drawSpriteCentred(ctx, { kind: "cat", dir: "left", frame: f }, cx - 22, cy + 20, 2);
      return;
    case "bonus":
      drawSpriteCentred(ctx, { kind: "treasure", palette: "starfish" }, cx, cy, 4);
      drawSpriteCentred(ctx, { kind: "bubble", frame: f }, cx, cy, 4);
      return;
    case "current": {
      const drift = Math.floor(frame / 8) % 8;
      for (let i = 0; i < 4; i++) drawSprite(ctx, { kind: "chevron", dir: "right" }, cx - 28 + i * 16 + drift * 2, cy - 5, 2);
      drawSpriteCentred(ctx, { kind: "cat", dir: "right", frame: f }, cx, cy, 2);
      return;
    }
    default:
      drawSpriteCentred(ctx, { kind: "shark", palette: subject as SharkKind, dir: "right", frame: f }, cx, cy, 4);
  }
}

function drawGuide(ctx: CanvasRenderingContext2D, scene: SceneOf<"guide">, reduce: boolean): void {
  const frame = reduce ? 0 : scene.frame;
  drawSea(ctx, frame, { zone: "kelp", seabedY: null, bubbles: true, still: reduce });
  const page = GUIDE_PAGES[scene.page];
  const title = page && page.subject === scene.subject ? page.title : GUIDE_TITLES[scene.subject];
  const banner = { x: 40, y: 12, w: SCREEN_W - 80, h: 20 };
  drawBox(ctx, banner);
  drawTextCentred(ctx, "FIELD GUIDE", SCREEN_W / 2, banner.y + 6, UI.dimText);
  const win = { x: SCREEN_W / 2 - 46, y: 44, w: 92, h: 92 };
  drawBox(ctx, win);
  rect(ctx, win.x + 3, win.y + 3, win.w - 6, win.h - 6, WATER.shallows.lane);
  drawGuideSubject(ctx, scene.subject, SCREEN_W / 2, win.y + win.h / 2, scene.frame);
  drawTextCentred(ctx, title, SCREEN_W / 2, 146, HUD.gold, { shadow: INK });
  const arrows = guideArrows();
  const counter = `${scene.page + 1}/${scene.pages}`;
  drawTextCentred(ctx, counter, SCREEN_W / 2, arrows.counterY, HUD.text);
  const bob = reduce ? 0 : Math.floor(scene.frame / 30) % 2;
  if (scene.page > 0) drawText(ctx, "◀", arrows.left.x + 8 - bob, arrows.counterY, HUD.label);
  if (scene.page < scene.pages - 1) drawText(ctx, "▶", arrows.right.x + 8 + bob, arrows.counterY, HUD.label);
  drawDialog(ctx, scene.dialog, dialogRect(DIALOG_BOTTOM_Y), scene.frame);
}

/* ----------------------------------------------------------- options --- */

function drawOptions(ctx: CanvasRenderingContext2D, scene: SceneOf<"options">, reduce: boolean): void {
  drawSea(ctx, reduce ? 0 : scene.frame, { zone: "shallows", seabedY: 248, bubbles: true, still: reduce });
  drawTextCentred(ctx, "OPTIONS", SCREEN_W / 2, 18, HUD.gold, { scale: 2, shadow: INK });
  drawMenu(ctx, scene.menu, layoutMenu(scene.menu, OPTIONS_MENU), scene.frame);
}

/* -------------------------------------------------------- name entry --- */

function drawNameEntry(ctx: CanvasRenderingContext2D, scene: SceneOf<"nameEntry">, reduce: boolean): void {
  const { frame } = scene;
  drawSea(ctx, reduce ? 0 : frame, { zone: "shallows", seabedY: 252, bubbles: true, still: reduce, kelp: false });
  drawTextCentred(ctx, "NEW HIGH SCORE!", SCREEN_W / 2, 12, HUD.gold, { shadow: INK });
  drawTextCentred(ctx, String(scene.score), SCREEN_W / 2, 30, HUD.text, { scale: 2, shadow: INK });
  // The name so far: six slots, the next one blinking.
  const slotsX = SCREEN_W / 2 - (NAME_MAX * 12) / 2;
  const name = Array.from(scene.name).slice(0, NAME_MAX);
  const nameBox = { x: slotsX - 10, y: 58, w: NAME_MAX * 12 + 20, h: 30 };
  drawBox(ctx, nameBox);
  for (let i = 0; i < NAME_MAX; i++) {
    const x = slotsX + i * 12 + 2;
    const ch = name[i];
    if (ch) drawText(ctx, ch, x - 1, nameBox.y + 9, UI.text);
    const blink = i === name.length && (reduce || Math.floor(frame / 20) % 2 === 0);
    rect(ctx, x, nameBox.y + 19, 8, 1, i === name.length ? (blink ? UI.text : UI.border3) : UI.border2);
  }
  const grid = nameGridLayout();
  drawBox(ctx, grid.box);
  for (const cell of grid.cells) {
    const label = NAME_GRID[cell.row]?.[cell.col] ?? "";
    const selected = cell.col === scene.cursor.col && cell.row === scene.cursor.row;
    if (selected) {
      rect(ctx, cell.rect.x + 1, cell.rect.y + 1, cell.rect.w - 2, cell.rect.h - 2, UI.border3);
      rect(ctx, cell.rect.x + 1, cell.rect.y + cell.rect.h - 2, cell.rect.w - 2, 1, UI.border2);
    }
    const text = label === " " ? "·" : label;
    const command = Array.from(text).length > 1;
    // Command words (DEL, END) pack at a 6-px pitch so neighbours never touch.
    const pitch = command ? 6 : CELL;
    const width = Array.from(text).length * pitch - (pitch - 6);
    // Single letters sit a pixel right of centre to leave the fish cursor room.
    const tx = cell.rect.x + Math.floor((cell.rect.w - width) / 2) + (command ? -1 : 1);
    drawText(ctx, text, tx, cell.rect.y + Math.floor((NAME_CELL_H - CELL) / 2) + 1, command ? UI.dimText : UI.text, { pitch });
  }
  const sel = grid.cells.find((c) => c.col === scene.cursor.col && c.row === scene.cursor.row);
  const selLabel = NAME_GRID[scene.cursor.row]?.[scene.cursor.col] ?? "";
  if (sel && selLabel.length === 1) {
    const bob = reduce ? 0 : Math.floor(frame / 30) % 2;
    drawSprite(ctx, { kind: "cursor" }, sel.rect.x + bob, sel.rect.y + Math.floor(NAME_CELL_H / 2) - 2);
  }
  drawTextCentred(ctx, "A TYPE · B DEL · START OK", SCREEN_W / 2, grid.box.y + grid.box.h + 8, HUD.label);
}

/* ------------------------------------------------------- high scores --- */

function drawHighScores(ctx: CanvasRenderingContext2D, scene: SceneOf<"highScores">, reduce: boolean): void {
  const { frame } = scene;
  drawSea(ctx, reduce ? 0 : frame, { zone: "trench", seabedY: 252, bubbles: true, still: reduce });
  drawTextCentred(ctx, "HIGH SCORES", SCREEN_W / 2, 14, HUD.gold, { scale: 2, shadow: INK });
  const box = { x: 4, y: 40, w: SCREEN_W - 8, h: 184 };
  drawBox(ctx, box);
  for (let i = 0; i < 10; i++) {
    const row = scene.rows[i];
    const y = box.y + 12 + i * 16;
    const lit = scene.highlight === i;
    const on = lit && (reduce || Math.floor(frame / 15) % 2 === 0);
    if (on) rect(ctx, box.x + 4, y - 3, box.w - 8, 13, UI.border3);
    const colour = lit ? UI.border1 : i < 3 ? UI.text : UI.dimText;
    drawTextRight(ctx, `${i + 1}.`, box.x + 32, y, colour);
    if (i < 3) drawSprite(ctx, { kind: "treasure", palette: (["crown", "goldfish", "shell"] as const)[i] }, box.x + 30, y - 4);
    if (!row) {
      drawText(ctx, "------", box.x + 48, y, UI.border3);
      continue;
    }
    drawText(ctx, row.name.slice(0, NAME_MAX), box.x + 48, y, colour);
    drawTextRight(ctx, String(row.score), box.x + 168, y, colour);
    drawTextRight(ctx, `L${row.level}`, box.x + box.w - 8, y, colour);
  }
  drawTextCentred(ctx, "A OR B TO RETURN", SCREEN_W / 2, 232, HUD.label, { shadow: INK });
}

/* -------------------------------------------------------------- entry --- */

export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene, reduce: boolean): void {
  switch (scene.kind) {
    case "title":
      return drawTitle(ctx, scene, reduce);
    case "play":
      drawPlayField(ctx, scene.view);
      drawPlayOverlay(ctx, scene.view, scene.overlay);
      return;
    case "zoneCard":
      return drawZoneCard(ctx, scene, reduce);
    case "story":
      return drawStory(ctx, scene, reduce);
    case "guide":
      return drawGuide(ctx, scene, reduce);
    case "options":
      return drawOptions(ctx, scene, reduce);
    case "nameEntry":
      return drawNameEntry(ctx, scene, reduce);
    case "highScores":
      return drawHighScores(ctx, scene, reduce);
  }
}
