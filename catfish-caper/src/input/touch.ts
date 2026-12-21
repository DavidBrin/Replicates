/**
 * The touch source (SPEC §9): the deck's D-pad and buttons, and swipes on the
 * screen.
 *
 * This file is pure. It never touches the DOM: the React touch deck owns the
 * pointer listeners, `setPointerCapture` and `touch-action`, and calls in here
 * with ids and coordinates. That keeps the gesture rules unit-testable and the
 * browser hygiene (SPEC §9 "Browser hygiene") in one place.
 *
 * **Swipes fire on `pointermove`, never on lift.** A web Pac-Man port's
 * devlog names waiting for the finger to lift as the cause of its touch lag
 * (research/03 §3.4). So a drag of `SWIPE_THRESHOLD_PX` along its dominant
 * axis fires at once and **re-anchors** at the current point, so one
 * continuous drag can issue turn after turn without lifting. While the finger
 * stays down it holds the last direction it fired, like a held key.
 *
 * **The D-pad is level-triggered and latched**, exactly like the keyboard: a
 * tap on it shorter than a tick still reaches the engine once.
 */
import type { Dir } from "@/engine";

import { NO_BUTTONS, type Button, type InputSource, type SourceFrame } from "./types";

/** A swipe fires once the drag from its anchor reaches this (SPEC §9). */
export const SWIPE_THRESHOLD_PX = 10;

/** The dominant axis of an offset. Ties go horizontal (an arbitrary, stable choice). */
function dominantDir(dx: number, dy: number): Dir {
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

/** How a tracked swipe ended. */
export interface SwipeEnd {
  /** True if the gesture fired at least one direction. */
  readonly fired: boolean;
  /**
   * False if `id` was not the tracked pointer (a second finger). Only a
   * tracked gesture that never fired is a tap: `tracked && !fired`.
   */
  readonly tracked: boolean;
}

/**
 * One-finger swipe recogniser. The first pointer down is tracked until it
 * lifts or is cancelled; any other pointer id is ignored meanwhile, so a palm
 * or a second thumb cannot hijack the gesture.
 */
export class SwipeTracker {
  private id: number | null = null;
  private anchorX = 0;
  private anchorY = 0;
  private didFire = false;
  /** The last direction fired while the tracked finger is down; else null. */
  held: Dir | null = null;

  constructor(readonly threshold: number = SWIPE_THRESHOLD_PX) {}

  get tracking(): boolean {
    return this.id !== null;
  }

  down(id: number, x: number, y: number): void {
    if (this.id !== null) return;
    this.id = id;
    this.anchorX = x;
    this.anchorY = y;
    this.didFire = false;
    this.held = null;
  }

  /** The direction fired by this move, or null. Re-anchors when it fires. */
  move(id: number, x: number, y: number): Dir | null {
    if (id !== this.id) return null;
    const dx = x - this.anchorX;
    const dy = y - this.anchorY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < this.threshold) return null;
    const dir = dominantDir(dx, dy);
    this.anchorX = x;
    this.anchorY = y;
    this.didFire = true;
    this.held = dir;
    return dir;
  }

  up(id: number): SwipeEnd {
    if (id !== this.id) return { fired: false, tracked: false };
    const end = { fired: this.didFire, tracked: true };
    this.clear();
    return end;
  }

  /** `pointercancel` (the browser took the gesture): a release that is never a tap. */
  cancel(id: number): void {
    if (id === this.id) this.clear();
  }

  clear(): void {
    this.id = null;
    this.didFire = false;
    this.held = null;
  }
}

/**
 * The direction of a finger at (dx, dy) from the D-pad's centre: null inside
 * `deadRadius` (a finger resting on the middle asks for nothing), else the
 * dominant axis, ties horizontal. Sliding across the pad changes the answer
 * without lifting, which is what makes a 4-way pad usable on glass.
 */
export function dpadDirection(dx: number, dy: number, deadRadius: number): Dir | null {
  if (Math.sqrt(dx * dx + dy * dy) < deadRadius) return null;
  return dominantDir(dx, dy);
}

export interface TouchSource extends InputSource {
  /** The D-pad's current direction (null when no finger is on it). */
  setDpad(dir: Dir | null): void;
  /** A deck button went down (A, B or START). */
  press(button: Button): void;
  swipeDown(id: number, x: number, y: number): void;
  swipeMove(id: number, x: number, y: number): void;
  swipeUp(id: number): SwipeEnd;
  swipeCancel(id: number): void;
}

export function createTouch(): TouchSource {
  const swipe = new SwipeTracker();
  let dpad: Dir | null = null;
  /** The latest direction pressed (D-pad or swipe) since the last drain. */
  let latestDir: Dir | null = null;
  let pressed: Record<Button, boolean> = { ...NO_BUTTONS };

  return {
    setDpad(dir) {
      if (dir !== null && dir !== dpad) latestDir = dir;
      dpad = dir;
    },

    press(button) {
      pressed[button] = true;
    },

    swipeDown: (id, x, y) => swipe.down(id, x, y),

    swipeMove(id, x, y) {
      const fired = swipe.move(id, x, y);
      if (fired !== null) latestDir = fired;
    },

    swipeUp: (id) => swipe.up(id),
    swipeCancel: (id) => swipe.cancel(id),

    drain(): SourceFrame {
      const frame: SourceFrame = {
        dir: latestDir ?? dpad ?? swipe.held,
        dirPressed: latestDir,
        pressed,
      };
      latestDir = null;
      pressed = { ...NO_BUTTONS };
      return frame;
    },

    reset() {
      // A finger still down after a reset is forgotten: it must lift and land
      // again before it swipes, so a gesture never straddles a scene change.
      swipe.clear();
      dpad = null;
      latestDir = null;
      pressed = { ...NO_BUTTONS };
    },
  };
}
