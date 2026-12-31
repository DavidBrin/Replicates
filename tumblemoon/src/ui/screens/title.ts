import type { Context, Screen } from "../context.ts";
import { block, h, number, setText } from "../dom.ts";
import { logo } from "../logo.ts";
import { muteButton } from "../mute.ts";

export function titleScreen(ctx: Context): Screen {
  const { actions } = ctx;
  const go = (mode: "roll" | "tonight" | "stroll") => () => { ctx.sound("press"); actions.start(mode); };
  const rollNote = h("span", { class: "note" }), tonightNote = h("span", { class: "note" });
  const moon = h("p", { class: "title-moon" });

  const roll = block("roll", go("roll"), h("span", { class: "word" }, "Roll"), rollNote);
  const mute = muteButton(ctx);
  const el = h("section", { class: "screen title", "aria-label": "Tumblemoon", tabindex: "-1" },
    h("div", { class: "title-head" }, h("h1", { class: "title-logo" }, logo()), moon),
    h("div", { class: "title-menu" },
      roll,
      h("div", { class: "title-pair" },
        block("paper", go("tonight"), h("span", { class: "word" }, "Tonight’s trail"), tonightNote),
        block("paper", go("stroll"), h("span", { class: "word" }, "Stroll"), h("span", { class: "note" }, "No dawn, no\u00a0score, no\u00a0hurry"))),
      h("div", { class: "title-row" },
        block("quiet", () => ctx.open("howto"), "How to play"),
        block("quiet", () => ctx.open("goals"), "Goals"),
        block("quiet", () => ctx.open("settings"), "Settings"))),
    h("div", { class: "corner" }, mute.el));

  return {
    el,
    refresh() {
      const m = ctx.model();
      rollNote.replaceChildren(...(m.best > 0
        ? [h("b", {}, `Best ${number(m.best)}`), m.multiplier > 1 ? `Scores count x${m.multiplier}` : "Beat it before dawn"]
        : ["Get home before dawn"]));
      setText(tonightNote, m.tonight ? `Today’s best ${number(m.tonight.best)}` : "One new trail for everyone, every day");
      setText(moon, `${m.moonPhaseName} tonight`);
      mute.refresh();
    },
    first: () => roll,
  };
}
