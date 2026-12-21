/**
 * The gamepad source (SPEC §9): the Gamepad API, polled once per tick.
 *
 * The Gamepad API is a **pull** model. Apart from connect and disconnect there
 * are no events; buttons and sticks are a snapshot read from
 * `navigator.getGamepads()`. So this source polls inside `drain()`, exactly
 * once per simulation tick, and recovers press edges by diffing the poll
 * against the previous one (research/03 §3.3). A press shorter than a tick is
 * lost, unlike on the keyboard, but pad buttons have travel and springs and a
 * sub-tick press is close to physically impossible.
 *
 * The left stick becomes a 4-way intent through `stickDir`, which has two
 * kinds of hysteresis. A stick resting near the deadzone edge, or pushed along
 * a diagonal, would otherwise flicker between two answers from one tick to
 * the next, and in a maze every flicker is a turn request: the cat would
 * stutter at junctions it never meant to take.
 *
 * Buttons use the W3C "standard" mapping: 0 is A, 1 is B, 9 is START and
 * 12–15 are the D-pad, which overrides the stick. Pads with another mapping
 * are still read through the same indices (no remapping in v1); a standard pad
 * is preferred when two pads disagree about the direction.
 */
import type { Dir } from "@/engine";

import { BUTTONS, NO_BUTTONS, type Button, type InputSource, type SourceFrame } from "./types";

/** Stick magnitude at which a direction engages from neutral (SPEC §9). */
export const STICK_ENGAGE = 0.5;
/** Once engaged, the stick stays engaged until it falls below this. */
export const STICK_RELEASE = 0.4;
/** The other axis must beat the current one by this factor to take over. */
export const AXIS_SWITCH = 1.25;

/** W3C standard mapping: button index → game button. */
const BUTTON_INDEX: Readonly<Record<Button, number>> = { a: 0, b: 1, start: 9 };
/** W3C standard mapping: D-pad button index → direction, in priority order. */
const DPAD: readonly (readonly [number, Dir])[] = [
  [12, "up"],
  [13, "down"],
  [14, "left"],
  [15, "right"],
];

function isHorizontal(dir: Dir): boolean {
  return dir === "left" || dir === "right";
}

/**
 * The 4-way direction of a stick at (x, y), y positive = down.
 *
 * The deadzone is **radial** (on the vector's length, not per axis), so a
 * diagonal push needs no more force than a straight one. With `prev` non-null
 * the stick is already engaged and stays so down to `STICK_RELEASE`, and the
 * axis it is on keeps winning until the other axis is `AXIS_SWITCH` times
 * larger. With `prev` null the larger axis wins (ties go horizontal).
 */
export function stickDir(x: number, y: number, prev: Dir | null): Dir | null {
  const magnitude = Math.sqrt(x * x + y * y);
  if (magnitude < (prev === null ? STICK_ENGAGE : STICK_RELEASE)) return null;

  const ax = Math.abs(x);
  const ay = Math.abs(y);
  let horizontal: boolean;
  if (prev === null) horizontal = ax >= ay;
  else if (isHorizontal(prev)) horizontal = !(ay > ax * AXIS_SWITCH);
  else horizontal = ax > ay * AXIS_SWITCH;

  if (horizontal) return x > 0 ? "right" : "left";
  return y > 0 ? "down" : "up";
}

function defaultPads(): readonly (Gamepad | null)[] {
  if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") return [];
  try {
    return navigator.getGamepads();
  } catch {
    // Some embedders (a sandboxed iframe, a permissions policy) throw here.
    return [];
  }
}

function buttonDown(pad: Gamepad, index: number): boolean {
  return pad.buttons[index]?.pressed === true;
}

/**
 * `reset()` choice: it does not forget the buttons, it *re-primes* them. The
 * next drain treats whatever is down at that moment as already held, so a
 * button or direction still held through a blur or a scene change does not
 * fire a fresh edge (START held across a pause must not instantly unpause).
 * Its level (`dir`) is still reported; only the edges are swallowed.
 */
export function createGamepad(getPads: () => readonly (Gamepad | null)[] = defaultPads): InputSource {
  let prevButtons: Record<Button, boolean> = { ...NO_BUTTONS };
  let prevDpad = new Set<Dir>();
  let prevDir: Dir | null = null;
  /** Each pad's stick history, by `Gamepad.index`, for `stickDir`'s hysteresis. */
  let stickPrev = new Map<number, Dir | null>();
  let primed = false;

  return {
    drain(): SourceFrame {
      const pads = getPads()
        .filter((pad): pad is Gamepad => pad !== null && pad.connected)
        .sort((p, q) => Number(q.mapping === "standard") - Number(p.mapping === "standard"));

      const buttons: Record<Button, boolean> = { ...NO_BUTTONS };
      const dpad = new Set<Dir>();
      let stick: Dir | null = null;
      const nextStickPrev = new Map<number, Dir | null>();

      for (const pad of pads) {
        for (const b of BUTTONS) if (buttonDown(pad, BUTTON_INDEX[b])) buttons[b] = true;
        for (const [index, dir] of DPAD) if (buttonDown(pad, index)) dpad.add(dir);
        const s = stickDir(pad.axes[0] ?? 0, pad.axes[1] ?? 0, stickPrev.get(pad.index) ?? null);
        nextStickPrev.set(pad.index, s);
        stick ??= s;
      }

      // D-pad over stick. Among D-pad directions, the newest press wins and a
      // direction already in use is kept, mirroring the keyboard's held stack.
      let dir: Dir | null = stick;
      if (dpad.size > 0) {
        const held = [...dpad];
        dir =
          held.find((d) => !prevDpad.has(d)) ??
          (prevDir !== null && dpad.has(prevDir) ? prevDir : (held[0] ?? null));
      }

      if (!primed) {
        // The first drain after creation or reset: everything down now counts
        // as already held (see the note above `createGamepad`).
        prevButtons = buttons;
        prevDir = dir;
        primed = true;
      }

      const pressed: Record<Button, boolean> = { ...NO_BUTTONS };
      for (const b of BUTTONS) pressed[b] = buttons[b] && !prevButtons[b];
      const dirPressed = dir !== null && dir !== prevDir ? dir : null;

      prevButtons = buttons;
      prevDpad = dpad;
      prevDir = dir;
      stickPrev = nextStickPrev;
      return { dir, dirPressed, pressed };
    },

    reset() {
      prevButtons = { ...NO_BUTTONS };
      prevDpad = new Set();
      prevDir = null;
      stickPrev = new Map();
      primed = false;
    },
  };
}
