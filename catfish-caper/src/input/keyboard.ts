/**
 * The keyboard source (SPEC §9): DOM key events in, one `SourceFrame` per tick
 * out.
 *
 * Key events arrive whenever the OS delivers them; the simulation asks "which
 * way?" once every 1/60 s (SPEC §3.1). Reading a held-keys set at tick time
 * would lose any tap whose press *and* release both land between two ticks,
 * and a quick tap on a good keyboard is routinely shorter than a tick. In a
 * maze game that tap is a turn at a junction, and losing it reads as "the cat
 * ignored me". So the listeners **latch**: besides the held keys they record
 * the latest direction and the buttons pressed since the last drain, and
 * `drain()` reports those even if the key is already back up. A tap is
 * reported exactly once, on the next drain, and never again.
 *
 * Directions use a small **held stack** (research/03 §3.1): the most recently
 * pressed direction still held wins, and releasing it falls back to the one
 * held before it. Rolling a thumb from Left to Up and back to Left without
 * fully lifting therefore does what the player meant.
 *
 * Keys are bound by `KeyboardEvent.code` (the physical key), so WASD stays
 * WASD on AZERTY and Dvorak. Listeners live on `window`, never on the canvas:
 * a click on a HUD button would otherwise take every key away.
 */
import type { Dir } from "@/engine";

import { NO_BUTTONS, type Button, type InputSource, type SourceFrame } from "./types";

/** Every key the game owns, by `KeyboardEvent.code` (SPEC §9 table). */
export const KEY_BINDINGS: Readonly<Record<string, Dir | Button>> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyW: "up",
  KeyS: "down",
  KeyA: "left",
  KeyD: "right",
  Space: "a",
  KeyX: "a",
  KeyJ: "a",
  KeyZ: "b",
  KeyK: "b",
  Backspace: "b",
  Enter: "start",
  NumpadEnter: "start",
  Escape: "start",
  KeyP: "start",
};

export interface KeyboardSource extends InputSource {
  /** Start listening. Idempotent, so a React StrictMode double effect is safe. */
  attach(): void;
  /** Stop listening and forget everything held. Idempotent. */
  detach(): void;
}

const DIRS: ReadonlySet<string> = new Set<Dir>(["up", "down", "left", "right"]);

export function isDir(value: Dir | Button): value is Dir {
  return DIRS.has(value);
}

/**
 * A text field, if the page ever shows one, must keep its keys: swallowing
 * Backspace or Space there would make typing impossible.
 */
function isEditable(target: EventTarget | null): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

export function createKeyboard(target?: Window): KeyboardSource {
  const win = target ?? (typeof window === "undefined" ? undefined : window);

  /** Bound codes physically down, oldest first. The last direction code wins. */
  let heldCodes: string[] = [];
  /** The latest direction pressed since the last drain, even if released. */
  let latestDir: Dir | null = null;
  let pressed: Record<Button, boolean> = { ...NO_BUTTONS };
  let attached = false;

  function topDir(): Dir | null {
    for (let i = heldCodes.length - 1; i >= 0; i--) {
      const binding = KEY_BINDINGS[heldCodes[i] ?? ""];
      if (binding !== undefined && isDir(binding)) return binding;
    }
    return null;
  }

  function reset(): void {
    heldCodes = [];
    latestDir = null;
    pressed = { ...NO_BUTTONS };
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    const binding = KEY_BINDINGS[event.code];
    if (binding === undefined || isEditable(event.target)) return;
    // Ctrl/Cmd/Alt combos belong to the browser and the OS (Cmd+W, Ctrl+R,
    // Alt+Left). They are neither game input nor prevented.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // Arrows and Space scroll the page; Backspace once navigated back. Only
    // bound codes are cancelled, so Tab, F-keys and DevTools stay reachable.
    event.preventDefault();
    // OS auto-repeat is not a fresh press; the hub repeats menus itself.
    if (heldCodes.includes(event.code)) return;
    // A repeat of a key we no longer track (reset() or blur dropped it while
    // it stayed physically down) re-registers it as held, but is not a press.
    if (event.repeat) {
      heldCodes.push(event.code);
      return;
    }

    heldCodes.push(event.code);
    if (isDir(binding)) latestDir = binding;
    else pressed[binding] = true;
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    const binding = KEY_BINDINGS[event.code];
    if (binding === undefined || isEditable(event.target)) return;
    // A release is always honoured, modifier or not: ignoring the keyup of an
    // arrow lifted while Ctrl happened to be down would leave it stuck.
    if (!(event.ctrlKey || event.metaKey || event.altKey)) event.preventDefault();
    heldCodes = heldCodes.filter((code) => code !== event.code);
  };

  // A key released while the window is unfocused never sends its keyup to
  // us, so losing focus must drop everything or the cat swims on forever.
  const onBlur = (): void => reset();
  const onVisibilityChange = (): void => {
    if (win?.document.hidden) reset();
  };

  return {
    attach() {
      if (attached || !win) return;
      attached = true;
      win.addEventListener("keydown", onKeyDown);
      win.addEventListener("keyup", onKeyUp);
      win.addEventListener("blur", onBlur);
      win.document.addEventListener("visibilitychange", onVisibilityChange);
    },

    detach() {
      if (!attached || !win) return;
      attached = false;
      win.removeEventListener("keydown", onKeyDown);
      win.removeEventListener("keyup", onKeyUp);
      win.removeEventListener("blur", onBlur);
      win.document.removeEventListener("visibilitychange", onVisibilityChange);
      reset();
    },

    drain(): SourceFrame {
      const frame: SourceFrame = {
        dir: latestDir ?? topDir(),
        dirPressed: latestDir,
        pressed,
      };
      latestDir = null;
      pressed = { ...NO_BUTTONS };
      return frame;
    },

    reset,
  };
}
