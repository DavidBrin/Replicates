/**
 * The play field (SPEC §7.4, §8): the cached maze layer, food, currents, the
 * bubble treasure, the cat and the sharks drawn between the last two ticks,
 * the ink cloud, effects, the HUD, and the play overlays.
 */
import { UNITS_PER_TILE, type CatState, type GameState, type Maze, type Point, type SharkState } from "@/engine";

import { drawSprite, drawSpriteCentred, type SpriteKey } from "./atlas";
import { drawEffect, type ActorLocator } from "./effects";
import { drawTextCentred } from "./font";
import { HUD_BOTTOM_Y, dazeTiming, drawBottomHud, drawTopHud } from "./hud";
import { DIALOG_PLAY_Y, PAUSE_MENU, dialogRect, layoutMenu } from "./layout";
import { causticPhase, mazeLayer } from "./mazeLayer";
import { ABYSS, INK, UI, WHITE } from "./palette";
import { blit, onCacheReset, rect } from "./pixels";
import { MAZE_TOP, SCREEN_W, TILE_PX, type DialogBox, type PlayOverlay, type PlayView } from "./scene";
import { drawBox, drawDialog, drawMenu } from "./widgets";

/* ----------------------------------------------------------- helpers --- */

const MAZE_W_UNITS = 27 * UNITS_PER_TILE;

/** Interpolate a position between ticks, refusing to lerp across a tunnel wrap. */
export function lerpPoint(prev: Point | undefined, next: Point, alpha: number): Point {
  if (!prev) return next;
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  if (Math.abs(dx) > UNITS_PER_TILE || Math.abs(dy) > UNITS_PER_TILE) return next;
  const a = Math.max(0, Math.min(1, alpha));
  return { x: prev.x + dx * a, y: prev.y + dy * a };
}

/** Units → screen pixels (actor centre). */
function toScreen(p: Point): { x: number; y: number } {
  return { x: Math.round(p.x / 60), y: Math.round(p.y / 60) + MAZE_TOP };
}

/** Draw a 16×16 actor sprite centred on p, and its twin across a tunnel wrap. */
function drawActor(ctx: CanvasRenderingContext2D, key: SpriteKey, p: Point, bob = 0): void {
  const s = toScreen(p);
  drawSpriteCentred(ctx, key, s.x, s.y + bob);
  if (p.x < UNITS_PER_TILE) drawSpriteCentred(ctx, key, s.x + SCREEN_W, s.y + bob);
  if (p.x > MAZE_W_UNITS - UNITS_PER_TILE) drawSpriteCentred(ctx, key, s.x - SCREEN_W, s.y + bob);
}

/** Per tile: 1 crumb, 2 catnip (from the maze's start layers), cached per maze. */
const foodKinds = new Map<string, Uint8Array>();
onCacheReset(() => foodKinds.clear());

function foodKindOf(maze: Maze): Uint8Array {
  let kinds = foodKinds.get(maze.id);
  if (!kinds || kinds.length !== maze.width * maze.height) {
    kinds = new Uint8Array(maze.width * maze.height);
    for (const i of maze.crumbTiles) kinds[i] = 1;
    for (const i of maze.catnipTiles) kinds[i] = 2;
    if (foodKinds.size > 16) foodKinds.clear();
    foodKinds.set(maze.id, kinds);
  }
  return kinds;
}

/* -------------------------------------------------------------- cat --- */

function catKey(state: GameState, cat: CatState, frame: number): SpriteKey | null {
  switch (state.phase) {
    case "over":
      return null;
    case "caught":
      return { kind: "catFaint", frame: 0 };
    case "fainting": {
      const t = state.phaseTicks;
      if (t < 12) return { kind: "catFaint", frame: 0 };
      if (t < 36) return { kind: "cat", dir: (["right", "down", "left", "up"] as const)[Math.floor(t / 4) % 4], frame: 0 };
      if (t < 52) return { kind: "catFaint", frame: 1 };
      if (t < 64) return { kind: "catFaint", frame: 2 };
      if (t < 76) return { kind: "catFaint", frame: 3 };
      if (t < 84) return { kind: "catFaint", frame: 4 };
      return { kind: "catFaint", frame: 5 };
    }
    case "cleared":
      return { kind: "catCheer", frame: Math.floor(frame / 10) % 2 };
    default: {
      // The swim cycle follows distance travelled, so a stopped cat stops flapping.
      const travelled = Math.floor((cat.pos.x + cat.pos.y) / 120);
      return { kind: "cat", dir: cat.dir, frame: cat.moving || state.phase === "ready" ? travelled % 2 : 0 };
    }
  }
}

/* ------------------------------------------------------------ sharks --- */

/**
 * How a shark is posed (D21): always in side profile. Swimming left or right
 * it faces its way. Swimming up or down it keeps a side view facing the cat's
 * side of the maze (a dazed shark looks away, fleeing) and tilts its nose
 * along its way; waiting in the den it just faces the cat, level. Derived from
 * this tick's state alone, so the same state always draws the same pose.
 */
export function sharkPose(shark: SharkState, cat: CatState): { dir: "left" | "right"; tilt?: "up" | "down" } {
  if (shark.dir === "left" || shark.dir === "right") return { dir: shark.dir };
  const catLeft = cat.pos.x < shark.pos.x;
  const faceLeft = shark.dazed ? !catLeft : catLeft;
  const dir = faceLeft ? "left" : "right";
  if (shark.status === "den") return { dir };
  return { dir, tilt: shark.dir };
}

function sharkKey(view: PlayView, shark: SharkState): SpriteKey {
  const { state, frame, reduceEffects } = view;
  if (shark.status === "returning") {
    return { kind: "returning", palette: shark.kind, dir: shark.dir === "left" ? "left" : "right", frame: Math.floor(frame / 8) % 2 };
  }
  const pose = sharkPose(shark, state.cat);
  if (shark.dazed) {
    const { warn } = dazeTiming(state.level);
    const warning = state.daze.ticksLeft > 0 && state.daze.ticksLeft <= warn;
    const swap = reduceEffects ? 30 : 12;
    const kind = warning && Math.floor(frame / swap) % 2 === 1 ? "dazedWarn" : "dazed";
    return { kind, palette: shark.kind, ...pose, frame: Math.floor(frame / 10) % 2 };
  }
  const f = shark.flick > 0 ? 2 : Math.floor((frame + shark.kind.length * 3) / 10) % 2;
  return { kind: "shark", palette: shark.kind, ...pose, frame: f };
}

function sharksVisible(state: GameState): boolean {
  return state.phase !== "fainting" && state.phase !== "cleared" && state.phase !== "over";
}

/* -------------------------------------------------------------- play --- */

export function drawPlayField(ctx: CanvasRenderingContext2D, view: PlayView): void {
  const { state, prev, maze, frame, alpha, reduceEffects } = view;
  const zone = maze.zone;

  // The level-clear flash: walls alternate with white 4 times over 2 s; one step if reduced.
  let flash = 0;
  if (state.phase === "cleared") {
    const t = state.phaseTicks;
    if (reduceEffects) flash = 1;
    else if (t < 120) flash = Math.floor(t / 15) % 2 === 0 ? 3 : 0;
  }
  rect(ctx, 0, MAZE_TOP, SCREEN_W, 240, ABYSS);
  blit(ctx, mazeLayer(maze, zone, { phase: reduceEffects ? 0 : causticPhase(frame), flash }), 0, MAZE_TOP);

  // Currents: one 2-px chevron per tile, drifting 1 px every 8 frames.
  const drift = reduceEffects ? 0 : Math.floor(frame / 8) % TILE_PX;
  maze.currents.forEach((dir, i) => {
    if (!dir) return;
    const tx = (i % maze.width) * TILE_PX;
    const ty = Math.floor(i / maze.width) * TILE_PX + MAZE_TOP;
    const k: SpriteKey = { kind: "chevron", dir };
    if (dir === "right") drawSprite(ctx, k, tx + drift - 1, ty + 1);
    else if (dir === "left") drawSprite(ctx, k, tx + 6 - drift, ty + 1);
    else if (dir === "down") drawSprite(ctx, k, tx + 1, ty + drift - 1);
    else drawSprite(ctx, k, tx + 1, ty + 6 - drift);
  });

  // Food.
  const kinds = foodKindOf(maze);
  const glintRow = Math.floor(frame / 30) % 4;
  const nipFrame = Math.floor(frame / (reduceEffects ? 30 : 12)) % 2;
  state.food.forEach((has, i) => {
    if (!has) return;
    const tx = (i % maze.width) * TILE_PX;
    const tyIdx = Math.floor(i / maze.width);
    const ty = tyIdx * TILE_PX + MAZE_TOP;
    if (kinds[i] === 2) drawSprite(ctx, { kind: "catnip", frame: nipFrame }, tx - 1, ty - 1);
    else drawSprite(ctx, { kind: "crumb", frame: !reduceEffects && tyIdx % 4 === glintRow && (tx / 8) % 3 === 0 ? 1 : 0 }, tx, ty);
  });

  // The bubble treasure (gone once the level is cleared or the game is over).
  if (state.bonus && state.phase !== "cleared" && state.phase !== "over") {
    const p = lerpPoint(prev.bonus?.pos, state.bonus.pos, alpha);
    drawActor(ctx, { kind: "treasure", palette: state.bonus.kind }, p);
    drawActor(ctx, { kind: "bubble", frame: Math.floor(frame / 15) % 2 }, p);
  }

  // Sharks, then the ink cloud over them, then the cat on top.
  const sharkPos = new Map<string, Point>();
  if (sharksVisible(state)) {
    state.sharks.forEach((shark) => {
      const before = prev.sharks.find((s) => s.kind === shark.kind);
      const p = lerpPoint(before?.pos, shark.pos, alpha);
      sharkPos.set(shark.kind, p);
      const bob = shark.status === "den" ? Math.floor((frame + shark.kind.length * 7) / 16) % 2 : 0;
      drawActor(ctx, sharkKey(view, shark), p, bob);
    });
  }

  if (state.ink) {
    const cloud = state.ink;
    const f = cloud.ticksLeft > 60 ? Math.floor(frame / 8) % 2 : 2 + (Math.floor(frame / 8) % 2);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > 2) continue;
        const x = cloud.tile.x + dx;
        const y = cloud.tile.y + dy;
        if (x < 0 || y < 0 || x >= maze.width || y >= maze.height) continue;
        if (maze.cells[y * maze.width + x] !== "path") continue;
        drawSprite(ctx, { kind: "ink", frame: f }, x * TILE_PX, MAZE_TOP + y * TILE_PX);
      }
    }
  }

  const cat = catKey(state, state.cat, frame);
  const catPos = lerpPoint(prev.cat.pos, state.cat.pos, state.phase === "playing" ? alpha : 1);
  if (cat) drawActor(ctx, cat, catPos);

  // Effects follow their actors.
  const locate: ActorLocator = (actor) => {
    const p = actor === "cat" ? catPos : sharkPos.get(actor);
    return p ? toScreen(p) : null;
  };
  for (const e of view.effects) drawEffect(ctx, e, locate, frame);

  // SWIM! under the den while getting ready.
  if (state.phase === "ready") drawReadyBox(ctx, maze);

  drawTopHud(ctx, state.score, view.hiScore);
  drawBottomHud(ctx, state, view.treasures);
}

/** The ready box: "SWIM!" centred just below the den (SPEC §7.4). */
export function readyBoxRect(maze: Maze): { x: number; y: number; w: number; h: number } {
  let denBottom = maze.door.y;
  maze.cells.forEach((c, i) => {
    if (c === "den") denBottom = Math.max(denBottom, Math.floor(i / maze.width));
  });
  const w = 5 * 8 + 16;
  const h = 18;
  const cy = MAZE_TOP + (denBottom + 2) * TILE_PX + TILE_PX / 2;
  return { x: Math.round(SCREEN_W / 2 - w / 2), y: Math.round(cy - h / 2), w, h };
}

function drawReadyBox(ctx: CanvasRenderingContext2D, maze: Maze): void {
  const r = readyBoxRect(maze);
  drawBox(ctx, r);
  drawTextCentred(ctx, "SWIM!", SCREEN_W / 2, r.y + 5, UI.text);
}

/* ----------------------------------------------------------- overlays --- */

/**
 * The shark bite over a finished game: two zigzag rows of teeth close from
 * the top and bottom of the maze. There is no transition kind for it, and
 * the state no longer ticks once over, so it closes as the GAME OVER box
 * types out (its `shown` counter is the clock) and then holds.
 */
function drawBite(ctx: CanvasRenderingContext2D, dialog: DialogBox | null): void {
  const total = dialog ? Math.max(1, dialog.lines.join("").length) : 1;
  const p = dialog ? Math.min(1, dialog.shown / total) : 1;
  const reach = Math.round(40 * p);
  for (const top of [true, false]) {
    const edge = top ? MAZE_TOP + reach : HUD_BOTTOM_Y - reach;
    if (top) rect(ctx, 0, MAZE_TOP, SCREEN_W, reach, INK);
    else rect(ctx, 0, edge, SCREEN_W, reach, INK);
    for (let x = 0; x < SCREEN_W; x += 12) {
      for (let i = 0; i < 6; i++) {
        const w = 12 - i * 2;
        const ty = top ? edge + i : edge - 1 - i;
        rect(ctx, x + i, ty, w, 1, i === 0 ? INK : WHITE);
        if (i > 0) {
          rect(ctx, x + i - 1, ty, 1, 1, INK);
          rect(ctx, x + i + w, ty, 1, 1, INK);
        }
      }
    }
  }
}

export function drawPlayOverlay(ctx: CanvasRenderingContext2D, view: PlayView, overlay: PlayOverlay | null): void {
  if (view.state.phase === "over") drawBite(ctx, overlay?.kind === "dialog" ? overlay.dialog : null);
  if (!overlay) return;
  if (overlay.kind === "pause") {
    drawMenu(ctx, overlay.menu, layoutMenu(overlay.menu, PAUSE_MENU), view.frame);
  } else {
    drawDialog(ctx, overlay.dialog, dialogRect(DIALOG_PLAY_Y), view.frame);
  }
}
