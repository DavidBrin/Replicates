import { test, type Page, type TestInfo } from "@playwright/test";

import { KEYS, SEL, boot, pause, press, readScene, startGame, step, stepUntilPhase, stepUntilScreen, type DebugWindow } from "./helpers";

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
 * Desktop shots are of the canvas alone (the page around it is letterbox);
 * phone shots are the whole viewport, touch deck included.
 */
const CAPTURE = process.env.CAPTURE === "1";

test.describe.configure({ mode: "serial" });
test.skip(!CAPTURE, "Screenshot capture only runs with CAPTURE=1");

const SEEN_STORY = JSON.stringify({
  sfxVolume: 7,
  musicVolume: 5,
  touch: "dpad",
  reduceEffects: "auto",
  speed: 100,
  haptics: true,
  seenStory: true,
});

/** Lets the paused frame reach the canvas, then photographs it. */
async function shoot(page: Page, info: TestInfo, name: string): Promise<void> {
  await step(page, 1);
  await page.waitForTimeout(100);
  const mobile = info.project.name === "mobile-chrome";
  const path = `docs/screenshots/${name}${mobile ? "-mobile" : ""}.png`;
  if (mobile) await page.screenshot({ path });
  else await page.locator(SEL.screen).screenshot({ path });
}

/** Clears the level and steps through the clear box and the zone card into the next level's play. */
async function nextLevel(page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.cheat.clearFood(0));
  await stepUntilScreen(page, "zoneCard", 900);
  await stepUntilScreen(page, "play", 600);
  await stepUntilPhase(page, "playing", 400);
}

test("title, menu and options", async ({ page }, info) => {
  await boot(page);
  await pause(page);
  await step(page, 70); // PRESS START on its visible blink phase, the chase on screen
  await shoot(page, info, "title");
  test.skip(info.project.name === "mobile-chrome", "one title shot is enough on the phone");
  await press(page, KEYS.start);
  await shoot(page, info, "menu");
  await press(page, KEYS.up);
  await press(page, KEYS.start);
  await shoot(page, info, "options");
});

test("story, zone card and the Field Guide", async ({ page }, info) => {
  test.skip(info.project.name === "mobile-chrome", "desktop only");
  await boot(page);
  await pause(page);
  await press(page, KEYS.start);
  await press(page, KEYS.start);
  await step(page, 40);
  await step(page, 80); // let the typewriter finish the first page
  await shoot(page, info, "story");
  await press(page, KEYS.start);
  await step(page, 30);
  await shoot(page, info, "zone-card");

  await page.reload();
  await page.locator(SEL.ready).waitFor();
  await pause(page);
  await press(page, KEYS.start);
  await press(page, KEYS.down);
  await press(page, KEYS.a);
  for (let i = 0; i < 6; i++) await press(page, KEYS.right); // Gnash's page
  await step(page, 90);
  await shoot(page, info, "field-guide");
});

test("play in each zone, a daze and the pause menu", async ({ page }, info) => {
  await page.addInitScript((s) => localStorage.setItem("catfish-caper:settings:v1", s), SEEN_STORY);
  await boot(page, { fresh: false });
  await startGame(page);
  await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.setAutopilot(true));
  await step(page, 7 * 60);
  await shoot(page, info, "play");
  test.skip(info.project.name === "mobile-chrome", "the rest is desktop only");
  await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.cheat.daze());
  await step(page, 30);
  await shoot(page, info, "daze");
  await press(page, KEYS.start);
  await shoot(page, info, "pause");
  await press(page, KEYS.start);

  // Levels 3, 5 and 7 open the Kelp Forest, the Shipwreck and the Trench.
  for (const zone of ["kelp", "wreck", "trench"]) {
    await nextLevel(page);
    await nextLevel(page);
    await step(page, 6 * 60);
    await shoot(page, info, `play-${zone}`);
  }
  const screen = (await readScene(page)).screen;
  if (screen.kind !== "play") throw new Error(`expected play, got ${screen.kind}`);
});

test("game over, name entry and the high scores", async ({ page }, info) => {
  test.skip(info.project.name === "mobile-chrome", "desktop only");
  await page.addInitScript((s) => localStorage.setItem("catfish-caper:settings:v1", s), SEEN_STORY);
  await boot(page, { fresh: false });
  await startGame(page);
  await page.evaluate(() => {
    const d = (window as unknown as DebugWindow).__catfishDebug;
    const s = d?.state();
    if (!d || !s) throw new Error("no game");
    d.cheat.setLives(1);
    d.cheat.setScore(18_420);
    d.cheat.placeShark("hunter", { x: Math.floor(s.cat.pos.x / 480), y: Math.floor(s.cat.pos.y / 480) });
  });
  await stepUntilPhase(page, "over", 400);
  await step(page, 60);
  await shoot(page, info, "game-over");
  await press(page, KEYS.a);
  await stepUntilScreen(page, "nameEntry", 300);
  for (const key of [KEYS.right, KEYS.right, KEYS.a, KEYS.left, KEYS.left, KEYS.a, KEYS.down, KEYS.a]) await press(page, key);
  await shoot(page, info, "name-entry");
  await press(page, KEYS.start);
  await step(page, 14);
  await shoot(page, info, "high-scores");
});

test("the touch deck", async ({ page, isMobile }, info) => {
  test.skip(!isMobile, "the deck only shows on the mobile project");
  await boot(page);
  await page.locator(SEL.dpad).waitFor();
  await pause(page);
  await step(page, 70);
  await shoot(page, info, "deck");
});
