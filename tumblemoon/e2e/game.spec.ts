import { button, crank, expect, open, runToSleep, screen, state, test, thaw } from "./helpers.ts";

test("the title shows a live world and every way in", async ({ page }) => {
  await open(page);
  for (const name of [/^Roll/, /^Tonight.s trail/, /^Stroll/, /^How to play/, /^Goals/, /^Settings/, /mute/i]) await expect(button(page, name)).toBeVisible();
  const before = (await state(page)).x;
  await expect.poll(async () => (await state(page)).x).toBeGreaterThan(before + 100);
});

test("holding curls the pangolin, from the keyboard and from the whole screen", async ({ page }) => {
  await open(page); await button(page, /^Roll/).click();
  expect(await screen(page)).toBe("play");
  await page.keyboard.down("Space"); await crank(page, 3); expect((await state(page)).holding).toBe(true);
  await page.keyboard.up("Space"); await crank(page, 3); expect((await state(page)).holding).toBe(false);
  const size = page.viewportSize()!;
  await page.mouse.move(size.width * 0.7, size.height * 0.4);
  await page.mouse.down(); await crank(page, 3); expect((await state(page)).holding).toBe(true);
  await page.mouse.up(); await crank(page, 3); expect((await state(page)).holding).toBe(false);
});

test("pause, resume, start over and back to title", async ({ page }) => {
  await open(page); await button(page, /^Roll/).click();
  await button(page, /pause/i).click(); expect(await screen(page)).toBe("paused");
  const frozen = (await state(page)).tick; await page.waitForTimeout(250); expect((await state(page)).tick).toBe(frozen);
  await button(page, /^Resume/).click(); expect(await screen(page)).toBe("play");
  // Space must roll now, not press whatever was clicked last.
  await page.keyboard.down("Space"); await crank(page, 3); expect((await state(page)).holding).toBe(true); await page.keyboard.up("Space"); await thaw(page);
  await page.keyboard.press("Escape"); expect(await screen(page)).toBe("paused");
  await page.keyboard.press("Escape"); expect(await screen(page)).toBe("play");
  await page.keyboard.press("p"); expect(await screen(page)).toBe("paused");
  const seed = (await state(page)).seed;
  await button(page, /^Start over/).click(); expect(await screen(page)).toBe("play"); expect((await state(page)).seed).not.toBe(seed);
  await page.keyboard.press("Escape"); await button(page, /^Settings/).click(); expect(await screen(page)).toBe("settings");
  await page.keyboard.press("Escape"); expect(await screen(page)).toBe("paused");
  await button(page, /^Back to title/).click(); expect(await screen(page)).toBe("title");
});

test("losing focus pauses, and coming back does not resume", async ({ page }) => {
  await open(page); await button(page, /^Roll/).click();
  await page.evaluate(() => window.dispatchEvent(new Event("blur"))); expect(await screen(page)).toBe("paused");
  await page.evaluate(() => window.dispatchEvent(new Event("focus"))); await page.waitForTimeout(150); expect(await screen(page)).toBe("paused");
});

test("dawn ends a run, the result is kept, and Roll again starts a new one", async ({ page }) => {
  // Never pressing is too slow to reach the water, so it is always dawn that ends this one.
  await open(page); await button(page, /^Roll/).click(); await runToSleep(page);
  await expect(page.getByRole("heading", { name: /Dawn caught you/ })).toBeVisible();
  const best = await page.evaluate(() => window.__tumblemoon.progress.best); expect(best).toBeGreaterThan(100);
  await page.waitForTimeout(600);
  await button(page, /^Goals/).click(); expect(await screen(page)).toBe("goals");
  await page.keyboard.press("Escape"); expect(await screen(page)).toBe("over");
  await button(page, /^Roll again/).click(); expect(await screen(page)).toBe("play"); expect((await state(page)).tick).toBeLessThan(120);
  await page.reload(); await expect.poll(() => screen(page)).toBe("title");
  expect(await page.evaluate(() => window.__tumblemoon.progress.best)).toBe(best);
});

test("water is pointed out, and meeting it slowly ends the run", async ({ page }) => {
  await open(page); await button(page, /^Roll/).click();
  const toSlide = (past: number) => page.evaluate((d) => {
    const s = window.__tumblemoon; s.freeze(true); s.setBot(true);
    while (s.run.x < s.run.terrain.land(0).slideX + d) s.advance(2);
    s.setBot(false);
  }, past);
  await toSlide(-300); await expect(page.getByText(/^Water ahead\. Hold down the long slope/).first()).toBeVisible();
  // Coasting down the slide without holding leaves too little speed for the ramp. Dawn is held back here.
  await page.evaluate(() => {
    const s = window.__tumblemoon, r = s.run; const x = r.terrain.land(0).slideX;
    Object.assign(r, { x, prevX: x, y: r.terrain.height(x), vx: 200, vy: 0, grounded: true });
    for (let i = 0; i < 2000 && s.run.phase === "rolling"; i++) { r.dawnX = r.x - 2000; s.advance(2); }
  });
  expect(await page.evaluate(() => window.__tumblemoon.run.ending)).toBe("water");
  await thaw(page); await expect.poll(() => screen(page)).toBe("over");
  await expect(page.getByRole("heading", { name: "Too slow off the ramp. The water got you." })).toBeVisible();
  await page.waitForTimeout(600); await button(page, /^Roll again/).click(); expect(await screen(page)).toBe("play");
});

test("a held button does not skip the result", async ({ page }) => {
  await open(page); await button(page, /^Roll/).click();
  await page.keyboard.down("Space"); await runToSleep(page); await page.waitForTimeout(700); expect(await screen(page)).toBe("over");
  await page.keyboard.up("Space"); await page.waitForTimeout(100); expect(await screen(page)).toBe("over");
});

test("Copy result puts the score on the clipboard", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page); await button(page, /^Roll/).click(); await runToSleep(page, true); await page.waitForTimeout(600);
  await button(page, /^Copy result/).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Tumblemoon: [\d,]+ points\. Rolled/);
});

test("Tonight's trail is the same for everyone, unmultiplied, and brings back a ghost", async ({ page }) => {
  await open(page); await button(page, /^Tonight/).click();
  const first = await state(page); expect(first.mode).toBe("tonight"); expect(first.multiplier).toBe(1);
  expect(await page.evaluate(() => window.__tumblemoon.ghost)).toBeNull();
  await runToSleep(page, true); await page.waitForTimeout(600);
  const metres = () => page.evaluate(() => window.__tumblemoon.run.stats.metres);
  const reached = await metres();
  await button(page, /^Back to title/).click(); await button(page, /^Tonight/).click();
  expect((await state(page)).seed).toBe(first.seed);
  await crank(page, 600);
  await expect(page.locator(".hud, [class*=hud]").getByText(/\d+ m (ahead|behind)/).first()).toBeVisible();
  // The ghost must repeat the first run exactly, to the last bit.
  const ghostReached = await page.evaluate(() => {
    const s = window.__tumblemoon; const g = s.ghost!; s.setBot(true);
    for (let i = 0; i < 2000 && g.phase === "rolling"; i++) s.advance(60);
    return g.stats.metres;
  });
  expect(ghostReached).toBe(reached);
});

test("Stroll has no dawn and no end", async ({ page }) => {
  await open(page); await button(page, /^Stroll/).click(); expect((await state(page)).mode).toBe("stroll");
  await crank(page, 120 * 120); expect((await state(page)).phase).toBe("rolling"); expect(await screen(page)).toBe("play");
});

test("How to play runs its own demo and closes", async ({ page }) => {
  await open(page); await button(page, /^How to play/).click(); expect(await screen(page)).toBe("howto");
  const demo = page.getByRole("dialog").locator("canvas").first(); await expect(demo).toBeVisible();
  const a = await demo.screenshot(); await page.waitForTimeout(400); expect((await demo.screenshot()).equals(a)).toBe(false);
  await button(page, /^Close/).click(); expect(await screen(page)).toBe("title");
});

test("settings change, persist, and erase asks twice", async ({ page }) => {
  await open(page); await button(page, /^Settings/).click();
  await page.getByRole("slider", { name: /sound/i }).fill("3"); await page.getByRole("slider", { name: /music/i }).fill("0");
  await page.getByRole("radio", { name: "Less" }).check({ force: true });
  await page.getByRole("group", { name: /coach/i }).getByRole("radio", { name: "Off" }).check({ force: true });
  const read = () => page.evaluate(() => window.__tumblemoon.settings);
  expect(await read()).toMatchObject({ sound: 3, music: 0, motion: "less", coach: "off" });
  await page.reload(); await expect.poll(() => screen(page)).toBe("title"); expect(await read()).toMatchObject({ sound: 3, music: 0, motion: "less", coach: "off" });
  await button(page, /^Roll/).click(); await runToSleep(page, true); await page.waitForTimeout(600); await button(page, /^Back to title/).click();
  await button(page, /^Settings/).click(); await button(page, /^Erase progress/).click();
  expect(await page.evaluate(() => window.__tumblemoon.progress.best)).toBeGreaterThan(0);
  await button(page, /^(Yes|Erase everything|Erase it|Really erase)/).click();
  expect(await page.evaluate(() => window.__tumblemoon.progress.best)).toBe(0);
});

test("mute from the title and with M", async ({ page }) => {
  await open(page); await button(page, /mute/i).click(); expect(await page.evaluate(() => window.__tumblemoon.settings.muted)).toBe(true);
  await page.keyboard.press("m"); expect(await page.evaluate(() => window.__tumblemoon.settings.muted)).toBe(false);
});

test("a finished page unlocks an ink that can be worn", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("tumblemoon:progress:v1")) return;
    localStorage.setItem("tumblemoon:progress:v1", JSON.stringify({ version: 1, done: [], totals: {}, best: 0, bestMetres: 0, runs: 0, pelt: "persimmon", taught: false, tonight: null }));
  });
  await open(page);
  await button(page, /^Goals/).click(); await button(page, /Moss/).click();
  await expect(page.getByText("Finish page 1 to unlock Moss.").first()).toBeVisible();
  expect(await page.evaluate(() => window.__tumblemoon.progress.pelt)).toBe("persimmon");
  await page.keyboard.press("Escape");
  await button(page, /^Roll/).click(); await runToSleep(page, true); await page.waitForTimeout(600);
  for (let i = 0; i < 6 && (await page.evaluate(() => window.__tumblemoon.progress.done.length)) < 3; i++) { await button(page, /^Roll again/).click(); await runToSleep(page, true); await page.waitForTimeout(600); }
  await button(page, /^Goals/).click(); await button(page, /Moss/).click();
  expect(await page.evaluate(() => window.__tumblemoon.progress.pelt)).toBe("moss");
});

test("a goal announced mid-run is kept when the run is left early", async ({ page }) => {
  await open(page); await button(page, /^Roll/).click();
  await page.evaluate(() => { const s = window.__tumblemoon; s.freeze(true); s.setBot(true); while (s.run.stats.smooth < 3) s.advance(3); s.advance(40); s.setBot(false); s.freeze(false); });
  await expect(page.getByText("Make 3 smooth landings in one run").first()).toBeVisible();
  await page.keyboard.press("Escape"); await button(page, /^Start over/).click();
  const kept = await page.evaluate(() => window.__tumblemoon.progress);
  expect(kept.done.length).toBeGreaterThan(0); expect(kept.totals.metres).toBeGreaterThan(50); expect(kept.runs).toBe(1);
});

for (const key of ["Space", "Enter"]) test(`${key} still held when the pause button is clicked does not resume`, async ({ page }) => {
  await open(page); await button(page, /^Roll/).click();
  await page.keyboard.down(key); await page.waitForTimeout(80); await button(page, /pause/i).click(); expect(await screen(page)).toBe("paused");
  await page.keyboard.down(key); await page.keyboard.up(key); expect(await screen(page)).toBe("paused");
  await page.keyboard.press(key); expect(await screen(page)).toBe("play");
});

test("pausing works while the pangolin is falling asleep, and the result still comes", async ({ page }) => {
  await open(page); await button(page, /^Roll/).click();
  await page.evaluate(() => { const s = window.__tumblemoon; s.freeze(true); while (s.run.phase === "rolling") s.advance(4); });
  await button(page, /pause/i).click(); expect(await screen(page)).toBe("paused"); await thaw(page); await page.waitForTimeout(300); expect(await screen(page)).toBe("paused");
  await button(page, /^Resume/).click(); await expect.poll(() => screen(page)).toBe("over");
});

test("erasing progress while paused also drops the multiplier in play", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("tumblemoon:progress:v1", JSON.stringify({ version: 1, done: [], totals: {}, best: 5, bestMetres: 1, runs: 3, pelt: "persimmon", taught: true, tonight: null })));
  await open(page); await button(page, /^Roll/).click(); await page.evaluate(() => { window.__tumblemoon.run.multiplier = 3; });
  await page.evaluate(() => { const s = window.__tumblemoon; s.freeze(true); s.setBot(true); while (s.run.stats.smooth < 3) s.advance(3); s.advance(40); s.setBot(false); s.freeze(false); });
  const oldMetres = await page.evaluate(() => window.__tumblemoon.run.stats.metres);
  await page.keyboard.press("Escape"); await button(page, /^Settings/).click(); await button(page, /^Erase progress/).click(); await button(page, /^(Yes|Erase everything|Erase it|Really erase)/).click();
  expect((await state(page)).multiplier).toBe(1);
  await page.keyboard.press("Escape"); expect(await screen(page)).toBe("paused"); expect((await state(page)).tick).toBe(0);
  await button(page, /^Resume/).click(); await expect.poll(async () => (await state(page)).tick).toBeGreaterThan(0);
  await page.keyboard.press("Escape"); await button(page, /^Back to title/).click();
  const after = await page.evaluate(() => window.__tumblemoon.progress);
  expect(after.done).toEqual([]); expect(after.best).toBeLessThan(oldMetres / 4); expect(after.totals.metres ?? 0).toBeLessThan(oldMetres / 4);
});

test("a window resize mid-run keeps the picture filling the screen", async ({ page }) => {
  await open(page); await button(page, /^Roll/).click(); await page.setViewportSize({ width: 700, height: 900 });
  await expect.poll(() => page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>("#world")!, r = c.getBoundingClientRect(), k = Math.min(2, devicePixelRatio);
    return Math.abs(r.width - innerWidth) < 1 && Math.abs(r.height - innerHeight) < 1 && c.width === Math.round(c.clientWidth * k) && c.height === Math.round(c.clientHeight * k); })).toBe(true);
});

test("the stage is always wide on a phone, and a panel scrolls and a slider slides under a finger", async ({ page, isMobile }) => {
  test.skip(!isMobile, "fingers only");
  await open(page);
  const stage = await page.evaluate(() => { const s = document.querySelector<HTMLElement>("#stage")!, r = s.getBoundingClientRect(); return { w: s.clientWidth, h: s.clientHeight, fills: Math.abs(r.width - innerWidth) < 1 && Math.abs(r.height - innerHeight) < 1 && Math.abs(r.left) < 1 && Math.abs(r.top) < 1 }; });
  expect(stage.w).toBeGreaterThan(stage.h); expect(stage.fills).toBe(true);
  const upright = page.viewportSize()!.height > page.viewportSize()!.width;
  // Along and down as someone holding the phone sideways sees them, on the glass as it really is.
  const cdp = await page.context().newCDPSession(page);
  const drag = async (x: number, y: number, along: number, down: number) => {
    const [dx, dy] = upright ? [-down, along] : [along, down];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const middle = async (name: string) => { const b = (await page.locator(name).filter({ visible: true }).first().boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const; };
  await button(page, /^Settings/).click();
  const sound = await page.evaluate(() => window.__tumblemoon.settings.sound);
  // From the middle toward the quiet end, so it cannot stop where it already was.
  await drag(...(await middle(".dial input")), -90, 0);
  await expect.poll(() => page.evaluate(() => window.__tumblemoon.settings.sound)).toBeLessThan(5); expect(sound).toBeGreaterThan(5);
  await page.keyboard.press("Escape"); await button(page, /^Goals/).click();
  await drag(...(await middle(".goals .sheet-body")), 0, -90);
  await expect.poll(() => page.evaluate(() => document.querySelector(".goals .sheet-body")!.scrollTop)).toBeGreaterThan(40);
});

test("no label, notice or panel ever covers the pangolin", async ({ page }) => {
  await open(page); await button(page, /^Roll/).click();
  const covered = () => page.evaluate(() => {
    const s = window.__tumblemoon, stage = document.querySelector<HTMLElement>("#stage")!, b = s.body, sideways = stage.getBoundingClientRect().width !== stage.clientWidth;
    return [...document.querySelectorAll<HTMLElement>(".hud-label, .slip, .hud .corner, .aside .sheet")].filter((el) => {
      const r = el.getBoundingClientRect(); if (r.width === 0) return false;
      const box = sideways ? { left: r.top, right: r.bottom, top: innerWidth - r.right, bottom: innerWidth - r.left } : r;
      return box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top;
    }).map((el) => `${el.className} at tick ${s.run.tick}`);
  });
  await page.evaluate(() => { const s = window.__tumblemoon; s.freeze(true); s.setBot(true); });
  for (let i = 0; i < 90; i++) {
    // The longest notices there are, all the time.
    await page.evaluate((n) => { const s = window.__tumblemoon; s.ui.announce("Water ahead. Hold down the long slope, let go on the ramp.", "water"); if (n % 2) s.ui.announce("Make 3 smooth landings in one run", "goal"); for (let k = 0; k < 12; k++) s.advance(3); }, i);
    expect(await covered()).toEqual([]);
  }
  await page.keyboard.press("Escape"); expect(await screen(page)).toBe("paused"); expect(await covered()).toEqual([]); await page.keyboard.press("Escape");
  await page.evaluate(() => { const s = window.__tumblemoon; s.setBot(false); for (let i = 0; i < 9000 && s.ui.screen !== "over"; i++) s.advance(4); for (let i = 0; i < 100; i++) s.advance(3); });
  expect(await screen(page)).toBe("over"); expect(await covered()).toEqual([]);
});

test("letting go is felt on the very next tick", async ({ page }) => {
  await open(page); await button(page, /^Roll/).click(); await page.evaluate(() => window.__tumblemoon.freeze(true));
  await page.keyboard.down("Space"); await crank(page, 5); expect((await state(page)).holding).toBe(true);
  await page.keyboard.up("Space"); await crank(page, 1); expect((await state(page)).holding).toBe(false);
});

test("learning to land in Stroll is remembered", async ({ page }) => {
  await open(page); await button(page, /^Stroll/).click();
  await page.evaluate(() => { const s = window.__tumblemoon; s.freeze(true); s.setBot(true); while (s.run.stats.smooth < 3) s.advance(4); s.advance(4); });
  expect(await page.evaluate(() => window.__tumblemoon.progress.taught)).toBe(true);
});

test("a trail left early sets no daily best, and a trail where nothing was pressed still has a ghost", async ({ page }) => {
  await open(page); await button(page, /^Tonight/).click(); await crank(page, 900); await thaw(page);
  await page.keyboard.press("Escape"); await button(page, /^Back to title/).click();
  expect(await page.evaluate(() => window.__tumblemoon.progress.tonight)).toBeNull();
  await button(page, /^Tonight/).click(); await runToSleep(page); await page.waitForTimeout(600); await button(page, /^Roll again/).click();
  expect(await page.evaluate(() => window.__tumblemoon.ghost !== null)).toBe(true);
});
