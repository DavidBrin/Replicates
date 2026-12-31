import { LANDS } from "../render/inks.ts";
import type { Context } from "./context.ts";
import { block, h, metres, number, setText, svg } from "./dom.ts";
import { muteButton } from "./mute.ts";
import { ICONS, litMoon } from "./print.ts";
import type { HudView } from "./types.ts";

/** The draining moon moves in this many steps, which is finer than the eye needs and cheap to draw. */
const MOON_STEPS = 36;
export type SlipKind = "land" | "goal" | "water";
const SLIP_MS = { land: 2200, goal: 3400, water: 4200 } as const;

export interface Hud { el: HTMLElement; hud(view: HudView): void; announce(text: string, kind: SlipKind): void; refreshMute(): void; clear(): void }

export function createHud(ctx: Context): Hud {
  const score = h("span", { class: "hud-score" }), times = h("span", { class: "hud-times", hidden: true });
  const far = h("span", { class: "hud-far" }), lead = h("p", { class: "hud-lead", hidden: true });
  const pips = svg(`<svg viewBox="-10 -10 68 20" aria-hidden="true">${[0, 24, 48].map((x) => `<g transform="translate(${x} 0)"><circle class="pip-bed" r="8.4"/><path class="pip-moon" d="${litMoon(1, 8.4)}"/></g>`).join("")}</svg>`, "hud-pips");
  const moon = svg('<svg viewBox="-13 -13 26 26" aria-hidden="true"><circle class="pip-bed" r="11.6"/><path class="pip-moon"/></svg>', "hud-moon");
  const lit = moon.querySelector("path")!;
  const double = h("span", { class: "hud-double" }, "Double");
  const struck = h("span", { class: "hud-struck", hidden: true }, moon, double);
  const groups = [...pips.querySelectorAll("g")];
  const top = h("div", { class: "hud-top" }, score, times);
  const label = h("div", { class: "hud-label" }, h("div", { class: "hud-face" }, top, h("div", { class: "hud-row" }, far, pips, struck), lead));

  const pause = block("quiet", () => { ctx.sound("press"); ctx.actions.pause(); }, svg(ICONS.pause));
  pause.classList.add("block-icon"); pause.setAttribute("aria-label", "Pause"); pause.title = "Pause (P)";
  const mute = muteButton(ctx);
  // Space must go on rolling after a click here, so these two never take focus from a pointer.
  for (const b of [pause, mute.el]) { b.addEventListener("mousedown", (e) => e.preventDefault()); b.addEventListener("click", () => b.blur()); }

  const slips = h("div", { class: "slips", "aria-hidden": "true" });
  const el = h("section", { class: "screen hud", "aria-label": "Game" }, label, slips, h("div", { class: "corner" }, pause, mute.el));

  const was = { mode: "", score: -1, metres: -1, times: -1, pips: -1, struck: false, moon: -1, lead: Number.NaN as number | null };
  const timers = new Map<Element, number>();
  const drop = (slip: Element) => { window.clearTimeout(timers.get(slip)); timers.delete(slip); slip.remove(); };

  return {
    el,
    hud(v) {
      const stroll = v.mode === "stroll";
      if (v.mode !== was.mode) {
        was.mode = v.mode;
        top.hidden = stroll; pips.toggleAttribute("hidden", stroll); label.classList.toggle("is-stroll", stroll);
      }
      if (v.metres !== was.metres) { was.metres = v.metres; setText(far, metres(v.metres)); }
      if (stroll) {
        if (was.struck) { was.struck = false; struck.hidden = true; label.classList.remove("is-struck"); }
        if (was.lead !== null) { was.lead = null; lead.hidden = true; }
        was.pips = -1;
        return;
      }
      if (v.score !== was.score) { was.score = v.score; setText(score, number(v.score)); }
      if (v.multiplier !== was.times) { was.times = v.multiplier; times.hidden = v.multiplier <= 1; setText(times, `x${v.multiplier}`); }
      if (v.moonstruck !== was.struck) {
        was.struck = v.moonstruck; struck.hidden = !v.moonstruck; label.classList.toggle("is-struck", v.moonstruck);
        pips.toggleAttribute("hidden", v.moonstruck);
      }
      if (v.moonstruck) {
        const share = Math.ceil(Math.min(1, Math.max(0, v.moon)) * MOON_STEPS);
        if (share !== was.moon) { was.moon = share; lit.setAttribute("d", litMoon(share / MOON_STEPS, 11.6)); }
      } else {
        const full = Math.min(3, Math.max(0, v.streak));
        if (full !== was.pips) { was.pips = full; groups.forEach((g, i) => g.classList.toggle("is-full", i < full)); }
      }
      if (v.ghostLead !== was.lead) {
        was.lead = v.ghostLead; lead.hidden = v.ghostLead === null;
        if (v.ghostLead !== null) setText(lead, v.ghostLead === 0 ? "Level with your ghost" : `${number(Math.abs(v.ghostLead))} m ${v.ghostLead > 0 ? "ahead" : "behind"}`);
      }
    },
    announce(text, kind) {
      const slip = h("p", { class: `slip slip-${kind}` }, kind === "goal" && svg(ICONS.done), h("span", {}, text));
      const land = kind === "land" && LANDS.find((l) => l.name === text);
      if (land) slip.style.setProperty("--second", land.hill);
      slips.append(slip);
      while (slips.children.length > 2) drop(slips.firstElementChild!);
      timers.set(slip, window.setTimeout(() => drop(slip), SLIP_MS[kind]));
    },
    refreshMute: () => mute.refresh(),
    clear() { for (const slip of [...slips.children]) drop(slip); },
  };
}
