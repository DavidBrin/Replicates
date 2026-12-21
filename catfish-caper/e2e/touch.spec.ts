import { expect, test } from "@playwright/test";

import { SEL, boot, pause, readState, screenKind, step, stepUntilPhase, stepUntilScreen } from "./helpers";

/**
 * The touch deck on a phone (SPEC §9, D12): START and the D-pad drive the
 * game with real taps. Only meaningful on the mobile project, where the deck
 * exists (it shows on coarse pointers only).
 *
 * FIRST DRAFT (slice S5): never run end to end; the integration pass owns it.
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
