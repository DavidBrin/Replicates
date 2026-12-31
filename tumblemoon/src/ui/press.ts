/** How long the result ignores everything, so a press meant for the hill cannot leave the screen. */
export const DEAF_MS = 500;

/** The keys that hold in play. Arrows are missing on purpose: on a menu they move between buttons. */
const GO_KEYS = new Set(["Space", "Enter", "KeyW", "KeyS", "KeyX", "KeyJ"]);
const GUARDED = new Set([...GO_KEYS, "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
const CONTROL = "button, input, textarea, select, a";
/** A finger that travels further than this was scrolling. */
const TAP_SLOP = 12;

export interface PressGate {
  /** `fresh`: a run has just ended. Coming back from a panel, there is no stray press to wait out. */
  open(fresh: boolean): void;
  close(): void }
/**
 * The result screen's rule: deaf for half a second and until whatever was held is let go; after
 * that, any press outside a control rolls again. It watches from the start of the page, because
 * the press it must ignore began before the screen appeared.
 */
export function createPressGate(screen: HTMLElement, again: HTMLElement, rollAgain: () => void): PressGate {
  const held = new Set<string>();
  let openedAt = 0, active = false, blocked = false;
  let tap: { x: number; y: number } | null = null;
  let frame = 0;

  const ready = () => performance.now() - openedAt >= DEAF_MS && held.size === 0;
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
  const control = (e: Event) => (e.target instanceof Element ? e.target.closest(CONTROL) : null);
  const roll = () => { active = false; rollAgain(); };

  window.addEventListener("keydown", (e) => {
    const ok = ready() && !e.repeat;
    // macOS never reports letting go of a key pressed with Command, so those are not tracked.
    if (!e.metaKey) held.add(e.code);
    if (!active || !GUARDED.has(e.code) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!ok) { stop(e); return; }
    const on = control(e);
    // The main button answers on the way down like the rest of the game, not on release.
    if (GO_KEYS.has(e.code) && (!on || on === again)) { stop(e); roll(); }
  }, true);
  window.addEventListener("keyup", (e) => { if (e.key === "Meta") held.clear(); else held.delete(e.code); }, true);

  window.addEventListener("pointerdown", (e) => {
    const ok = ready();
    held.add(`p${e.pointerId}`); tap = null;
    if (!active) return;
    blocked = !ok;
    if (!ok) { stop(e); return; }
    if (control(e) || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (e.pointerType !== "touch") { stop(e); roll(); return; }
    // A finger may be about to scroll the panel, so it counts when it lifts.
    tap = { x: e.clientX, y: e.clientY };
  }, true);
  const lift = (e: PointerEvent) => {
    held.delete(`p${e.pointerId}`);
    const at = tap; tap = null;
    if (active && at && e.type === "pointerup" && Math.hypot(e.clientX - at.x, e.clientY - at.y) < TAP_SLOP) roll();
  };
  window.addEventListener("pointerup", lift, true); window.addEventListener("pointercancel", lift, true);
  window.addEventListener("blur", () => { held.clear(); tap = null; });
  screen.addEventListener("click", (e) => {
    // A click made by the keyboard has no count, and is never the tail of a blocked press.
    if (active && ((blocked && e.detail > 0) || performance.now() - openedAt < DEAF_MS)) stop(e);
  }, true);

  const pollPad = () => {
    if (!active) return;
    frame = requestAnimationFrame(pollPad);
    let down = false;
    try { for (const pad of navigator.getGamepads?.() ?? []) if (pad?.buttons.slice(0, 4).some((b) => b.pressed)) down = true; } catch { /* blocked by policy */ }
    if (!down) { held.delete("pad"); return; }
    const ok = !held.has("pad") && ready();
    held.add("pad");
    if (ok) roll();
  };
  return {
    open(fresh) {
      if (active) return;
      active = true; blocked = false; openedAt = fresh ? performance.now() : -DEAF_MS;
      // A pad held through the ending must be let go first, like any other button.
      held.add("pad"); frame = requestAnimationFrame(pollPad);
    },
    close() { active = false; tap = null; held.delete("pad"); cancelAnimationFrame(frame); },
  };
}
