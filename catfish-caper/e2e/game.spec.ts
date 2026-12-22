import { expect, test } from "@playwright/test";

import {
  KEYS,
  SEL,
  STORAGE,
  approachTo,
  boot,
  catTile,
  hold,
  pause,
  press,
  readScene,
  readState,
  screenKind,
  startGame,
  step,
  stepUntilPhase,
  stepUntilScreen,
  tileOf,
  type DebugMaze,
  type DebugWindow,
} from "./helpers";

/**
 * The journeys of SPEC §11's e2e list, on the production build with the
 * debug handle inlined. Keyboard journeys run on desktop; the touch D-pad has
 * its own spec for the mobile project.
 */

test.describe("keyboard journeys", () => {
  test.skip(({ isMobile }) => isMobile, "keyboard journeys run on the desktop project");

  test.beforeEach(async ({ page }) => {
    await boot(page);
  });

  test("boots to the title, opens the menu and starts a game", async ({ page }) => {
    expect(await screenKind(page)).toBe("title");
    await pause(page);
    await press(page, KEYS.start);
    expect((await readScene(page)).screen).toMatchObject({ kind: "title", menu: 0 });
    await press(page, KEYS.start);
    await step(page, 40);
    // A fresh profile hears the story first.
    expect(await screenKind(page)).toBe("story");
    await press(page, KEYS.start);
    expect(await screenKind(page)).toBe("zoneCard");
    await stepUntilScreen(page, "play");
    const state = await readState(page);
    expect(state).toMatchObject({ level: 1, lives: 3, score: 0 });
    await stepUntilPhase(page, "playing");
  });

  test("the cat swims under real key presses", async ({ page }) => {
    await startGame(page);
    const before = await readState(page);
    // The cat starts heading left; a reverse is taken at once (SPEC §3.2).
    await hold(page, KEYS.right, 20);
    const after = await readState(page);
    expect(after.cat.dir).toBe("right");
    expect(after.cat.pos.x).toBeGreaterThan(before.cat.pos.x);
  });

  test("a turn tapped before a junction is buffered and taken there (cornering)", async ({ page }) => {
    await startGame(page);
    const maze = (await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.maze() ?? null)) as DebugMaze;
    const open = (x: number, y: number) => x >= 0 && y >= 0 && x < maze.width && y < maze.height && maze.cells[y * maze.width + x] === "path";
    // A tile in a horizontal corridor whose left neighbour is a junction opening upward.
    let start: { x: number; y: number } | null = null;
    for (let y = 1; y < maze.height - 1 && !start; y++) {
      for (let x = 2; x < maze.width - 1 && !start; x++) {
        if (open(x, y) && open(x + 1, y) && !open(x, y - 1) && open(x - 1, y) && open(x - 1, y - 1)) start = { x, y };
      }
    }
    if (!start) throw new Error("no corridor junction found");
    await page.evaluate((t) => (window as unknown as DebugWindow).__catfishDebug?.cheat.placeCat(t, "left"), start);
    await step(page, 2);
    await page.keyboard.down(KEYS.up);
    await page.keyboard.up(KEYS.up); // a tap, released long before the junction
    await step(page, 16);
    const after = await readState(page);
    expect(after.cat.dir).toBe("up");
    expect(after.cat.pos.y).toBeLessThan(start.y * 480 + 240);
  });

  test("a sub-tick tap is not lost", async ({ page }) => {
    await startGame(page);
    await page.keyboard.down(KEYS.right);
    await page.keyboard.up(KEYS.right);
    await step(page, 1);
    expect((await readState(page)).cat.dir).toBe("right");
  });

  test("eating catnip dazes the sharks, and a dazed shark can be eaten", async ({ page }) => {
    await startGame(page);
    const maze = (await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.maze() ?? null)) as DebugMaze;
    const catnip = tileOf(maze, maze.catnipTiles[0] as number);
    const { from, dir } = approachTo(maze, catnip);
    await page.evaluate(({ from, dir }) => (window as unknown as DebugWindow).__catfishDebug?.cheat.placeCat(from, dir), { from, dir });
    await hold(page, KEYS[dir], 12);
    const dazed = await readState(page);
    expect(dazed.daze.ticksLeft).toBeGreaterThan(0);
    expect(dazed.score).toBeGreaterThanOrEqual(50);

    const scoreBefore = dazed.score;
    const at = catTile(dazed);
    await page.evaluate((at) => (window as unknown as DebugWindow).__catfishDebug?.cheat.placeShark("hunter", at), at);
    await step(page, 2);
    const after = await readState(page);
    expect(after.sharks[0]?.status).toBe("returning");
    expect(after.score).toBeGreaterThanOrEqual(scoreBefore + 100);
  });

  test("a shark that catches the cat costs a life", async ({ page }) => {
    await startGame(page);
    const state = await readState(page);
    await page.evaluate((at) => (window as unknown as DebugWindow).__catfishDebug?.cheat.placeShark("hunter", at), catTile(state));
    await step(page, 2);
    expect((await readState(page)).phase).toBe("caught");
    await stepUntilPhase(page, "ready", 300);
    expect((await readState(page)).lives).toBe(2);
    await expect(page.locator(SEL.announcer)).toContainText("Caught!");
  });

  test("clearing the level reaches the next zone card", async ({ page }) => {
    await startGame(page);
    await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.cheat.clearFood(0));
    await step(page, 2);
    expect((await readState(page)).phase).toBe("cleared");
    await stepUntilScreen(page, "zoneCard", 600);
    expect((await readScene(page)).screen).toMatchObject({ kind: "zoneCard", level: 2 });
    await stepUntilScreen(page, "play");
    expect((await readState(page)).level).toBe(2);
  });

  test("losing focus pauses the game, and it does not resume by itself", async ({ page }) => {
    await startGame(page);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await step(page, 1);
    expect((await readScene(page)).screen).toMatchObject({ kind: "play", pause: 0 });
    const frozenAt = (await readState(page)).cat.pos;
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await step(page, 60);
    expect((await readState(page)).cat.pos).toEqual(frozenAt);
    await press(page, KEYS.start);
    expect((await readScene(page)).screen).toMatchObject({ pause: null });
  });

  test("game over leads to name entry, and the high score survives a reload", async ({ page }) => {
    await startGame(page);
    await page.evaluate(() => {
      (window as unknown as DebugWindow).__catfishDebug?.cheat.setLives(1);
      (window as unknown as DebugWindow).__catfishDebug?.cheat.setScore(25_000);
    });
    const state = await readState(page);
    await page.evaluate((at) => (window as unknown as DebugWindow).__catfishDebug?.cheat.placeShark("hunter", at), catTile(state));
    await stepUntilPhase(page, "over", 400);
    await step(page, 40);
    await press(page, KEYS.a); // reveal the GAME OVER box
    await press(page, KEYS.a); // continue
    await stepUntilScreen(page, "nameEntry", 300);
    await press(page, KEYS.a); // "A"
    await press(page, KEYS.right);
    await press(page, KEYS.a); // "B"
    await press(page, KEYS.start); // done
    expect((await readScene(page)).screen).toMatchObject({ kind: "highScores", highlight: 0 });

    await page.reload();
    await page.locator(SEL.ready).waitFor();
    const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]"), STORAGE.scores);
    expect(stored[0]).toMatchObject({ name: "AB", score: 25_000, level: 1 });
  });

  test("options change at once and persist across a reload", async ({ page }) => {
    await pause(page);
    await press(page, KEYS.start); // menu
    await press(page, KEYS.up); // wraps to OPTIONS
    await press(page, KEYS.start);
    expect(await screenKind(page)).toBe("options");
    await press(page, KEYS.right); // SFX 7 → 8
    for (let i = 0; i < 4; i++) await press(page, KEYS.down); // SPEED
    await press(page, KEYS.right); // 100 → 85
    await page.reload();
    await page.locator(SEL.ready).waitFor();
    const settings = await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.settings());
    expect(settings).toMatchObject({ sfxVolume: 8, speed: 85 });
  });

  test("the Field Guide turns pages with the arrow keys and with a tap on its arrows", async ({ page }) => {
    await pause(page);
    await press(page, KEYS.start); // menu
    await press(page, KEYS.down); // FIELD GUIDE
    await press(page, KEYS.a);
    expect((await readScene(page)).screen).toMatchObject({ kind: "guide", page: 0 });
    await press(page, KEYS.right);
    expect((await readScene(page)).screen).toMatchObject({ kind: "guide", page: 1 });
    // The ◀ drawn left of the page counter.
    await page.evaluate(() => (window as unknown as DebugWindow).__catfishDebug?.tap(52, 172));
    await step(page, 1);
    expect((await readScene(page)).screen).toMatchObject({ kind: "guide", page: 0 });
    await press(page, KEYS.b);
    expect((await readScene(page)).screen).toMatchObject({ kind: "title", menu: 1 });
  });

  test("the title plays the attract demo after 20 s idle, and a key ends it", async ({ page }) => {
    await pause(page);
    await step(page, 20 * 60 + 5);
    expect((await readScene(page)).screen).toMatchObject({ kind: "title", attract: expect.any(Number) });
    await press(page, KEYS.b);
    expect((await readScene(page)).screen).toMatchObject({ kind: "title", attract: null });
  });
});
