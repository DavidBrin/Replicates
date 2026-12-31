import type { Context, Screen } from "../context.ts";
import { block, h } from "../dom.ts";
import { sheet } from "../print.ts";

export function pausedScreen(ctx: Context): Screen {
  const { actions } = ctx;
  const press = (then: () => void) => () => { ctx.sound("press"); then(); };
  const resume = block("roll", press(() => actions.resume()), h("span", { class: "word" }, "Resume"));
  const panel = sheet(11, null,
    h("h2", { id: "paused-name", class: "sheet-name" }, "Paused"),
    h("div", { class: "stack" },
      resume,
      block("paper", press(() => actions.restart()), "Start over"),
      block("paper", () => ctx.open("settings"), "Settings"),
      block("paper", () => { ctx.sound("back"); actions.quit(); }, "Back to title")));
  const el = h("section", { class: "screen aside paused", role: "dialog", "aria-modal": "true", "aria-labelledby": "paused-name", tabindex: "-1" }, panel.el);
  return { el, refresh() { /* nothing here depends on the model */ }, shown: () => panel.fit(), first: () => resume };
}
