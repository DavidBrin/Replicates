import type { Context, Screen } from "../context.ts";
import { h, number, setText, svg } from "../dom.ts";
import { ICONS, sheet } from "../print.ts";
import type { GoalView, PageView } from "../../progress/types.ts";
import type { InkChoice } from "../types.ts";
import { sheetHead } from "./head.ts";

const CURL_MS = 260;

interface Swatch { el: HTMLButtonElement; update(ink: InkChoice): void; draw(): void }

export function goalsScreen(ctx: Context): Screen {
  const inkRow = h("div", { class: "inks", role: "group", "aria-label": "Pangolin ink" });
  const inkNote = h("p", { class: "ink-note" });
  const pageList = h("div", { class: "pages" });
  const panel = sheet(53, sheetHead(ctx, "goals-name", "Goals"), inkRow, inkNote, pageList);
  const el = h("section", { class: "screen panel goals", role: "dialog", "aria-modal": "true", "aria-labelledby": "goals-name", tabindex: "-1" }, panel.el);
  const swatches = new Map<string, Swatch>();

  function choose(ink: InkChoice): void {
    if (ink.unlocked) {
      ctx.sound("press"); ctx.actions.choosePelt(ink.id); refresh(); draw();
      ctx.say(`${ink.name} ink chosen`);
      return;
    }
    // A locked ink still answers: it shows the page that opens it.
    ctx.sound("tick");
    const page = pageList.children[(ink.unlockPage ?? 1) - 1];
    page?.scrollIntoView?.({ block: "nearest", behavior: ctx.calm() ? "auto" : "smooth" });
    page?.classList.remove("is-called"); void (page as HTMLElement | undefined)?.offsetWidth; page?.classList.add("is-called");
    setText(inkNote, `Finish page ${ink.unlockPage} to unlock ${ink.name}.`); ctx.say(inkNote.textContent ?? "");
  }

  function makeSwatch(first: InkChoice): Swatch {
    let ink = first, curl = 0, target = 0, frame = 0, last = 0;
    const canvas = h("canvas", { "aria-hidden": "true" });
    const name = h("span", { class: "word" }), state = h("span", { class: "note" });
    const button = h("button", { type: "button", class: "block block-ink", onclick: () => choose(ink) }, h("span", { class: "face" }, canvas, h("span", { class: "ink-words" }, name, state)));
    const draw = () => ctx.actions.drawPelt(canvas, ink.id, curl);
    const step = (now: number) => {
      const move = last === 0 ? 0.06 : (now - last) / CURL_MS; last = now;
      curl = target > curl ? Math.min(target, curl + move) : Math.max(target, curl - move);
      draw();
      frame = curl === target ? 0 : requestAnimationFrame(step);
    };
    const aim = (to: number) => () => {
      if (target === to) return;
      target = to; last = 0;
      if (ctx.calm()) { curl = to; draw(); } else if (frame === 0) frame = requestAnimationFrame(step);
    };
    button.addEventListener("pointerenter", aim(1)); button.addEventListener("focus", aim(1));
    button.addEventListener("pointerleave", () => { if (document.activeElement !== button) aim(0)(); });
    button.addEventListener("blur", aim(0));
    return {
      el: button, draw,
      update(next) {
        ink = next;
        setText(name, ink.name);
        setText(state, ink.selected ? "Wearing it" : ink.unlocked ? "Put it on" : `Page ${ink.unlockPage} unlocks it`);
        button.setAttribute("aria-pressed", String(ink.selected));
        button.classList.toggle("is-chosen", ink.selected); button.classList.toggle("is-locked", !ink.unlocked);
      },
    };
  }

  const goalRow = (g: GoalView): HTMLElement => {
    const row = h("li", { class: g.done ? "goal is-done" : "goal" }, svg(g.done ? ICONS.done : ICONS.todo),
      h("span", { class: "goal-text" }, g.text, h("span", { class: "sr-only" }, g.done ? ", done" : ", not done yet")));
    // Only running totals have a part-way: a single run starts from nothing each time.
    if (g.scope === "total" && !g.done) {
      const bar = h("span", { class: "goal-bar", "aria-hidden": "true" }); bar.style.setProperty("--done", String(Math.min(1, g.progress / g.target)));
      row.append(h("span", { class: "goal-sofar" }, `${number(g.progress)} of ${number(g.target)}`, bar));
    }
    return row;
  };
  const pageBlock = (page: PageView, inks: InkChoice[]): HTMLElement => {
    const ink = inks.find((x) => x.id === page.unlocks)?.name;
    const prize = `x${page.index + 2} scores${ink ? ` and ${ink} ink` : ""}`;
    const line = page.state === "done" ? `Finished. You earned ${prize}.` : page.state === "open" ? `Finish all three for ${prize}.` : `Opens after page ${page.index}. Gives ${prize}.`;
    const done = page.goals.filter((g) => g.done).length;
    return h("section", { class: `page is-${page.state}` },
      h("header", {}, h("h3", {}, `Page ${page.index + 1}`), h("span", { class: "page-count" }, `${done} of ${page.goals.length}`)),
      h("p", { class: "page-prize" }, line),
      h("ul", {}, ...page.goals.map(goalRow)));
  };

  function refresh(): void {
    const m = ctx.model();
    for (const ink of m.inks) {
      let s = swatches.get(ink.id);
      if (!s) { s = makeSwatch(ink); swatches.set(ink.id, s); inkRow.append(s.el); }
      s.update(ink);
    }
    setText(inkNote, "Choose an ink for your pangolin. Finishing a page raises every score.");
    pageList.replaceChildren(...m.pages.map((p) => pageBlock(p, m.inks)));
  }
  const draw = () => { for (const s of swatches.values()) s.draw(); };
  return { el, refresh, shown() { panel.fit(); panel.body.scrollTop = 0; draw(); } };
}
