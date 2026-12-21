/**
 * The input layer's shapes (SPEC §9). Three sources — keyboard, gamepad and
 * touch — each report one `SourceFrame` per simulation tick, and the hub
 * (`merge.ts`) folds them into the single `TickInput` the runner reads.
 *
 * Every source is *drained* exactly once per tick. A drain is destructive: it
 * reports the edges seen since the previous drain and then forgets them, so a
 * press shorter than a tick is reported once, never lost and never doubled.
 */
import type { Dir } from "@/engine";

/** The three non-direction buttons of the handheld (SPEC §9 table). */
export type Button = "a" | "b" | "start";

export const BUTTONS: readonly Button[] = ["a", "b", "start"];

/** What one source saw during one tick. */
export interface SourceFrame {
  /**
   * The direction this source asks for this tick, or null. For keys and the
   * D-pad: the most recently pressed direction that is still held — or, when
   * a direction was tapped and released inside the tick, that direction
   * (latched, so it still reaches the engine once).
   */
  readonly dir: Dir | null;
  /** The latest direction newly pressed since the last drain, or null. */
  readonly dirPressed: Dir | null;
  /** The buttons that went down since the last drain (edges, not levels). */
  readonly pressed: Readonly<Record<Button, boolean>>;
}

export interface InputSource {
  /** This tick's report; forgets the edges it reports. Call once per tick. */
  drain(): SourceFrame;
  /** Drop everything held and latched (blur, a hidden tab, a scene change). */
  reset(): void;
}

/** The merged intent for one tick, as the runner consumes it. */
export interface TickInput {
  /** The direction for the engine (`StepInput.dir`): most recent change wins. */
  readonly dir: Dir | null;
  /**
   * A direction for menus: a fresh press, or a held direction's auto-repeat.
   * Null on every other tick, so a held key moves a cursor once, then repeats.
   */
  readonly menuDir: Dir | null;
  readonly a: boolean;
  readonly b: boolean;
  readonly start: boolean;
  /** True if anything at all was pressed this tick (ends attract mode). */
  readonly any: boolean;
}

export const NO_BUTTONS: Readonly<Record<Button, boolean>> = { a: false, b: false, start: false };

export const EMPTY_FRAME: SourceFrame = { dir: null, dirPressed: null, pressed: NO_BUTTONS };

export const NO_TICK_INPUT: TickInput = {
  dir: null,
  menuDir: null,
  a: false,
  b: false,
  start: false,
  any: false,
};
