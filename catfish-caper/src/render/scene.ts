/**
 * The render contract (SPEC §4.1): everything the game shell can ask the
 * renderer to draw, as plain view-model data. The shell (`src/game`) builds a
 * `FrameView` every animation frame; the renderer (`src/render`) draws it and
 * answers hit-tests against the same layout, so a tap on a menu item and the
 * pixels of that item can never disagree.
 *
 * Nothing here holds behaviour. The renderer never mutates a view, and never
 * reads anything (clock, storage, globals) that is not in it.
 */
import type { GuideSubject } from "@/content/text";
import type { BonusKind, GameState, Maze, Point, SharkKind, Tile, ZoneId } from "@/engine";

export type { GuideSubject };

/* ------------------------------------------------------------ screen --- */

/**
 * The logical screen, in native pixels: a 27×30-tile maze at 8 px a tile
 * (216×240) plus a 16 px HUD band above and below it. Every scene draws into
 * exactly this rectangle; the shell scales it by an integer factor in DEVICE
 * pixels (SPEC §8.1).
 */
export const SCREEN_W = 216;
export const SCREEN_H = 272;
export const TILE_PX = 8;
/** The maze's top edge on screen (below the top HUD band). */
export const MAZE_TOP = 16;

/* ---------------------------------------------------------- widgets --- */

/** A handheld-RPG-style text box (SPEC §8.5): up to 2 lines of 24 characters. */
export interface DialogBox {
  readonly lines: readonly string[];
  /** Characters revealed so far by the typewriter (counts across lines). */
  readonly shown: number;
  /** True when the whole text is shown and more pages follow: the ▼ blinks. */
  readonly more: boolean;
  /** Optional portrait drawn in a small frame at the box's left. */
  readonly portrait?: Portrait;
}

export type Portrait = "cat" | SharkKind | "catnip";

export interface MenuItem {
  readonly id: string;
  readonly label: string;
  /** Right-aligned value, e.g. "ON", "7", "SWIPE". */
  readonly value?: string;
  /** Draw ◀ ▶ around the value: the item changes with left/right. */
  readonly adjustable?: boolean;
  readonly disabled?: boolean;
}

export interface MenuView {
  readonly title?: string;
  readonly items: readonly MenuItem[];
  readonly index: number;
}

/**
 * The name-entry grid (SPEC §7.7). Shared by the renderer (which draws it)
 * and the shell (which moves the cursor over it), so both read this table.
 * "DEL" and "END" are the two command cells; " " types a space.
 */
export const NAME_GRID: readonly (readonly string[])[] = [
  ["A", "B", "C", "D", "E", "F", "G", "H", "I"],
  ["J", "K", "L", "M", "N", "O", "P", "Q", "R"],
  ["S", "T", "U", "V", "W", "X", "Y", "Z", " "],
  ["0", "1", "2", "3", "4", "5", "6", "7", "8"],
  ["9", "!", "?", "-", ".", "♥", "★", "DEL", "END"],
];
export const NAME_MAX = 6;

export interface HighScoreRow {
  readonly name: string;
  readonly score: number;
  readonly level: number;
}

/* ---------------------------------------------------------- effects --- */

/**
 * Cosmetic, short-lived things the shell spawns from engine events and ages
 * once per tick (SPEC §8.6). They never enter `GameState`.
 */
export type Effect =
  | { readonly kind: "points"; readonly at: Tile; readonly points: number; readonly age: number }
  | { readonly kind: "bubbles"; readonly at: Point; readonly age: number; readonly seed: number }
  | { readonly kind: "splash"; readonly at: Point; readonly age: number }
  | { readonly kind: "inkPuff"; readonly at: Tile; readonly age: number }
  /**
   * A speech-bubble emote over an actor (SPEC §8.6): "!" over a shark when
   * the sharks turn to hunt, "?" when they turn back to patrol, "♥" over the
   * cat on a bonus. It follows its actor, so it names one, not a tile.
   */
  | {
      readonly kind: "emote";
      readonly actor: SharkKind | "cat";
      readonly glyph: "!" | "?" | "♥";
      readonly age: number;
    };

/* ------------------------------------------------------------ scenes --- */

export interface PlayView {
  /** The state after the latest tick. */
  readonly state: GameState;
  /** The state one tick earlier; actors are drawn between the two by `alpha`. */
  readonly prev: GameState;
  /** 0..1, the fraction of a tick that has elapsed since `state`. */
  readonly alpha: number;
  readonly maze: Maze;
  readonly hiScore: number;
  /** A free-running animation clock in ticks (water shimmer, bobbing, blinks). */
  readonly frame: number;
  readonly effects: readonly Effect[];
  /** SPEC §8.7: no flashes, no screen shake, slower blinks. */
  readonly reduceEffects: boolean;
  /**
   * SPEC §8.4: the bubble treasures collected this game, oldest first (the
   * HUD shows the last 6). Optional (added in integration); absent means none.
   */
  readonly treasures?: readonly BonusKind[];
}

export type PlayOverlay =
  | { readonly kind: "pause"; readonly menu: MenuView }
  | { readonly kind: "dialog"; readonly dialog: DialogBox };

export type Scene =
  /** Title: logo, the cat, and either "PRESS START" (menu null) or the main menu. */
  | {
      readonly kind: "title";
      readonly frame: number;
      readonly menu: MenuView | null;
      /** The autopilot playing behind the logo after a while idle, or null. */
      readonly attract: PlayView | null;
    }
  | { readonly kind: "play"; readonly view: PlayView; readonly overlay: PlayOverlay | null }
  /** The card between levels: zone name, maze name, level number. */
  | {
      readonly kind: "zoneCard";
      readonly frame: number;
      readonly zone: ZoneId;
      readonly mazeName: string;
      readonly level: number;
    }
  /** The opening story, told in text boxes over a seabed scene. */
  | { readonly kind: "story"; readonly frame: number; readonly page: number; readonly dialog: DialogBox }
  | {
      readonly kind: "guide";
      readonly frame: number;
      readonly page: number;
      readonly pages: number;
      readonly subject: GuideSubject;
      readonly dialog: DialogBox;
    }
  | { readonly kind: "options"; readonly frame: number; readonly menu: MenuView }
  | {
      readonly kind: "nameEntry";
      readonly frame: number;
      readonly score: number;
      readonly name: string;
      readonly cursor: { readonly col: number; readonly row: number };
    }
  | {
      readonly kind: "highScores";
      readonly frame: number;
      readonly rows: readonly HighScoreRow[];
      /** Row to blink (the score just entered), or null. */
      readonly highlight: number | null;
    };

export type SceneKind = Scene["kind"];

/**
 * A screen transition drawn over the scene (SPEC §8.6). `t` runs 0 → 1 over
 * the transition; the shell swaps scenes at `t = 0.5`.
 */
export interface Transition {
  readonly kind: "wipe" | "bubbles" | "flash";
  readonly t: number;
}

export interface FrameView {
  readonly scene: Scene;
  readonly transition: Transition | null;
  /**
   * SPEC §8.7 for screens that carry no `PlayView`: freeze decorative motion
   * and turn every transition into a 4-step fade. Optional (added by the
   * renderer slice); a play scene's own `view.reduceEffects` also counts.
   */
  readonly reduceEffects?: boolean;
}

/* --------------------------------------------------------- hit-tests --- */

/** What a tap at a logical screen point lands on (SPEC §9.3). */
export type HitTarget =
  | { readonly kind: "menuItem"; readonly index: number }
  /** The ◀ or ▶ of an adjustable menu item. */
  | { readonly kind: "menuAdjust"; readonly index: number; readonly delta: -1 | 1 }
  | { readonly kind: "nameCell"; readonly col: number; readonly row: number }
  /** Anywhere on a dialog box or a "PRESS START" prompt: advance. */
  | { readonly kind: "advance" }
  /** The play field itself (swipes start here). */
  | { readonly kind: "field" };

/** The bonus kinds in the order the HUD's collection row shows them. */
export type { BonusKind };
