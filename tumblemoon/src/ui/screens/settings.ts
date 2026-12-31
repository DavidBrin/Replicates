import type { Context, Screen } from "../context.ts";
import { block, h, setText } from "../dom.ts";
import { sheet } from "../print.ts";
import type { Settings } from "../types.ts";
import { sheetHead } from "./head.ts";

interface Control { el: HTMLElement; refresh(s: Settings): void }

function slider(ctx: Context, key: "sound" | "music", name: string): Control {
  const value = h("output", { class: "dial-value", for: `set-${key}` });
  const wedge = h("span", { class: "dial-wedge", "aria-hidden": "true" });
  const input = h("input", {
    type: "range", id: `set-${key}`, min: "0", max: "10", step: "1",
    oninput: () => {
      const level = Number(input.value);
      // Moving a slider means wanting to hear it, so it also ends a mute.
      ctx.change(ctx.model().settings.muted ? { [key]: level, muted: false } : { [key]: level });
      ctx.sound("tick");
    },
  });
  return {
    el: h("div", { class: "setting dial" }, h("label", { for: `set-${key}` }, name), h("span", { class: "dial-track" }, wedge, input), value),
    refresh(s) {
      if (input.value !== String(s[key])) input.value = String(s[key]);
      wedge.style.setProperty("--level", String(s[key] / 10)); setText(value, String(s[key]));
    },
  };
}

type Option = readonly [value: string, name: string];
function choice(ctx: Context, key: string, name: string, about: string, options: readonly Option[], read: (s: Settings) => string, patch: (v: string) => Partial<Settings>): Control {
  const inputs = options.map(([value]) => h("input", {
    type: "radio", name: `set-${key}`, id: `set-${key}-${value}`, value, "aria-describedby": `about-${key}`,
    onchange: () => { ctx.change(patch(value)); ctx.sound("tick"); },
  }));
  return {
    el: h("fieldset", { class: "setting choice" }, h("legend", {}, name),
      h("div", { class: "choice-row" }, ...options.map(([value, label], i) => h("label", { class: "option", for: `set-${key}-${value}` }, inputs[i]!, h("span", { class: "face" }, label)))),
      h("p", { id: `about-${key}`, class: "setting-about" }, about)),
    refresh(s) { for (const input of inputs) input.checked = input.value === read(s); },
  };
}

export function settingsScreen(ctx: Context): Screen {
  const haptics = choice(ctx, "haptics", "Haptics", "A short buzz when you land.", [["on", "On"], ["off", "Off"]], (s) => (s.haptics ? "on" : "off"), (v) => ({ haptics: v === "on" }));
  const controls: Control[] = [
    slider(ctx, "sound", "Sound"), slider(ctx, "music", "Music"),
    choice(ctx, "coach", "Coach", "Tells you when to hold and let go. Auto stops once you can land smoothly and have leapt the water.", [["auto", "Auto"], ["on", "On"], ["off", "Off"]], (s) => s.coach, (v) => ({ coach: v as Settings["coach"] })),
    choice(ctx, "motion", "Motion", "Less turns off shakes, zooms and flicker. Auto follows your device.", [["auto", "Auto"], ["full", "Full"], ["less", "Less"]], (s) => s.motion, (v) => ({ motion: v as Settings["motion"] })),
    haptics,
  ];
  const muted = h("p", { class: "setting-muted" }, "The game is muted. Move a slider to hear it again.");

  const erase = h("div", { class: "setting erase" });
  const ask = block("quiet", () => { ctx.sound("tick"); confirm(true); keep.focus(); }, "Erase progress");
  const keep = block("paper", () => { ctx.sound("back"); confirm(false); ask.focus(); }, "Keep it");
  const really = block("roll", () => {
    ctx.actions.eraseProgress(); ctx.sound("press"); confirm(false);
    setText(eraseNote, "Progress erased."); ctx.say("Progress erased"); ask.focus();
  }, "Yes, erase it");
  const eraseNote = h("p", { class: "setting-about" });
  const pair = h("div", { class: "erase-pair" }, keep, really);
  function confirm(asking: boolean): void {
    ask.hidden = asking; pair.hidden = !asking;
    setText(eraseNote, asking ? "This removes your best scores, goals and inks for good." : "");
  }
  erase.append(eraseNote, ask, pair);

  const panel = sheet(71, sheetHead(ctx, "settings-name", "Settings"), muted, ...controls.map((c) => c.el), erase);
  const el = h("section", { class: "screen panel settings", role: "dialog", "aria-modal": "true", "aria-labelledby": "settings-name", tabindex: "-1" }, panel.el);
  return {
    el,
    refresh() {
      const m = ctx.model();
      for (const c of controls) c.refresh(m.settings);
      haptics.el.hidden = !m.canHaptics; muted.hidden = !m.settings.muted;
    },
    shown() { confirm(false); panel.fit(); panel.body.scrollTop = 0; },
  };
}
