import type { Context, Screen } from "../context.ts";
import { h, setText } from "../dom.ts";
import { sheet } from "../print.ts";
import { sheetHead } from "./head.ts";

export function howtoScreen(ctx: Context): Screen {
  const frame = h("div", { class: "howto-window" });
  const word = h("span", { class: "word" }, "Let go");
  // A picture of a button, not a button: it only shows what the bot is doing.
  const key = h("div", { class: "howto-key", "aria-hidden": "true" }, h("span", { class: "face" }, word));
  const panel = sheet(37, sheetHead(ctx, "howto-name", "How to play"),
    h("div", { class: "howto-demo" }, frame, key),
    h("div", { class: "howto-words" },
      h("p", {}, h("b", {}, "Hold"), " on the way down. The pangolin curls into a ball and picks up speed."),
      h("p", {}, h("b", {}, "Let go"), " on the way up. It uncurls and floats off the crest."),
      h("p", {}, "Come down on a slope that matches your fall. Three smooth landings in a row make you moonstruck, and points count double."),
      h("p", {}, "A signpost means water. ", h("b", {}, "Hold"), " all the way down the long slope, then ", h("b", {}, "let go"), " on the ramp to leap across. Fall short at speed and you lose most of it. Reach the water slowly and the run is over."),
      h("p", {}, "Dawn is right behind you, and everything gets faster. ", h("b", {}, "Fly above the clouds"), " to push it back. If it reaches you on the ground, the pangolin falls asleep."),
      h("p", { class: "howto-keys" }, "Press anywhere on the screen, or use Space.")));
  const el = h("section", { class: "screen panel howto", role: "dialog", "aria-modal": "true", "aria-labelledby": "howto-name", tabindex: "-1" }, panel.el);
  let stop: (() => void) | null = null;
  return {
    el,
    refresh() { /* the words never change */ },
    shown() {
      panel.fit(); panel.body.scrollTop = 0;
      const canvas = h("canvas", { "aria-label": "The game playing itself", role: "img" });
      frame.replaceChildren(canvas);
      stop?.();
      stop = ctx.actions.demo(canvas, (holding) => {
        key.classList.toggle("is-down", holding); setText(word, holding ? "Hold" : "Let go");
      });
    },
    hidden() { stop?.(); stop = null; frame.replaceChildren(); },
  };
}
