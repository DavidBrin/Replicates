import { test, type Page } from "@playwright/test";

import { KEYS, SEL, boot, pause, press, startGame, step, stepUntilScreen, type DebugWindow } from "./helpers";

/**
 * The README images, captured from the running game.
 *
 * Not part of the suite — gated behind `CAPTURE=1` so an ordinary
 * `pnpm run test:e2e` never writes a file. This is documentation tooling
 * written in Playwright so the images in the README are provably of the thing
 * that actually runs, and regenerating them after a visual change is one
 * command:
 *
 *   pnpm run test:e2e:capture
 *
 * Every capture is taken with the clock paused at a stepped tick, so a
 * blinking prompt or a typewriter is photographed at the same frame each run.
 *
 * FIRST DRAFT (slice S5): never run end to end; the integration pass owns it.
 */
const CAPTURE = process.env.CAPTURE === "1";

test.describe.configure({ mode: "serial" });
test.skip(!CAPTURE, "Screenshot capture only runs with CAPTURE=1");

const shot = (name: string, project: string) =>
  `docs/screenshots/${name}${project === "mobile-chrome" ? "-mobile" : ""}.png`;

/** Lets the paused frame reach the canvas before the camera fires. */
async function settle(page: Page): Promise<void> {
  await step(page, 1);
  await page.waitForTimeout(100);
}

test("title", async ({ page }, info) => {
  await boot(page);
  await pause(page);
  await step(page, 40); // PRESS START on its visible blink phase
  await settle(page);
  await page.screenshot({ path: shot("title", info.project.name) });
});

test("main menu and options", async ({ page }, info) => {
  await boot(page);
  await pause(page);
  await press(page, KEYS.start);
  await settle(page);
  await page.screenshot({ path: shot("menu", info.project.name) });
  await press(page, KEYS.up);
  await press(page, KEYS.start);
  await settle(page);
  await page.screenshot({ path: shot("options", info.project.name) });
});

test("story and zone card", async ({ page }, info) => {
  await boot(page);
  await pause(page);
  await press(page, KEYS.start);
  await press(page, KEYS.start);
  await step(page, 40);
  await step(page, 80); // let the typewriter finish the first page
  await settle(page);
  await page.screenshot({ path: shot("story", info.project.name) });
  await press(page, KEYS.start);
  await step(page, 30);
  await settle(page);
  await page.screenshot({ path: shot("zone-card", info.project.name) });
});

test("play, with the autopilot a few seconds in", async ({ page }, info) => {
  await boot(page);
  await startGame(page);
  await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.setAutopilot(true));
  await step(page, 6 * 60);
  await settle(page);
  await page.screenshot({ path: shot("play", info.project.name) });
  await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.cheat.daze());
  await step(page, 20);
  await settle(page);
  await page.screenshot({ path: shot("daze", info.project.name) });
  await press(page, KEYS.start);
  await settle(page);
  await page.screenshot({ path: shot("pause", info.project.name) });
});

test("game over, name entry and the high scores", async ({ page }, info) => {
  await boot(page);
  await startGame(page);
  await page.evaluate(() => {
    (window as unknown as DebugWindow).__catfishDebug?.cheat.setLives(1);
    (window as unknown as DebugWindow).__catfishDebug?.cheat.setScore(18_420);
  });
  const state = await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.state());
  if (!state) throw new Error("no game");
  const at = { x: Math.floor(state.cat.pos.x / 480), y: Math.floor(state.cat.pos.y / 480) };
  await page.evaluate((at) => (window as unknown as DebugWindow).__catfishDebug?.cheat.placeShark("hunter", at), at);
  await step(page, 300);
  await settle(page);
  await page.screenshot({ path: shot("game-over", info.project.name) });
  await press(page, KEYS.a);
  await press(page, KEYS.a);
  await stepUntilScreen(page, "nameEntry", 300);
  for (const key of [KEYS.a, KEYS.right, KEYS.right, KEYS.a]) await press(page, key);
  await settle(page);
  await page.screenshot({ path: shot("name-entry", info.project.name) });
  await press(page, KEYS.start);
  await step(page, 10);
  await settle(page);
  await page.screenshot({ path: shot("high-scores", info.project.name) });
});

test("the touch deck", async ({ page, isMobile }, info) => {
  test.skip(!isMobile, "the deck only shows on the mobile project");
  await boot(page);
  await page.locator(SEL.dpad).waitFor();
  await pause(page);
  await settle(page);
  await page.screenshot({ path: shot("deck", info.project.name) });
});
