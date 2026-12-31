import "./base.css";
import "./blocks.css";
import "./screens.css";
import type { Context, PanelName, Screen } from "./context.ts";
import { h } from "./dom.ts";
import { ARROWS, controlsIn, neighbour } from "./focus.ts";
import { createHud } from "./hud.ts";
import { goalsScreen } from "./screens/goals.ts";
import { howtoScreen } from "./screens/howto.ts";
import { overScreen, spokenResult } from "./screens/over.ts";
import { pausedScreen } from "./screens/paused.ts";
import { settingsScreen } from "./screens/settings.ts";
import { titleScreen } from "./screens/title.ts";
import type { CreateUi, ScreenName } from "./types.ts";

const PANELS: ReadonlySet<ScreenName> = new Set<PanelName>(["howto", "goals", "settings"]);
const SCROLL_STEP = 90;

export const createUi: CreateUi = (root, model, actions) => {
  const live = h("div", { class: "sr-only", "aria-live": "polite", role: "status" });
  const lessMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let current: ScreenName | null = null;
  /** Who opened the panel: the screen to go back to and the control that had focus. */
  let opener: { screen: ScreenName; control: Element | null } | null = null;

  const calm = () => { const { motion } = model().settings; return motion === "less" || (motion === "auto" && !!lessMotion?.matches); };
  const applyMotion = () => root.classList.toggle("is-calm", calm());

  const ctx: Context = {
    model, actions, calm,
    open(panel) { ctx.sound("press"); show(panel); },
    close() { ctx.sound("back"); closePanel(); },
    change(patch) { actions.changeSettings(patch); settingsChanged(); },
    toggleMute() {
      const muted = !model().settings.muted;
      ctx.change({ muted });
      // Heard only when sound comes back, which is the proof that it did.
      ctx.sound("tick"); ctx.say(muted ? "Muted" : "Sound on");
    },
    sound: (s) => actions.sound(s),
    say(text) { live.textContent = ""; live.textContent = text; },
  };

  const hud = createHud(ctx);
  const title = titleScreen(ctx), settings = settingsScreen(ctx);
  const screens: Record<ScreenName, Screen> = {
    title, settings,
    play: { el: hud.el, refresh: () => hud.refreshMute() },
    paused: pausedScreen(ctx), over: overScreen(ctx), howto: howtoScreen(ctx), goals: goalsScreen(ctx),
  };
  for (const s of Object.values(screens)) { s.el.hidden = true; root.append(s.el); }
  root.append(live);

  function settingsChanged(): void {
    applyMotion(); hud.refreshMute();
    if (current && current !== "play") screens[current].refresh();
  }

  function swap(next: ScreenName): void {
    if (current && current !== next) { screens[current].el.hidden = true; screens[current].hidden?.(); }
    current = next;
    const s = screens[next];
    s.refresh(); s.el.hidden = false; s.shown?.();
  }

  function show(next: ScreenName): void {
    const before = current;
    if (PANELS.has(next)) {
      if (before && !PANELS.has(before)) opener = { screen: before, control: document.activeElement };
      swap(next);
      screens[next].el.focus({ preventScroll: true });
      return;
    }
    opener = null;
    if (next === "title" || next === "over") hud.clear();
    swap(next);
    if (next === "play") {
      // Space has to roll the pangolin, not press whatever was clicked last.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      return;
    }
    if (next === "over") ctx.say(spokenResult(ctx));
    // On first load nobody has asked for the keyboard yet, so the page opens without a focus ring.
    if (before) (screens[next].first?.() ?? screens[next].el).focus({ preventScroll: true });
  }

  function closePanel(): void {
    if (!current || !PANELS.has(current)) return;
    const back = opener ?? { screen: "title" as const, control: null };
    opener = null;
    swap(back.screen);
    const { control } = back; const s = screens[back.screen];
    const target = control instanceof HTMLElement && s.el.contains(control) ? control : s.first?.() ?? s.el;
    target.focus({ preventScroll: true });
  }

  function moveFocus(e: KeyboardEvent): void {
    const way = ARROWS[e.code];
    if (!way || !current || current === "play") return;
    const at = document.activeElement as HTMLElement | null;
    // Sliders, choices and text keep their own arrows; up and down still leave a slider.
    if (at instanceof HTMLTextAreaElement) return;
    if (at instanceof HTMLInputElement && !(at.type === "range" && (way === "up" || way === "down"))) return;
    e.preventDefault();
    const s = screens[current]; const all = controlsIn(s.el);
    if (!at || !all.includes(at)) { (s.first?.() ?? all[0])?.focus(); return; }
    const flat = all.every((el) => el.getBoundingClientRect().width === 0);
    const step = way === "down" || way === "right" ? 1 : -1;
    const next = flat ? all[all.indexOf(at) + step] : neighbour(at, all, way);
    if (next) next.focus();
    else if (way === "up" || way === "down") s.el.querySelector(".sheet-body")?.scrollBy?.({ top: step * SCROLL_STEP });
  }

  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || !current) return;
    if (ARROWS[e.code]) { moveFocus(e); return; }
    if (e.repeat) return;
    if (e.code === "Escape") {
      e.preventDefault();
      if (PANELS.has(current)) ctx.close();
      else if (current === "play") { ctx.sound("press"); actions.pause(); }
      else if (current === "paused") { ctx.sound("back"); actions.resume(); }
    } else if (e.code === "KeyP") {
      if (current === "play") { ctx.sound("press"); actions.pause(); }
      else if (current === "paused") { ctx.sound("press"); actions.resume(); }
    } else if (e.code === "KeyM") ctx.toggleMute();
    else if (current === "title" && (e.code === "Space" || e.code === "Enter") && !(e.target instanceof Element && e.target.closest("button"))) {
      e.preventDefault(); ctx.sound("press"); actions.start("roll");
    }
  });
  lessMotion?.addEventListener?.("change", applyMotion);
  applyMotion();

  return {
    get screen() { return current ?? "title"; },
    show,
    hud: (view) => hud.hud(view),
    announce(text, kind) { hud.announce(text, kind); ctx.say(kind === "goal" ? `Goal finished: ${text}` : text); },
  };
};
