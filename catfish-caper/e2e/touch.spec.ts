import { expect, test } from "@playwright/test";

import type { Page } from "@playwright/test";

import { SEL, boot, pause, readScene, readState, screenKind, step, stepUntilPhase, stepUntilScreen } from "./helpers";

/**
 * The touch deck on a phone (SPEC §9, D12): START and the D-pad drive the
 * game with real taps. Only meaningful on the mobile project, where the deck
 * exists (it shows on coarse pointers only).
 */
test.skip(({ isMobile }) => !isMobile, "the touch deck only exists on the mobile project");

test("the deck shows on a phone, and the D-pad turns the cat", async ({ page }) => {
  await boot(page);
  await expect(page.locator(SEL.dpad)).toBeVisible();
  await pause(page);

  await page.locator(SEL.btnStart).tap(); // PRESS START → menu
  await step(page, 1);
  await page.locator(SEL.btnStart).tap(); // NEW GAME
  await step(page, 40);
  if ((await screenKind(page)) === "story") {
    await page.locator(SEL.btnStart).tap();
    await step(page, 1);
  }
  await stepUntilScreen(page, "play");
  await stepUntilPhase(page, "playing");

  const pad = await page.locator(SEL.dpad).boundingBox();
  if (!pad) throw new Error("no D-pad");
  // The right arm: three quarters across, half way down.
  await page.touchscreen.tap(pad.x + pad.width * 0.85, pad.y + pad.height / 2);
  await step(page, 1);
  expect((await readState(page)).cat.dir).toBe("right");
});

/** A logical screen point (216 × 272) to a page point on the canvas. */
async function screenPoint(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = await page.locator(SEL.screen).boundingBox();
  if (!box) throw new Error("no canvas");
  return { x: box.x + (x / 216) * box.width, y: box.y + (y / 272) * box.height };
}

/** A real finger drag over the page, through Chromium's touch pipeline. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const point = (p: { x: number; y: number }) => [{ x: p.x, y: p.y, id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(from) });
  for (let i = 1; i <= 4; i++) {
    const p = { x: from.x + ((to.x - from.x) * i) / 4, y: from.y + ((to.y - from.y) * i) / 4 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(p) });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test("taps on the canvas work the title menu", async ({ page }) => {
  await boot(page);
  await pause(page);
  const anywhere = await screenPoint(page, 108, 120);
  await page.touchscreen.tap(anywhere.x, anywhere.y); // PRESS START → menu
  await step(page, 1);
  expect((await readScene(page)).screen).toMatchObject({ kind: "title", menu: 0 });
  const highScores = await screenPoint(page, 108, 192); // the third row of the menu box
  await page.touchscreen.tap(highScores.x, highScores.y);
  await step(page, 1);
  expect(await screenKind(page)).toBe("highScores");
});

test("in SWIPE mode a swipe on the screen turns the cat", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "catfish-caper:settings:v1",
      JSON.stringify({ sfxVolume: 7, musicVolume: 5, touch: "swipe", reduceEffects: "auto", speed: 100, haptics: true, seenStory: true }),
    ),
  );
  await boot(page, { fresh: false });
  await pause(page);
  await page.locator(SEL.btnStart).tap();
  await step(page, 1);
  await page.locator(SEL.btnStart).tap();
  await step(page, 1);
  await stepUntilScreen(page, "play");
  await stepUntilPhase(page, "playing");
  expect((await readState(page)).cat.dir).toBe("left");
  const from = await screenPoint(page, 108, 136);
  await drag(page, from, { x: from.x + 60, y: from.y });
  await step(page, 1);
  expect((await readState(page)).cat.dir).toBe("right");
  // The swipe steered: it was not also read as a tap (nothing paused, no menu).
  expect((await readScene(page)).screen).toMatchObject({ kind: "play", pause: null });
});

test("SWIPE mode hides the D-pad", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "catfish-caper:settings:v1",
      JSON.stringify({ sfxVolume: 7, musicVolume: 5, touch: "swipe", reduceEffects: "auto", speed: 100, haptics: true, seenStory: true }),
    ),
  );
  await boot(page, { fresh: false });
  await expect(page.locator(SEL.dpad)).toHaveCount(0);
  await expect(page.locator(SEL.btnA)).toBeVisible();
});
