/**
 * The sprite atlas (SPEC §10): every painter rasterised lazily, once, keyed
 * by `kind|palette|dir|frame`, and blitted at integer positions. The shape is
 * island-empire's (`research/00-repo-conventions.md` §2.4): a string-union of
 * kinds, one switch of painters, and a test that every kind has one.
 */
import { SHARK_ORDER, type BonusKind, type Dir, type SharkKind } from "@/engine";

import { blit, onCacheReset, toSurface, type PixelBuffer, type Surface } from "./pixels";
import { CAT_CHEER_FRAMES, CAT_FAINT_FRAMES, CAT_FRAMES, paintCat, paintCatCheer, paintCatFaint, paintLifeIcon } from "./sprites/cat";
import {
  paintBubble,
  paintCatnip,
  paintChevron,
  paintCrumb,
  paintCursor,
  paintDecorBubble,
  paintEmote,
  paintInk,
  paintInkIcon,
  paintMore,
  paintTreasure,
  type EmoteGlyph,
} from "./sprites/items";
import { LOGO_BOTTOM, LOGO_TOP, paintLogoWord } from "./sprites/logo";
import { MASCOT_FRAMES, paintMascot } from "./sprites/mascot";
import { SHARK_FRAMES, paintDazed, paintReturning, paintShark, type SharkFacing, type SharkTilt } from "./sprites/sharks";

export type SpriteKind =
  | "cat"
  | "catFaint"
  | "catCheer"
  | "shark"
  | "dazed"
  | "dazedWarn"
  | "returning"
  | "crumb"
  | "catnip"
  | "bubble"
  | "treasure"
  | "ink"
  | "chevron"
  | "lifeIcon"
  | "inkIcon"
  | "cursor"
  | "more"
  | "emote"
  | "decorBubble"
  | "logo"
  | "mascot";

export const SPRITE_KINDS: readonly SpriteKind[] = [
  "cat",
  "catFaint",
  "catCheer",
  "shark",
  "dazed",
  "dazedWarn",
  "returning",
  "crumb",
  "catnip",
  "bubble",
  "treasure",
  "ink",
  "chevron",
  "lifeIcon",
  "inkIcon",
  "cursor",
  "more",
  "emote",
  "decorBubble",
  "logo",
  "mascot",
];

export interface SpriteKey {
  readonly kind: SpriteKind;
  /** A shark, a bonus kind, an emote glyph, "spent", or a logo word. */
  readonly palette?: string;
  /** A facing; sharks only ever face right or left (D21). */
  readonly dir?: Dir;
  readonly frame?: number;
  /** Sharks swimming vertically: the profile tilted nose-up or nose-down (D21). */
  readonly tilt?: SharkTilt;
}

export function spriteKeyString(key: SpriteKey): string {
  const base = `${key.kind}|${key.palette ?? "-"}|${key.dir ?? "-"}|${key.frame ?? 0}`;
  return key.tilt ? `${base}|${key.tilt}` : base;
}

export const BONUS_KINDS: readonly BonusKind[] = [
  "shell",
  "starfish",
  "sandDollar",
  "seahorse",
  "crab",
  "puffer",
  "anchor",
  "goldfish",
  "crown",
  "trident",
];

const DIRS4: readonly Dir[] = ["right", "left", "up", "down"];
const FACINGS = ["right", "left"] as const;
const TILTS: readonly { tilt?: SharkTilt }[] = [{}, { tilt: "up" }, { tilt: "down" }];

/** A shark's facing from a key's dir: left, or right for anything else. */
function facingOf(dir: Dir): SharkFacing {
  return dir === "left" ? "left" : "right";
}

/** Every key the game can ask for: the gallery draws them, the tests check them. */
export function allSpriteKeys(): SpriteKey[] {
  const keys: SpriteKey[] = [];
  const frames = (n: number) => Array.from({ length: n }, (_, i) => i);
  for (const dir of DIRS4) for (const frame of frames(CAT_FRAMES)) keys.push({ kind: "cat", dir, frame });
  for (const frame of frames(CAT_FAINT_FRAMES)) keys.push({ kind: "catFaint", frame });
  for (const frame of frames(CAT_CHEER_FRAMES)) keys.push({ kind: "catCheer", frame });
  for (const shark of SHARK_ORDER) {
    for (const dir of FACINGS) {
      for (const tilt of TILTS) {
        for (const frame of frames(SHARK_FRAMES)) keys.push({ kind: "shark", palette: shark, dir, frame, ...tilt });
        for (const frame of frames(2)) keys.push({ kind: "dazed", palette: shark, dir, frame, ...tilt });
        for (const frame of frames(2)) keys.push({ kind: "dazedWarn", palette: shark, dir, frame, ...tilt });
      }
    }
    for (const dir of ["right", "left"] as const) {
      for (const frame of frames(2)) keys.push({ kind: "returning", palette: shark, dir, frame });
    }
  }
  for (const frame of frames(2)) keys.push({ kind: "crumb", frame });
  for (const frame of frames(2)) keys.push({ kind: "catnip", frame });
  for (const frame of frames(2)) keys.push({ kind: "bubble", frame });
  for (const bonus of BONUS_KINDS) keys.push({ kind: "treasure", palette: bonus });
  for (const frame of frames(4)) keys.push({ kind: "ink", frame });
  for (const dir of DIRS4) keys.push({ kind: "chevron", dir });
  keys.push({ kind: "lifeIcon" });
  keys.push({ kind: "inkIcon", palette: "full" }, { kind: "inkIcon", palette: "spent" });
  keys.push({ kind: "cursor" });
  for (const frame of frames(2)) keys.push({ kind: "more", frame });
  for (const glyph of ["!", "?", "♥"] as const) keys.push({ kind: "emote", palette: glyph });
  for (const frame of frames(3)) keys.push({ kind: "decorBubble", frame });
  keys.push({ kind: "logo", palette: "CATFISH" }, { kind: "logo", palette: "CAPER" });
  for (const frame of frames(MASCOT_FRAMES)) keys.push({ kind: "mascot", frame });
  return keys;
}

/** Rasterise one key to pixels. Pure: the same key always paints the same pixels. */
export function paintSprite(key: SpriteKey): PixelBuffer {
  const dir = key.dir ?? "right";
  const frame = key.frame ?? 0;
  const shark = (key.palette ?? "hunter") as SharkKind;
  switch (key.kind) {
    case "cat":
      return paintCat(dir, frame);
    case "catFaint":
      return paintCatFaint(frame);
    case "catCheer":
      return paintCatCheer(frame);
    case "shark":
      return paintShark(shark, facingOf(dir), frame, key.tilt);
    case "dazed":
      return paintDazed(shark, facingOf(dir), frame, false, key.tilt);
    case "dazedWarn":
      return paintDazed(shark, facingOf(dir), frame, true, key.tilt);
    case "returning":
      return paintReturning(shark, frame, dir === "left");
    case "crumb":
      return paintCrumb(frame);
    case "catnip":
      return paintCatnip(frame);
    case "bubble":
      return paintBubble(frame);
    case "treasure":
      return paintTreasure((key.palette ?? "shell") as BonusKind);
    case "ink":
      return paintInk(frame);
    case "chevron":
      return paintChevron(dir);
    case "lifeIcon":
      return paintLifeIcon();
    case "inkIcon":
      return paintInkIcon(key.palette === "spent");
    case "cursor":
      return paintCursor();
    case "more":
      return paintMore(frame);
    case "emote":
      return paintEmote((key.palette ?? "!") as EmoteGlyph);
    case "decorBubble":
      return paintDecorBubble(frame);
    case "logo":
      return paintLogoWord(key.palette ?? "CATFISH", key.palette === "CAPER" ? LOGO_BOTTOM : LOGO_TOP);
    case "mascot":
      return paintMascot(frame);
  }
}

const cache = new Map<string, Surface>();
onCacheReset(() => cache.clear());

/** The surface for a key, painted on first use. */
export function sprite(key: SpriteKey): Surface {
  const k = spriteKeyString(key);
  let s = cache.get(k);
  if (!s) {
    s = toSurface(paintSprite(key));
    cache.set(k, s);
  }
  return s;
}

/** How many sprites have been rasterised (for tests). */
export function atlasSize(): number {
  return cache.size;
}

/** Blit a sprite with its top-left at (x, y). */
export function drawSprite(ctx: CanvasRenderingContext2D, key: SpriteKey, x: number, y: number, scale = 1): void {
  blit(ctx, sprite(key), x, y, scale);
}

/** Blit a sprite centred on (cx, cy). */
export function drawSpriteCentred(
  ctx: CanvasRenderingContext2D,
  key: SpriteKey,
  cx: number,
  cy: number,
  scale = 1,
): void {
  const s = sprite(key);
  blit(ctx, s, Math.round(cx - (s.w * scale) / 2), Math.round(cy - (s.h * scale) / 2), scale);
}
