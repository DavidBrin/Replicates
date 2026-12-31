import type { Context } from "./context.ts";
import { block, svg } from "./dom.ts";
import { ICONS } from "./print.ts";

/** The speaker appears on the title and in play; both read the same setting. */
export function muteButton(ctx: Context): { el: HTMLButtonElement; refresh(): void } {
  const on = svg(ICONS.sound), off = svg(ICONS.muted);
  const el = block("quiet", () => ctx.toggleMute(), on, off);
  el.classList.add("block-icon");
  return {
    el,
    refresh() {
      const { muted } = ctx.model().settings;
      on.toggleAttribute("hidden", muted); off.toggleAttribute("hidden", !muted);
      el.setAttribute("aria-label", muted ? "Unmute" : "Mute"); el.title = muted ? "Unmute (M)" : "Mute (M)";
    },
  };
}
