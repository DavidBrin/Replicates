import type { Context, Screen } from "../context.ts";
import { block, h, metres, number, setText, svg } from "../dom.ts";
import { ICONS, sheet } from "../print.ts";
import { createPressGate } from "../press.ts";
import type { RunSummary } from "../../progress/types.ts";

const count = (n: number, one: string, many: string): string => `${number(n)} ${n === 1 ? one : many}`;

export function overScreen(ctx: Context): Screen {
  const { actions } = ctx;
  const ending = h("h2", { id: "over-name", class: "over-ending" });
  const score = h("p", { class: "over-score" }), best = h("p", { class: "slip over-best" });
  const sum = h("dl", { class: "over-sum" }), facts = h("p", { class: "over-facts" });
  const earned = h("ul", { class: "over-earned" });
  const copyLabel = h("span", {}, "Copy result");
  const refused = h("div", { class: "over-refused", hidden: true });

  const roll = () => { ctx.sound("press"); actions.restart(); };
  const again = block("roll", roll, h("span", { class: "word" }, "Roll again"));
  const copy = block("paper", async () => {
    ctx.sound("press");
    const { ok, text } = await actions.copyResult();
    refused.hidden = ok;
    if (ok) { setText(copyLabel, "Copied"); ctx.say("Result copied"); return; }
    const box = h("textarea", { readonly: true, rows: "3", "aria-label": "Your result" });
    box.value = text;
    refused.replaceChildren(h("p", {}, "Your browser blocked copying. Copy the text from here instead."), box);
    box.focus(); box.select(); box.scrollIntoView?.({ block: "nearest" });
  }, copyLabel);

  const panel = sheet(23, null,
    ending,
    h("div", { class: "over-top" }, score, best),
    earned, sum, facts, refused);
  // The buttons stay put below the scrolling part, so they are in reach on a short screen.
  panel.el.append(h("div", { class: "sheet-foot over-actions" },
    again, copy,
    block("paper", () => ctx.open("goals"), "Goals"),
    block("quiet", () => { ctx.sound("back"); actions.quit(); }, "Back to title")));

  const el = h("section", { class: "screen aside over", role: "dialog", "aria-modal": "true", "aria-labelledby": "over-name", tabindex: "-1" }, panel.el);
  const gate = createPressGate(el, again, roll);
  let swatch: { canvas: HTMLCanvasElement; id: NonNullable<RunSummary["unlocked"]> } | null = null;
  let current: RunSummary | null = null;
  let fresh = true;

  function fill(s: RunSummary): void {
    const m = ctx.model(); const daily = s.mode === "tonight";
    setText(score, number(s.score));
    setText(best, s.isBest ? (daily ? "Best today" : "New best") : `${daily ? "Today’s best" : "Best"} ${number(s.best)}`);
    best.classList.toggle("is-new", s.isBest);

    const rolled = Math.floor(s.stats.metres), extra = Math.max(0, Math.round(s.score / s.multiplier) - rolled);
    const rows: [string, string][] = [["Distance", metres(rolled)], ["Landings, leaps and fireflies", `+ ${number(extra)}`]];
    if (s.multiplier > 1) rows.push(["Multiplier from goals", `x ${s.multiplier}`]);
    sum.replaceChildren(...rows.map(([name, value]) => h("div", {}, h("dt", {}, name), h("dd", {}, value))));
    const tally = [[s.stats.smooth, "smooth landing", "smooth landings"], [s.stats.fireflies, "firefly", "fireflies"], [s.stats.lands, "land", "lands"]] as const;
    setText(facts, `${tally.filter(([n]) => n > 0).map(([n, one, many]) => count(n, one, many)).join(", ")}.`);

    const slips = s.finished.map((g) => h("li", { class: "slip" }, svg(ICONS.done), h("span", {}, h("span", { class: "sr-only" }, "Goal finished: "), g.text)));
    if (s.pageFinished) slips.push(h("li", { class: "slip" }, svg(ICONS.done), `Page finished. Scores now count x${m.multiplier}`));
    swatch = null;
    if (s.unlocked) {
      const canvas = h("canvas", { class: "over-pelt", "aria-hidden": "true" });
      const name = m.inks.find((ink) => ink.id === s.unlocked)?.name ?? "New";
      slips.push(h("li", { class: "slip slip-ink" }, canvas, `${name} ink unlocked. Put it on in Goals.`));
      swatch = { canvas, id: s.unlocked };
    }
    earned.replaceChildren(...slips); earned.hidden = slips.length === 0;
  }

  return {
    el,
    refresh() {
      const m = ctx.model();
      setText(ending, m.ending);
      // Coming back from Goals keeps what is on the page, such as a refused copy.
      if (m.summary && m.summary !== current) { fill(m.summary); setText(copyLabel, "Copy result"); refused.hidden = true; panel.body.scrollTop = 0; }
      fresh = !m.summary || m.summary !== current; current = m.summary;
    },
    shown() {
      panel.fit(); gate.open(fresh);
      if (swatch) actions.drawPelt(swatch.canvas, swatch.id, 0.5);
    },
    hidden: () => gate.close(),
    first: () => again,
  };
}

/** One sentence for screen readers, so the result is heard without exploring the panel. */
export function spokenResult(ctx: Context): string {
  const m = ctx.model(); const s = m.summary;
  if (!s) return m.ending;
  const parts = [m.ending, `Score ${number(s.score)}.`, s.isBest ? "New best." : `Best ${number(s.best)}.`];
  for (const g of s.finished) parts.push(`Goal finished: ${g.text}.`);
  return parts.join(" ");
}
