import { expect, test as base, type Page } from "@playwright/test";
import type { Session } from "../src/game/session.ts";

declare global { interface Window { __tumblemoon: Session } }

/** Every test fails on an uncaught error or a console error. */
export const test = base.extend<{ clean: void }>({
  clean: [async ({ page }, use) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };

export const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
export const screen = (page: Page) => page.evaluate(() => window.__tumblemoon.ui.screen);
export const state = (page: Page) => page.evaluate(() => {
  const r = window.__tumblemoon.run;
  return { mode: r.mode, seed: r.seed, tick: r.tick, x: r.x, phase: r.phase, holding: r.holding, multiplier: r.multiplier, points: r.points, landIndex: r.landIndex };
});
/** Stops the clock and cranks it by hand, so a busy machine cannot change the outcome. */
export const crank = (page: Page, ticks: number) => page.evaluate((n) => { window.__tumblemoon.freeze(true); window.__tumblemoon.advance(n); }, ticks);
export const thaw = (page: Page) => page.evaluate(() => window.__tumblemoon.freeze(false));

export async function open(page: Page): Promise<void> {
  await page.goto("/");
  await expect.poll(() => screen(page)).toBe("title");
}
/** Plays until dawn wins, without waiting for it. */
export async function runToSleep(page: Page, bot = false): Promise<void> {
  await page.evaluate((useBot) => {
    const s = window.__tumblemoon; s.freeze(true); s.setBot(useBot);
    for (let i = 0; i < 600 && s.ui.screen !== "over"; i++) s.advance(120);
    s.setBot(false); s.freeze(false);
  }, bot);
  await expect.poll(() => screen(page)).toBe("over");
}
