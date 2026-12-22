/**
 * The scene machine walks every edge of SPEC §7 (SPEC §11 "Game and input").
 *
 * Each test drives the pure reducer with the actions the runner would send —
 * intents, ticks, engine events — and checks the screen it lands on and the
 * commands it asks the runner to run. Nothing here touches an engine.
 */
import { describe, expect, it } from "vitest";

import type { GameEvent } from "@/engine";
import { DEFAULT_SETTINGS, type Settings } from "@/ports/settings";
import { NAME_GRID } from "@/render/scene";
import { FAKE_CONTENT } from "@/test-support/fakes";

import {
  ATTRACT_IDLE_TICKS,
  ATTRACT_MAX_TICKS,
  CLEAR_AUTO_TICKS,
  CLEAR_FLASH_TICKS,
  INITIAL_SCENE,
  OPTION_ROWS,
  OVER_AUTO_TICKS,
  OVER_HOLD_TICKS,
  TRANSITION_TICKS,
  ZONE_CARD_TICKS,
  adjustOption,
  attractRuns,
  gameRuns,
  inputDrivesGame,
  reduceScene,
  sceneView,
  type SceneAction,
  type SceneCommand,
  type SceneEnv,
  type SceneIntent,
  type SceneState,
  type Screen,
} from "./scenes";

function env(over: Partial<Settings> = {}, extra: Partial<SceneEnv> = {}): SceneEnv {
  return {
    settings: { ...DEFAULT_SETTINGS, ...over },
    content: FAKE_CONTENT,
    reduceEffects: false,
    qualifies: (score) => score >= 1000,
    ...extra,
  };
}

/** Runs actions in order, collecting every command. */
function run(scene: SceneState, actions: readonly SceneAction[], e: SceneEnv = env()) {
  const commands: SceneCommand[] = [];
  let s = scene;
  for (const action of actions) {
    const r = reduceScene(s, action, e);
    s = r.scene;
    commands.push(...r.commands);
  }
  return { scene: s, commands };
}

const press = (intent: SceneIntent): SceneAction => ({ type: "intent", intent });
const A = press({ kind: "a" });
const B = press({ kind: "b" });
const START = press({ kind: "start" });
const UP = press({ kind: "dir", dir: "up" });
const DOWN = press({ kind: "dir", dir: "down" });
const LEFT = press({ kind: "dir", dir: "left" });
const RIGHT = press({ kind: "dir", dir: "right" });
const TICK: SceneAction = { type: "tick" };
const ticks = (n: number): SceneAction[] => Array.from({ length: n }, () => TICK);
const events = (...list: GameEvent[]): SceneAction => ({ type: "events", source: "game", events: list });

function at(screen: Screen, frame = 0): SceneState {
  return { frame, screen, transition: null };
}

const types = (commands: readonly SceneCommand[]) => commands.map((c) => c.type);
const PLAY: Screen = { kind: "play", level: 1, pause: null, clear: null, over: null };

describe("title and main menu (SPEC §7.1)", () => {
  it("opens the main menu on A, on START and on a tap, and closes it on B", () => {
    for (const open of [A, START, press({ kind: "tap", target: { kind: "advance" } })]) {
      const { scene, commands } = run(INITIAL_SCENE, [open]);
      expect(scene.screen).toMatchObject({ kind: "title", menu: 0 });
      expect(commands).toContainEqual({ type: "ui", sound: "select" });
    }
    const closed = run(INITIAL_SCENE, [A, B]).scene;
    expect(closed.screen).toMatchObject({ kind: "title", menu: null });
  });

  it("moves the menu cursor with up and down, wrapping at both ends", () => {
    expect(run(INITIAL_SCENE, [A, UP]).scene.screen).toMatchObject({ menu: 3 });
    expect(run(INITIAL_SCENE, [A, DOWN, DOWN, DOWN, DOWN]).scene.screen).toMatchObject({ menu: 0 });
  });

  it("opens the Field Guide, the high scores and the options from the menu", () => {
    expect(run(INITIAL_SCENE, [A, DOWN, A]).scene.screen).toMatchObject({ kind: "guide", page: 0, box: 0 });
    expect(run(INITIAL_SCENE, [A, DOWN, DOWN, A]).scene.screen).toMatchObject({
      kind: "highScores",
      from: "menu",
      highlight: null,
    });
    expect(run(INITIAL_SCENE, [A, UP, A]).scene.screen).toMatchObject({ kind: "options", back: null, index: 0 });
  });

  it("activates the item a tap lands on", () => {
    const tap = press({ kind: "tap", target: { kind: "menuItem", index: 2 } });
    expect(run(INITIAL_SCENE, [A, tap]).scene.screen).toMatchObject({ kind: "highScores" });
  });

  it("refuses the Field Guide when there are no pages", () => {
    const empty = env({}, { content: { ...FAKE_CONTENT, guidePages: [] } });
    const { scene, commands } = run(INITIAL_SCENE, [A, DOWN, A], empty);
    expect(scene.screen).toMatchObject({ kind: "title", menu: 1 });
    expect(commands).toContainEqual({ type: "ui", sound: "deny" });
  });
});

describe("attract mode (SPEC §7.1)", () => {
  it("starts the demo after 20 s idle on the title, and not a tick before", () => {
    const before = run(INITIAL_SCENE, ticks(ATTRACT_IDLE_TICKS - 1));
    expect(before.scene.screen).toMatchObject({ kind: "title", attract: null });
    const after = run(before.scene, [TICK]);
    expect(after.scene.screen).toMatchObject({ kind: "title", attract: 0, menu: null });
    expect(after.commands).toEqual([{ type: "startAttract" }]);
    expect(attractRuns(after.scene)).toBe(true);
  });

  it("counts idle time with the menu open too, and any press resets the count", () => {
    const nearly = run(INITIAL_SCENE, [A, ...ticks(ATTRACT_IDLE_TICKS - 5), DOWN, ...ticks(10)]);
    expect(nearly.scene.screen).toMatchObject({ attract: null });
    expect(run(INITIAL_SCENE, [A, ...ticks(ATTRACT_IDLE_TICKS)]).scene.screen).toMatchObject({ attract: 0 });
  });

  it("returns to the title on any input, spending the press", () => {
    const demo = at({ kind: "title", menu: null, idle: 0, attract: 50 });
    for (const any of [A, B, START, LEFT, press({ kind: "tap", target: null })]) {
      const { scene, commands } = run(demo, [any]);
      expect(scene.screen).toEqual({ kind: "title", menu: null, idle: 0, attract: null });
      expect(commands).toEqual([{ type: "stopAttract" }]);
    }
  });

  it("returns to the title when the demo's game ends or runs too long", () => {
    const demo = at({ kind: "title", menu: null, idle: 0, attract: 0 });
    const over: SceneAction = { type: "events", source: "attract", events: [{ type: "gameOver", score: 10 }] };
    expect(types(run(demo, [over]).commands)).toEqual(["stopAttract"]);
    const cleared: SceneAction = { type: "events", source: "attract", events: [{ type: "levelCleared", level: 1, bonus: 800 }] };
    expect(run(demo, [cleared]).scene.screen).toMatchObject({ attract: null });
    const long = run(demo, ticks(ATTRACT_MAX_TICKS));
    expect(long.scene.screen).toMatchObject({ kind: "title", attract: null });
    expect(types(long.commands)).toEqual(["stopAttract"]);
  });

  it("ignores the live game's events and the demo's ordinary ones", () => {
    const demo = at({ kind: "title", menu: null, idle: 0, attract: 5 });
    const crumb: SceneAction = {
      type: "events",
      source: "attract",
      events: [{ type: "crumbEaten", tile: { x: 1, y: 1 }, eatenThisLevel: 1 }],
    };
    expect(run(demo, [crumb, events({ type: "gameOver", score: 1 })]).scene).toEqual(demo);
  });
});

describe("new game, story and zone card (SPEC §7.2, §7.3)", () => {
  it("tells the story on the first NEW GAME, behind a bubbles transition that saves seenStory at the swap", () => {
    const opened = run(INITIAL_SCENE, [A, A]);
    expect(opened.scene.transition).toMatchObject({ kind: "bubbles", tick: 0 });
    expect(opened.scene.screen.kind).toBe("title");
    expect(types(opened.commands)).not.toContain("saveSettings");

    const swapped = run(opened.scene, ticks(TRANSITION_TICKS / 2));
    expect(swapped.scene.screen).toMatchObject({ kind: "story", page: 0 });
    expect(swapped.commands).toContainEqual({ type: "saveSettings", patch: { seenStory: true } });

    const done = run(swapped.scene, ticks(TRANSITION_TICKS / 2));
    expect(done.scene.transition).toBeNull();
    expect(types(done.commands)).not.toContain("saveSettings");
  });

  it("skips the story once it has been seen, and creates the game only at the swap", () => {
    const e = env({ seenStory: true });
    const opened = run(INITIAL_SCENE, [A, A], e);
    expect(types(opened.commands)).not.toContain("newGame");
    const swapped = run(opened.scene, ticks(TRANSITION_TICKS / 2), e);
    expect(swapped.scene.screen).toMatchObject({ kind: "zoneCard", level: 1, zone: "shallows", mazeName: "MAZE 1" });
    expect(types(swapped.commands)).toContain("newGame");
    expect(swapped.commands).toContainEqual({ type: "announce", text: "SHALLOWS, MAZE 1. Level 1." });
  });

  it("skips the story when the content has none", () => {
    const e = env({}, { content: { ...FAKE_CONTENT, storyPages: [] } });
    const r = run(INITIAL_SCENE, [A, A, ...ticks(TRANSITION_TICKS)], e);
    expect(r.scene.screen.kind).toBe("zoneCard");
  });

  it("types the story out, A reveals the rest, A again turns the page, and the last page leads to the zone card", () => {
    const story = at({ kind: "story", page: 0, type: { t: 0, full: false } });
    const typing = sceneView(run(story, ticks(6)).scene, viewData());
    expect(typing.scene).toMatchObject({ kind: "story", dialog: { shown: 3, more: false } });

    const revealed = run(story, [A]);
    expect(revealed.scene.screen).toMatchObject({ kind: "story", page: 0, type: { full: true } });
    expect(sceneView(revealed.scene, viewData()).scene).toMatchObject({ dialog: { more: true } });

    const page2 = run(revealed.scene, [A]);
    expect(page2.scene.screen).toMatchObject({ kind: "story", page: 1 });

    const end = run(page2.scene, [A, A]);
    expect(end.scene.screen).toMatchObject({ kind: "zoneCard", level: 1 });
    expect(types(end.commands)).toContain("newGame");
  });

  it("skips the whole story on START or B", () => {
    const story = at({ kind: "story", page: 0, type: { t: 0, full: false } });
    for (const skip of [START, B]) {
      const r = run(story, [skip]);
      expect(r.scene.screen.kind).toBe("zoneCard");
      expect(types(r.commands)).toContain("newGame");
    }
  });

  it("closes the zone card after 1.5 s with a tide wipe into play", () => {
    const card = at({ kind: "zoneCard", level: 3, zone: "kelp", mazeName: "MAZE 3", ticks: 0 });
    const shown = run(card, ticks(ZONE_CARD_TICKS - 1));
    expect(shown.scene.transition).toBeNull();
    const wiping = run(shown.scene, [TICK]);
    expect(wiping.scene.transition).toMatchObject({ kind: "wipe" });
    const playing = run(wiping.scene, ticks(TRANSITION_TICKS / 2));
    expect(playing.scene.screen).toEqual({ kind: "play", level: 3, pause: null, clear: null, over: null });
    expect(gameRuns(playing.scene)).toBe(true);
  });

  it("lets A or START skip the zone card", () => {
    const card = at({ kind: "zoneCard", level: 1, zone: "shallows", mazeName: "M", ticks: 0 });
    expect(run(card, [A]).scene.transition).toMatchObject({ kind: "wipe" });
    expect(run(card, [START]).scene.transition).toMatchObject({ kind: "wipe" });
  });

  it("ignores every press while a transition is running", () => {
    const opened = run(INITIAL_SCENE, [A, A]).scene;
    expect(run(opened, [B, START, DOWN]).scene).toEqual(opened);
  });
});

describe("play and pause (SPEC §7.4)", () => {
  it("hands direction and A to the engine only while playing unpaused", () => {
    expect(inputDrivesGame(at(PLAY))).toBe(true);
    expect(inputDrivesGame(at({ ...PLAY, pause: 0 }))).toBe(false);
    expect(gameRuns(at({ ...PLAY, pause: 0 }))).toBe(false);
  });

  it("opens pause on START, with RESUME, OPTIONS and QUIT", () => {
    const { scene, commands } = run(at(PLAY), [START]);
    expect(scene.screen).toMatchObject({ kind: "play", pause: 0 });
    expect(commands).toContainEqual({ type: "ui", sound: "pause" });
    const view = sceneView(scene, viewData());
    expect(view.scene).toMatchObject({
      kind: "play",
      overlay: { kind: "pause", menu: { title: "PAUSED", index: 0 } },
    });
    if (view.scene.kind === "play" && view.scene.overlay?.kind === "pause") {
      expect(view.scene.overlay.menu.items.map((i) => i.label)).toEqual(["RESUME", "OPTIONS", "QUIT"]);
    }
  });

  it("resumes on RESUME, on START and on B", () => {
    const paused = at({ ...PLAY, pause: 0 });
    for (const resume of [A, START, B]) {
      expect(run(paused, [resume]).scene.screen).toMatchObject({ pause: null });
    }
  });

  it("goes to options from pause and comes back to the pause menu on OPTIONS", () => {
    const toOptions = run(at({ ...PLAY, level: 4, pause: 0 }), [DOWN, A]).scene;
    expect(toOptions.screen).toMatchObject({ kind: "options", back: { kind: "play", level: 4, pause: 1 } });
    const back = run(toOptions, [B]).scene;
    expect(back.screen).toMatchObject({ kind: "play", level: 4, pause: 1 });
  });

  it("quits to the title behind bubbles, ending the game at the swap", () => {
    const quitting = run(at({ ...PLAY, pause: 2 }), [A]);
    expect(types(quitting.commands)).not.toContain("endGame");
    const done = run(quitting.scene, ticks(TRANSITION_TICKS / 2));
    expect(done.scene.screen).toMatchObject({ kind: "title", menu: null });
    expect(types(done.commands)).toContain("endGame");
  });

  it("pauses when focus is lost, and only in live play", () => {
    expect(run(at(PLAY), [{ type: "blur" }]).scene.screen).toMatchObject({ pause: 0 });
    const paused = at({ ...PLAY, pause: 2 });
    expect(run(paused, [{ type: "blur" }]).scene).toEqual(paused);
    expect(run(INITIAL_SCENE, [{ type: "blur" }]).scene).toEqual(INITIAL_SCENE);
  });

  it("never resumes on its own: ticks leave the pause menu where it is", () => {
    expect(run(at({ ...PLAY, pause: 0 }), ticks(600)).scene.screen).toMatchObject({ pause: 0 });
  });
});

describe("level clear (SPEC §7.4, §8.6)", () => {
  const cleared = run(at(PLAY), [events({ type: "levelCleared", level: 1, bonus: 800 })]).scene;

  it("flashes first, ignoring presses, and keeps the game stepping so the flash animates", () => {
    expect(cleared.screen).toMatchObject({ clear: { ticks: 0, line: 0 } });
    expect(gameRuns(cleared)).toBe(true);
    expect(inputDrivesGame(cleared)).toBe(false);
    expect(run(cleared, [A, START]).scene).toEqual(cleared);
    expect(sceneView(cleared, viewData()).scene).toMatchObject({ kind: "play", overlay: null });
  });

  it("then shows a clear line, which A reveals and then continues to the next zone card behind a flash", () => {
    const boxed = run(cleared, ticks(CLEAR_FLASH_TICKS)).scene;
    expect(sceneView(boxed, viewData()).scene).toMatchObject({
      overlay: { kind: "dialog", dialog: { lines: ["WELL SWUM!"] } },
    });
    const revealed = run(boxed, [A]).scene;
    expect(revealed.screen).toMatchObject({ clear: { full: true } });
    const leaving = run(revealed, [A]);
    expect(leaving.scene.transition).toMatchObject({ kind: "flash" });
    const card = run(leaving.scene, ticks(TRANSITION_TICKS / 2));
    expect(card.scene.screen).toMatchObject({ kind: "zoneCard", level: 2 });
    expect(types(card.commands)).toEqual(expect.arrayContaining(["advanceLevel", "announce"]));
  });

  it("continues on its own 3 s after the box opens", () => {
    const r = run(cleared, ticks(CLEAR_FLASH_TICKS + CLEAR_AUTO_TICKS));
    expect(r.scene.transition).toMatchObject({ kind: "flash" });
  });

  it("picks the clear line by level, cycling", () => {
    const second = run(at(PLAY), [events({ type: "levelCleared", level: 2, bonus: 800 })]).scene;
    expect(second.screen).toMatchObject({ clear: { line: 1 } });
    const third = run(at(PLAY), [events({ type: "levelCleared", level: 3, bonus: 800 })]).scene;
    expect(third.screen).toMatchObject({ clear: { line: 0 } });
  });
});

describe("game over, name entry and high scores (SPEC §7.4–7.6)", () => {
  const over = (score: number) => run(at({ ...PLAY, level: 3 }), [events({ type: "gameOver", score })]).scene;

  it("shows a GAME OVER box that a mashed A cannot skip at once", () => {
    const s = over(5000);
    expect(sceneView(s, viewData()).scene).toMatchObject({
      overlay: { kind: "dialog", dialog: { lines: ["GAME OVER", "SCORE 5000"] } },
    });
    expect(run(s, [A]).scene).toEqual(s);
  });

  it("goes to name entry when the score qualifies, ending the game at the swap", () => {
    const ready = run(over(5000), ticks(OVER_HOLD_TICKS)).scene;
    const reveal = run(ready, [A]).scene;
    const leaving = run(reveal, [A]);
    expect(leaving.scene.transition).toMatchObject({ kind: "bubbles" });
    const named = run(leaving.scene, ticks(TRANSITION_TICKS / 2));
    expect(named.scene.screen).toEqual({ kind: "nameEntry", score: 5000, level: 3, name: "", col: 0, row: 0 });
    expect(types(named.commands)).toContain("endGame");
  });

  it("goes straight to the high scores when it does not, and on its own after a while", () => {
    const r = run(over(10), ticks(OVER_AUTO_TICKS + TRANSITION_TICKS / 2));
    expect(r.scene.screen).toEqual({ kind: "highScores", highlight: null, from: "game" });
    expect(types(r.commands)).toContain("endGame");
  });

  const entry = at({ kind: "nameEntry", score: 5000, level: 3, name: "", col: 0, row: 0 });

  it("moves the fish cursor over the grid, wrapping on every side", () => {
    expect(run(entry, [LEFT]).scene.screen).toMatchObject({ col: NAME_GRID[0]!.length - 1, row: 0 });
    expect(run(entry, [UP]).scene.screen).toMatchObject({ col: 0, row: NAME_GRID.length - 1 });
    expect(run(entry, [RIGHT, DOWN]).scene.screen).toMatchObject({ col: 1, row: 1 });
  });

  it("types with A, deletes with B and with DEL, and stops at six characters", () => {
    const typed = run(entry, [A, RIGHT, A]).scene;
    expect(typed.screen).toMatchObject({ name: "AB" });
    expect(run(typed, [B]).scene.screen).toMatchObject({ name: "A" });
    const delCell = { kind: "nameCell", col: 7, row: 4 } as const;
    expect(run(typed, [press({ kind: "tap", target: delCell })]).scene.screen).toMatchObject({ name: "A" });

    const full = run(entry, ticks(0).concat([A, A, A, A, A, A])).scene;
    expect(full.screen).toMatchObject({ name: "AAAAAA" });
    const refused = run(full, [A]);
    expect(refused.scene.screen).toMatchObject({ name: "AAAAAA", col: 8, row: 4 });
    expect(refused.commands).toContainEqual({ type: "ui", sound: "deny" });
  });

  it("records the name on END or START, and an empty name becomes TIDBIT", () => {
    const typed = run(entry, [A]).scene;
    const viaStart = run(typed, [START]);
    expect(viaStart.scene.screen).toEqual({ kind: "highScores", highlight: null, from: "game" });
    expect(viaStart.commands).toContainEqual({ type: "recordScore", name: "A", score: 5000, level: 3 });

    const endTap = press({ kind: "tap", target: { kind: "nameCell", col: 8, row: 4 } });
    expect(run(entry, [endTap]).commands).toContainEqual({ type: "recordScore", name: "TIDBIT", score: 5000, level: 3 });
  });

  it("blinks the new row once the runner says where it landed", () => {
    const table = at({ kind: "highScores", highlight: null, from: "game" });
    expect(run(table, [{ type: "scoreRecorded", rank: 4 }]).scene.screen).toMatchObject({ highlight: 4 });
    expect(run(table, [{ type: "scoreRecorded", rank: -1 }]).scene.screen).toMatchObject({ highlight: null });
  });

  it("returns from the high scores to the title on A or B: to the menu if it came from there", () => {
    const fromGame = at({ kind: "highScores", highlight: 2, from: "game" });
    expect(run(fromGame, [A]).scene.screen).toMatchObject({ kind: "title", menu: null });
    const fromMenu = at({ kind: "highScores", highlight: null, from: "menu" });
    expect(run(fromMenu, [B]).scene.screen).toMatchObject({ kind: "title", menu: 2 });
  });
});

describe("Field Guide (SPEC §7.7)", () => {
  const guide = at({ kind: "guide", page: 0, box: 0, type: { t: 0, full: false } });

  it("turns pages with left and right, clamped at the ends", () => {
    expect(run(guide, [RIGHT]).scene.screen).toMatchObject({ page: 1, box: 0 });
    expect(run(guide, [LEFT]).scene).toEqual(guide);
    expect(run(guide, [RIGHT, RIGHT]).scene.screen).toMatchObject({ page: 1 });
  });

  it("turns pages when the drawn page arrows are tapped", () => {
    const arrow = (delta: -1 | 1) => press({ kind: "tap", target: { kind: "menuAdjust", index: 0, delta } });
    expect(run(guide, [arrow(1)]).scene.screen).toMatchObject({ page: 1, box: 0 });
    expect(run(guide, [arrow(1), arrow(-1)]).scene.screen).toMatchObject({ page: 0, box: 0 });
    expect(run(guide, [arrow(-1)]).scene).toEqual(guide);
  });

  it("steps through a page's boxes with A, then on to the next page, then back to the menu", () => {
    const s1 = run(guide, [A]).scene; // reveal
    const s2 = run(s1, [A]).scene; // box 2
    expect(s2.screen).toMatchObject({ page: 0, box: 1 });
    const s3 = run(s2, [A, A]).scene; // reveal, next page
    expect(s3.screen).toMatchObject({ page: 1, box: 0 });
    const s4 = run(s3, [A, A]).scene; // reveal, done
    expect(s4.screen).toMatchObject({ kind: "title", menu: 1 });
  });

  it("returns to the menu on B", () => {
    expect(run(guide, [B]).scene.screen).toMatchObject({ kind: "title", menu: 1 });
  });

  it("shows the subject, the page count and whether more follows", () => {
    expect(sceneView(run(guide, [A]).scene, viewData()).scene).toMatchObject({
      kind: "guide",
      subject: "cat",
      pages: 2,
      dialog: { lines: ["THIS IS YOU."], more: true },
    });
  });
});

describe("options (SPEC §7.8)", () => {
  const options = at({ kind: "options", index: 0, confirm: "none", back: null });

  it("lists every row with its current value", () => {
    const view = sceneView(options, viewData());
    expect(view.scene.kind).toBe("options");
    if (view.scene.kind !== "options") return;
    expect(view.scene.menu.items.map((i) => [i.label, i.value ?? null])).toEqual([
      ["SFX", "7"],
      ["MUSIC", "5"],
      ["TOUCH", "DPAD"],
      ["EFFECTS", "AUTO"],
      ["SPEED", "100%"],
      ["VIBRATE", "ON"],
      ["RESET SCORES", null],
      ["BACK", null],
    ]);
  });

  it("changes each row with left and right, saving at once", () => {
    const s = DEFAULT_SETTINGS;
    expect(adjustOption("sfx", s, 1)).toEqual({ sfxVolume: 8 });
    expect(adjustOption("sfx", { ...s, sfxVolume: 10 }, 1)).toBeNull();
    expect(adjustOption("music", { ...s, musicVolume: 0 }, -1)).toBeNull();
    expect(adjustOption("music", s, -1)).toEqual({ musicVolume: 4 });
    expect(adjustOption("touch", s, 1)).toEqual({ touch: "swipe" });
    expect(adjustOption("effects", s, 1)).toEqual({ reduceEffects: "off" });
    expect(adjustOption("effects", s, -1)).toEqual({ reduceEffects: "on" });
    expect(adjustOption("speed", s, 1)).toEqual({ speed: 85 });
    expect(adjustOption("speed", { ...s, speed: 70 }, 1)).toEqual({ speed: 100 });
    expect(adjustOption("vibrate", s, -1)).toEqual({ haptics: false });

    expect(run(options, [RIGHT]).commands).toContainEqual({ type: "saveSettings", patch: { sfxVolume: 8 } });
    const atSpeed = at({ kind: "options", index: OPTION_ROWS.indexOf("speed"), confirm: "none", back: null });
    expect(run(atSpeed, [LEFT]).commands).toContainEqual({ type: "saveSettings", patch: { speed: 70 } });
    expect(run(atSpeed, [A]).commands).toContainEqual({ type: "saveSettings", patch: { speed: 85 } });
  });

  it("adjusts the row whose arrow a tap lands on", () => {
    const tap = press({ kind: "tap", target: { kind: "menuAdjust", index: 1, delta: -1 } });
    const r = run(options, [tap]);
    expect(r.scene.screen).toMatchObject({ index: 1 });
    expect(r.commands).toContainEqual({ type: "saveSettings", patch: { musicVolume: 4 } });
  });

  it("asks before resetting the scores, and moving away cancels the question", () => {
    const reset = at({ kind: "options", index: OPTION_ROWS.indexOf("reset"), confirm: "none", back: null });
    const armed = run(reset, [A]);
    expect(armed.scene.screen).toMatchObject({ confirm: "armed" });
    expect(types(armed.commands)).not.toContain("resetScores");
    const asked = sceneView(armed.scene, viewData()).scene;
    if (asked.kind === "options") expect(asked.menu.items[6]).toMatchObject({ value: "SURE?" });

    const done = run(armed.scene, [A]);
    expect(types(done.commands)).toContain("resetScores");
    expect(done.scene.screen).toMatchObject({ confirm: "done" });
    expect(types(run(done.scene, [A]).commands)).not.toContain("resetScores");

    const cancelled = run(armed.scene, [DOWN, UP]).scene;
    expect(cancelled.screen).toMatchObject({ confirm: "none" });
  });

  it("goes back to the title menu on BACK, B or START", () => {
    const back = at({ kind: "options", index: OPTION_ROWS.indexOf("back"), confirm: "none", back: null });
    for (const leave of [[back, A], [options, B], [options, START]] as const) {
      expect(run(leave[0], [leave[1]]).scene.screen).toMatchObject({ kind: "title", menu: 3 });
    }
  });
});

describe("the frame view", () => {
  it("passes the transition through with t running 0 to 1", () => {
    const opened = run(INITIAL_SCENE, [A, A, ...ticks(15)]).scene;
    expect(sceneView(opened, viewData()).transition).toEqual({ kind: "bubbles", t: 0.5 });
  });

  it("tells the renderer whether effects are reduced on every screen", () => {
    expect(sceneView(INITIAL_SCENE, { ...viewData(), reduceEffects: true }).reduceEffects).toBe(true);
    expect(sceneView(INITIAL_SCENE, viewData()).reduceEffects).toBe(false);
  });

  it("shows text boxes whole when effects are reduced (SPEC §8.7)", () => {
    const story = at({ kind: "story", page: 0, type: { t: 0, full: false } });
    const view = sceneView(story, { ...viewData(), reduceEffects: true });
    expect(view.scene).toMatchObject({ dialog: { shown: "ONCE UPON A TIDEA CAT GREW A TAIL.".length } });
    // …and A then turns the page at once instead of revealing.
    const r = run(story, [A], env({}, { reduceEffects: true }));
    expect(r.scene.screen).toMatchObject({ page: 1 });
  });

  it("hands the attract view to the title only while the demo runs", () => {
    const fakePlay = {} as never;
    const data = { ...viewData(), attract: fakePlay };
    expect(sceneView(INITIAL_SCENE, data).scene).toMatchObject({ kind: "title", attract: null });
    const demo = at({ kind: "title", menu: null, idle: 0, attract: 3 });
    expect(sceneView(demo, data).scene).toMatchObject({ kind: "title", attract: fakePlay });
  });

  it("emits a typewriter blip every few ticks while text is appearing, and none once it is out", () => {
    const story = at({ kind: "story", page: 0, type: { t: 0, full: false } });
    const typing = run(story, ticks(12));
    expect(typing.commands.filter((c) => c.type === "ui").length).toBe(3);
    const full = at({ kind: "story", page: 0, type: { t: 0, full: true } });
    expect(run(full, ticks(12)).commands).toEqual([]);
  });

  it("advances the free-running frame clock every tick", () => {
    expect(run(INITIAL_SCENE, ticks(7)).scene.frame).toBe(7);
  });
});

function viewData() {
  return {
    play: {} as never,
    attract: null,
    settings: DEFAULT_SETTINGS,
    highScores: [],
    content: FAKE_CONTENT,
    reduceEffects: false,
  };
}
