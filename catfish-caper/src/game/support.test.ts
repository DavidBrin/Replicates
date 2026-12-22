/**
 * The runner's small helpers: effects (SPEC §8.6), the announcer (§2), the
 * debug cheats and the debug handle's build-time gate (§11).
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { parseMaze, tileCentre } from "@/engine";
import { FIXTURE_MAZE } from "@/engine/testing/fixtures";
import { createFakeAudio, createFakeEngine, createFakeInput, createMemoryHighScores, createMemorySettings, FAKE_CONTENT, fakeState } from "@/test-support/fakes";

import { announcementFor, createAnnouncer } from "./announcer";
import { clearFood, daze, placeCat, placeShark, setLives, setScore } from "./cheats";
import { installDebug } from "./debug";
import { catfishDebugEnabled } from "./debugFlag";
import { EFFECT_TICKS, MAX_EFFECTS, ageEffects, effectsFor, stepEffects } from "./effects";
import { createRunner } from "./runner";

const maze = parseMaze(FIXTURE_MAZE);

describe("effects (SPEC §8.6)", () => {
  const state = fakeState();

  it("spawns the effect each event calls for", () => {
    const at = { x: 4, y: 5 };
    expect(effectsFor([{ type: "catnipEaten", tile: at }], state, 0)).toEqual([{ kind: "splash", at: tileCentre(at), age: 0 }]);
    expect(effectsFor([{ type: "sharkEaten", kind: "pincer", chain: 2, points: 200, at }], state, 7)).toEqual([
      { kind: "points", at, points: 200, age: 0 },
      { kind: "bubbles", at: tileCentre(at), age: 0, seed: 8 },
    ]);
    expect(effectsFor([{ type: "inkReleased", tile: at }], state, 0)).toEqual([{ kind: "inkPuff", at, age: 0 }]);
    expect(effectsFor([{ type: "bonusEaten", kind: "shell", points: 100, at }], state, 0)).toContainEqual({
      kind: "emote",
      actor: "cat",
      glyph: "♥",
      age: 0,
    });
    expect(effectsFor([{ type: "crumbEaten", tile: at, eatenThisLevel: 1 }], state, 0)).toEqual([]);
  });

  it("puts a ! over every active shark when the hunt starts, and a ? when the patrol does", () => {
    const hunt = effectsFor([{ type: "waveChanged", mode: "hunt" }], state, 0);
    expect(hunt).toEqual([{ kind: "emote", actor: "hunter", glyph: "!", age: 0 }]);
    const allOut = fakeState({ sharks: state.sharks.map((s) => ({ ...s, status: "active" as const })) });
    expect(effectsFor([{ type: "waveChanged", mode: "patrol" }], allOut, 0)).toHaveLength(4);
  });

  it("ages each kind out after its lifetime", () => {
    let effects = effectsFor([{ type: "sharkEaten", kind: "shy", chain: 1, points: 100, at: { x: 1, y: 1 } }], state, 0);
    for (let i = 0; i < EFFECT_TICKS.bubbles - 1; i++) effects = ageEffects(effects);
    expect(effects.map((e) => e.kind)).toEqual(["points", "bubbles"]);
    effects = ageEffects(effects);
    expect(effects.map((e) => e.kind)).toEqual(["points"]);
  });

  it("clears on a lost life and caps the list", () => {
    const some = effectsFor([{ type: "inkReleased", tile: { x: 1, y: 1 } }], state, 0);
    expect(stepEffects(some, [{ type: "lifeLost", livesLeft: 1 }], state, 0)).toEqual([]);
    const many = Array.from({ length: 40 }, () => ({ type: "inkReleased" as const, tile: { x: 1, y: 1 } }));
    expect(stepEffects([], many, state, 0)).toHaveLength(MAX_EFFECTS);
  });
});

describe("the announcer", () => {
  it("speaks milestones and stays quiet about crumbs", () => {
    expect(announcementFor({ type: "lifeLost", livesLeft: 1 })).toBe("Caught! Last life.");
    expect(announcementFor({ type: "levelCleared", level: 2, bonus: 700 })).toBe("Level 2 clear! Bonus 700.");
    expect(announcementFor({ type: "gameOver", score: 4200 })).toBe("Game over. Score 4200.");
    expect(announcementFor({ type: "extraLife", lives: 4 })).toBe("Extra life! 4 lives.");
    expect(announcementFor({ type: "crumbEaten", tile: { x: 0, y: 0 }, eatenThisLevel: 3 })).toBeNull();
  });

  it("changes the region's text even when a message repeats", () => {
    const el = document.createElement("div");
    const say = createAnnouncer(() => el);
    say("Paused.");
    const first = el.textContent;
    say("Paused.");
    expect(el.textContent).not.toBe(first);
    expect(el.textContent?.trim()).toBe("Paused.");
    expect(() => createAnnouncer(() => null)("x")).not.toThrow();
  });
});

describe("debug cheats", () => {
  const state = fakeState();

  it("sets lives and score", () => {
    expect(setLives(state, 1).lives).toBe(1);
    expect(setScore(state, 12345).score).toBe(12345);
  });

  it("counts the extra lives a cheated score has already earned, so none arrives late", () => {
    expect(setScore(state, 9_999).extraLivesAwarded).toBe(0);
    expect(setScore(state, 25_000).extraLivesAwarded).toBe(1);
    expect(setScore(state, 85_000).extraLivesAwarded).toBe(3);
  });

  it("clears all but the nearest crumbs and every catnip, keeping the counters true", () => {
    const s = clearFood(state, maze, 3);
    expect(s.crumbsLeft).toBe(3);
    expect(s.catnipLeft).toBe(0);
    expect(s.food.reduce((a, b) => a + b, 0)).toBe(3);
    expect(clearFood(state, maze, 0).food.every((v) => v === 0)).toBe(true);
  });

  it("places the cat and a shark on open water, and refuses walls", () => {
    const cat = placeCat(state, maze, { x: 1, y: 1 }, "right");
    expect(cat.cat).toMatchObject({ pos: tileCentre({ x: 1, y: 1 }), dir: "right" });
    expect(() => placeCat(state, maze, { x: 0, y: 0 })).toThrow(/cannot go/);
    const shark = placeShark(state, maze, "shy", { x: 5, y: 5 }, "up");
    expect(shark.sharks[3]).toMatchObject({ status: "active", pos: tileCentre({ x: 5, y: 5 }), dir: "up", grace: 0 });
    expect(() => placeShark(state, maze, "shy", { x: 13, y: 12 })).toThrow();
  });

  it("dazes every shark that is not on its way home", () => {
    const tuning = createFakeEngine().tuningFor(1);
    const homeward = fakeState({ sharks: state.sharks.map((s, i) => (i === 0 ? { ...s, status: "returning" as const } : s)) });
    const s = daze(homeward, tuning);
    expect(s.daze).toEqual({ ticksLeft: tuning.dazeTicks, chain: 0 });
    expect(s.sharks.map((k) => k.dazed)).toEqual([false, true, true, true]);
  });
});

describe("the debug handle's gate (Risk's strict form)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    delete window.__catfishDebug;
  });

  function runner() {
    return createRunner({
      engine: createFakeEngine(),
      renderer: { renderFrame: vi.fn(), hitTest: vi.fn(() => null) },
      audio: createFakeAudio(),
      settings: createMemorySettings(),
      highScores: createMemoryHighScores(),
      content: FAKE_CONTENT,
      input: createFakeInput(),
    });
  }

  it("is on only when NEXT_PUBLIC_CATFISH_DEBUG is exactly 1", () => {
    vi.stubEnv("NEXT_PUBLIC_CATFISH_DEBUG", "");
    expect(catfishDebugEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_CATFISH_DEBUG", "true");
    expect(catfishDebugEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_CATFISH_DEBUG", "1");
    expect(catfishDebugEnabled()).toBe(true);
  });

  it("installs nothing when off", () => {
    const uninstall = installDebug(runner(), false);
    expect(window.__catfishDebug).toBeUndefined();
    uninstall();
  });

  it("installs the handle when on, returns clones, steps by hand and uninstalls cleanly", () => {
    const r = runner();
    const uninstall = installDebug(r, true);
    const debug = window.__catfishDebug;
    if (!debug) throw new Error("not installed");
    expect(debug.scene().screen.kind).toBe("title");
    expect(debug.state()).toBeNull();
    debug.pause();
    expect(debug.paused()).toBe(true);
    debug.step(4);
    expect(debug.ticks()).toBe(4);
    const scene = debug.scene();
    expect(scene).not.toBe(r.scene);
    debug.resume();
    expect(debug.paused()).toBe(false);
    expect(typeof debug.cheat.daze).toBe("function");
    uninstall();
    expect(window.__catfishDebug).toBeUndefined();
  });
});
