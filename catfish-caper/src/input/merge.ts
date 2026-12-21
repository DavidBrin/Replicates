/**
 * The input hub (SPEC §9): keyboard, gamepad and touch folded into the one
 * `TickInput` the runner reads each tick.
 *
 * **Most recent change wins.** The source that last reported a fresh
 * direction press becomes the active one, and its direction is the answer.
 * The naive merge, "first source with an opinion", is a documented failure:
 * a web Pac-Man port's keyboard went unresponsive while a controller was
 * plugged in (research/03 §3.3), because a pad at rest still answers every
 * poll. Here a resting pad reports null and never presses, so it never
 * becomes active, and when the active source goes quiet the hub falls back
 * to the first source that still holds a direction.
 *
 * **Menus repeat here, not in the sources.** Sources ignore OS key repeat, so
 * every device gets the same menu feel: a press moves the cursor once, and a
 * direction held unchanged for `repeatDelay` ticks then repeats every
 * `repeatEvery` ticks (18 and 6 at 60 Hz: 0.3 s, then 10 a second).
 */
import type { Dir } from "@/engine";

import type { InputSource, SourceFrame, TickInput } from "./types";

export interface InputHubOptions {
  /** Ticks a direction must be held before menu auto-repeat starts. */
  readonly repeatDelay?: number;
  /** Ticks between repeats once auto-repeat has started. */
  readonly repeatEvery?: number;
}

export interface InputHub {
  /** Drain every source once and merge. Call exactly once per tick. */
  drain(): TickInput;
  /** Reset every source and the auto-repeat state. */
  reset(): void;
}

export const DEFAULT_REPEAT_DELAY = 18;
export const DEFAULT_REPEAT_EVERY = 6;

export function createInputHub(sources: readonly InputSource[], options: InputHubOptions = {}): InputHub {
  const repeatDelay = options.repeatDelay ?? DEFAULT_REPEAT_DELAY;
  const repeatEvery = options.repeatEvery ?? DEFAULT_REPEAT_EVERY;

  /** Index of the source whose direction currently wins, or -1. */
  let active = -1;
  /** The direction the repeat timer is counting, and for how many ticks. */
  let repeatDir: Dir | null = null;
  let heldTicks = 0;

  return {
    drain(): TickInput {
      const frames: SourceFrame[] = sources.map((source) => source.drain());

      let dirPressed: Dir | null = null;
      for (const [i, frame] of frames.entries()) {
        if (frame.dirPressed === null) continue;
        // Several fresh presses in one tick: the last source in the array wins.
        active = i;
        dirPressed = frame.dirPressed;
      }

      const activeDir = active >= 0 ? (frames[active]?.dir ?? null) : null;
      const dir = activeDir ?? frames.find((frame) => frame.dir !== null)?.dir ?? null;

      let menuDir: Dir | null = null;
      if (dirPressed !== null) {
        menuDir = dirPressed;
        repeatDir = dir;
        heldTicks = 0;
      } else if (dir !== null && dir === repeatDir) {
        heldTicks += 1;
        if (heldTicks >= repeatDelay && (heldTicks - repeatDelay) % repeatEvery === 0) menuDir = dir;
      } else {
        repeatDir = dir;
        heldTicks = 0;
      }

      const a = frames.some((frame) => frame.pressed.a);
      const b = frames.some((frame) => frame.pressed.b);
      const start = frames.some((frame) => frame.pressed.start);
      return { dir, menuDir, a, b, start, any: a || b || start || dirPressed !== null };
    },

    reset() {
      for (const source of sources) source.reset();
      active = -1;
      repeatDir = null;
      heldTicks = 0;
    },
  };
}
