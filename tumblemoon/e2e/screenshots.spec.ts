import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { button, open, test } from "./helpers.ts";

// Rewrites docs/screenshots/. Run with: pnpm run test:e2e:capture
test.skip(!process.env.CAPTURE, "only when capturing");
// The phone pictures are taken with the phone turned, which is how the game is played on one.
test.skip(({ isMobile, viewport }) => isMobile && viewport!.height > viewport!.width, "upright, the picture would lie on its side");
const out = (name: string) => fileURLToPath(new URL(`../docs/screenshots/${name}.png`, import.meta.url));

/**
 * Cranks the bot forward until `when` holds, painting every step so that trails and shavings are
 * real. `botFor` lets go of the button after that many seconds, which brings dawn on soon.
 */
const playUntil = (page: Page, when: string, botFor = 999) => page.evaluate(([source, seconds]) => {
  const s = window.__tumblemoon; s.freeze(true); s.setBot(true);
  const reached = new Function("r", "t", `return ${source}`) as (r: unknown, t: number) => boolean;
  for (let i = 0; i < 6000; i++) {
    const t = s.run.tick / 120; if (reached(s.run, t)) return;
    if (t > seconds) s.setBot(false);
    s.advance(4);
  }
}, [when, botFor] as const);
const tonight = async (page: Page) => { await open(page); await button(page, /^Tonight/).click(); };

test("title", async ({ page }, info) => { await open(page); await page.waitForTimeout(2600); await page.screenshot({ path: out(info.project.name === "phone-turned" ? "title-phone" : "title") }); });
test("coach", async ({ page }, info) => {
  await open(page); await button(page, /^Roll/).click();
  await page.evaluate(() => { const s = window.__tumblemoon; s.freeze(true); s.advance(170); for (let i = 0; i < 40; i++) s.advance(2); });
  await page.screenshot({ path: out(info.project.name === "phone-turned" ? "play-phone" : "coach") });
});
test.describe("desktop only", () => {
  test.skip(({ isMobile }) => isMobile, "one set is enough");
  test("moonstruck", async ({ page }) => { await tonight(page); await playUntil(page, "r.landIndex >= 1 && r.moonstruck > 4.5 && r.moonstruck < 5.8 && r.airTime > 0.1"); await page.screenshot({ path: out("moonstruck") }); });
  test("koppies", async ({ page }) => { await tonight(page); await playUntil(page, "r.landIndex >= 2 && r.moonstruck <= 0 && t > 20 && !r.grounded && r.airTime > 0.3"); await page.screenshot({ path: out("koppies") }); });
  test("leap", async ({ page }) => { await tonight(page); await playUntil(page, "r.leapFrom >= 0 && !r.grounded && r.airTime > 0.45"); await page.screenshot({ path: out("leap") }); });
  test("signpost", async ({ page }) => {
    await tonight(page); await playUntil(page, "r.x > r.terrain.landAt(r.x).slideX + 300"); await page.screenshot({ path: out("signpost") });
  });
  test("water", async ({ page }) => {
    await tonight(page); await playUntil(page, "r.x > r.terrain.landAt(r.x).slideX - 300");
    await page.evaluate(() => {
      const s = window.__tumblemoon, r = s.run, land = r.terrain.landAt(r.x); const x = land.lipX - 20;
      s.setBot(false); Object.assign(r, { x, prevX: x, y: r.terrain.height(x), vx: 330, vy: -260, grounded: true });
      while (r.phase === "rolling") { r.dawnX = r.x - 2000; s.advance(2); }
       for (let i = 0; i < 100; i++) s.advance(2);
    });
    await page.waitForTimeout(400); await page.screenshot({ path: out("water") });
  });
  test("dawn", async ({ page }) => { await tonight(page); await playUntil(page, "(r.x - r.dawnX) < 1150 && t > 10", 13); await page.screenshot({ path: out("dawn") }); });
  test("asleep", async ({ page }) => { await tonight(page); await playUntil(page, "r.phase === 'asleep' && r.phaseTicks > 130", 9); await page.evaluate(() => { for (let i = 0; i < 90; i++) window.__tumblemoon.advance(2); }); await page.waitForTimeout(400); await page.screenshot({ path: out("result") }); });
  test("panels", async ({ page }) => {
    await open(page);
    for (const [name, file] of [[/^How to play/, "how-to-play"], [/^Goals/, "goals"], [/^Settings/, "settings"]] as const) {
      await button(page, name).click(); await page.waitForTimeout(900); await page.screenshot({ path: out(file) }); await page.keyboard.press("Escape");
    }
  });
});
