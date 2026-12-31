import type { Context } from "../context.ts";
import { block, h } from "../dom.ts";

export const sheetHead = (ctx: Context, id: string, name: string): HTMLElement =>
  h("header", { class: "sheet-head" }, h("h2", { id, class: "sheet-name" }, name), block("paper", () => ctx.close(), "Close"));
