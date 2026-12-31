/** The one button, from any of keyboard, mouse, touch and gamepad. Held while any source holds it. */
export interface HoldButton {
  readonly held: boolean;
  /** True if it went down since the last call, even if it is already up again. */
  takePress(): boolean;
  pollGamepad(): void;
  release(): void;
  dispose(): void;
}
const HOLD_KEYS = new Set(["Space", "ArrowUp", "ArrowDown", "ArrowRight", "Enter", "KeyW", "KeyS", "KeyX", "KeyJ"]);

/** `active` says whether presses belong to the game right now, or to a menu. */
export function createHoldButton(surface: HTMLElement, active: () => boolean, win: Window = window): HoldButton {
  const keys = new Set<string>();
  /** Keys that were holding when play stopped, and have not been let go since. */
  const stale = new Set<string>();
  const pointers = new Set<number>();
  /** The gamepad holds only after it has been seen up since play began, or a menu's press would carry over. */
  let pad = false; let padReady = false; let pressed = false;
  const down = (e: KeyboardEvent) => {
    // Still held from play while a menu has opened: its repeats must not press the menu's buttons.
    if (HOLD_KEYS.has(e.code) && e.repeat && (keys.has(e.code) || stale.has(e.code))) { e.preventDefault(); if (!active()) return; }
    if (!HOLD_KEYS.has(e.code) || !active() || e.metaKey || e.ctrlKey || e.altKey) return;
    // A focused control keeps Space and Enter for itself.
    if (e.target instanceof HTMLElement && e.target.closest("button, input, a, select")) return;
    e.preventDefault();
    if (!e.repeat) { keys.add(e.code); pressed = true; }
  };
  const up = (e: KeyboardEvent) => {
    // macOS never reports letting go of a key while Command is down.
    if (e.key === "Meta") { keys.clear(); stale.clear(); return; }
    // Letting go of Space clicks a focused button, so that is stopped too.
    if (stale.delete(e.code)) e.preventDefault();
    keys.delete(e.code);
  };
  const pointerDown = (e: PointerEvent) => {
    if (!active() || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault(); pointers.add(e.pointerId); pressed = true;
  };
  const pointerUp = (e: PointerEvent) => { pointers.delete(e.pointerId); };
  const noMenu = (e: Event) => e.preventDefault();
  const release = () => { for (const k of keys) stale.add(k); keys.clear(); pointers.clear(); pad = false; padReady = false; pressed = false; };
  win.addEventListener("keydown", down, true); win.addEventListener("keyup", up, true);
  surface.addEventListener("pointerdown", pointerDown);
  win.addEventListener("pointerup", pointerUp); win.addEventListener("pointercancel", pointerUp);
  const blur = () => { release(); stale.clear(); };
  win.addEventListener("blur", blur); surface.addEventListener("contextmenu", noMenu);
  return {
    get held() { return keys.size > 0 || pointers.size > 0 || pad; },
    takePress() { const p = pressed; pressed = false; return p; },
    pollGamepad() {
      let now = false;
      try { for (const g of win.navigator.getGamepads?.() ?? []) if (g && g.buttons.slice(0, 4).some((b) => b.pressed)) now = true; } catch { /* blocked by policy */ }
      if (!now) { pad = false; padReady = true; return; }
      if (!padReady || !active()) return;
      if (!pad) pressed = true;
      pad = true;
    },
    release,
    dispose() {
      win.removeEventListener("keydown", down, true); win.removeEventListener("keyup", up, true);
      surface.removeEventListener("pointerdown", pointerDown);
      win.removeEventListener("pointerup", pointerUp); win.removeEventListener("pointercancel", pointerUp);
      win.removeEventListener("blur", blur); surface.removeEventListener("contextmenu", noMenu);
    },
  };
}
