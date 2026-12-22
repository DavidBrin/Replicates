/**
 * The runner's own tests (SPEC §11 "Game and input").
 *
 * The runner is the only module between the pure engine and the browser, and
 * every module it drives is a collaborator it must call *every tick*.
 * Forgetting one is silent: the simulation still advances and the canvas
 * still paints, and the failure only shows up as "the game feels broken". So
 * these tests assert the drive — the engine, audio, effects, announcer,
 * haptics and renderer each get called when they should — with a fake engine
 * and a hand-cranked clock. The rules have tests of their own.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { FrameView, HitTarget } from "@/render/scene";
import {
  FAKE_CONTENT,
  createFakeAudio,
  createFakeClock,
  createFakeEngine,
  createFakeInput,
  createMemoryHighScores,
  createMemorySettings,
  fakeState,
  type FakeAudio,
  type FakeClock,
  type FakeEngine,
  type FakeInput,
} from "@/test-support/fakes";

import { ATTRACT_SEED, FRAME_MS, attractGame, MAX_CATCHUP_TICKS, createRunner, musicFor, runnerCheats, type Runner } from "./runner";
import { ATTRACT_IDLE_TICKS, INITIAL_SCENE, TRANSITION_TICKS, ZONE_CARD_TICKS } from "./scenes";

let engine: FakeEngine;
let audio: FakeAudio;
let clock: FakeClock;
let input: FakeInput;
let settings: ReturnType<typeof createMemorySettings>;
let scores: ReturnType<typeof createMemoryHighScores>;
let renderFrame: ReturnType<typeof vi.fn<(ctx: CanvasRenderingContext2D, frame: FrameView) => void>>;
let hitTest: ReturnType<typeof vi.fn<(frame: FrameView, x: number, y: number) => HitTarget | null>>;
let announce: ReturnType<typeof vi.fn<(text: string) => void>>;
let vibrate: ReturnType<typeof vi.fn<(ms: number) => void>>;
const ctx = {} as CanvasRenderingContext2D;

function make(over: { seenStory?: boolean } = {}): Runner {
  settings = createMemorySettings({ seenStory: over.seenStory ?? true });
  const runner = createRunner({
    engine,
    renderer: { renderFrame, hitTest },
    audio,
    settings,
    highScores: scores,
    content: FAKE_CONTENT,
    input,
    clock,
    newSeed: () => 1234,
    today: () => "2026-12-21",
    vibrate,
    announce,
  });
  runner.setContext(ctx);
  return runner;
}

/** Title → menu → NEW GAME → zone card → play, by real intents and ticks. */
function toPlay(runner: Runner): void {
  input.push({ a: true }, { a: true });
  runner.advance(2 + TRANSITION_TICKS + ZONE_CARD_TICKS + TRANSITION_TICKS);
  expect(runner.scene.screen.kind).toBe("play");
}

beforeEach(() => {
  engine = createFakeEngine();
  audio = createFakeAudio();
  clock = createFakeClock(1000);
  input = createFakeInput();
  scores = createMemoryHighScores();
  renderFrame = vi.fn();
  hitTest = vi.fn<(frame: FrameView, x: number, y: number) => HitTarget | null>(() => null);
  announce = vi.fn();
  vibrate = vi.fn();
});

describe("the fixed-step loop (SPEC §5)", () => {
  it("runs one tick per 1/60 s of animation time and paints every frame", () => {
    const runner = make();
    runner.start();
    clock.frame(1000 + FRAME_MS);
    expect(runner.ticks).toBe(1);
    clock.frame(1000 + FRAME_MS * 1.5);
    expect(runner.ticks).toBe(1);
    clock.frame(1000 + FRAME_MS * 3);
    expect(runner.ticks).toBe(3);
    expect(renderFrame).toHaveBeenCalledTimes(3);
    expect(input.drained).toBe(3);
  });

  it("clamps catch-up to 5 ticks and drops the rest of a long stall", () => {
    const runner = make();
    runner.start();
    clock.frame(1000 + 10_000);
    expect(runner.ticks).toBe(MAX_CATCHUP_TICKS);
    clock.frame(1000 + 10_000 + FRAME_MS);
    expect(runner.ticks).toBe(MAX_CATCHUP_TICKS + 1);
  });

  it("scales the time fed in by the game speed (D17)", () => {
    const runner = make();
    settings.write({ ...settings.current, speed: 70 });
    runner.start();
    let t = 1000;
    for (let i = 0; i < 100; i++) clock.frame((t += FRAME_MS));
    expect(runner.ticks).toBe(70);
  });

  it("hands the renderer the interpolation alpha in the play view", () => {
    const runner = make();
    toPlay(runner);
    runner.start();
    clock.frame(clock.time + FRAME_MS * 1.5);
    const frame = renderFrame.mock.calls.at(-1)?.[1];
    expect(frame?.scene.kind).toBe("play");
    if (frame?.scene.kind === "play") {
      expect(frame.scene.view.alpha).toBeCloseTo(0.5, 5);
      expect(frame.scene.view.prev).not.toBe(frame.scene.view.state);
    }
  });

  it("stops cleanly and disposes once", () => {
    const runner = make();
    runner.start();
    runner.start();
    expect(clock.pending).toBe(1);
    runner.dispose();
    runner.dispose();
    expect(clock.pending).toBe(0);
    expect(audio.dispose).toHaveBeenCalledTimes(1);
  });
});

describe("driving a game", () => {
  it("creates the game with a fresh seed behind the curtain, then steps it every tick in play", () => {
    const runner = make();
    toPlay(runner);
    expect(engine.createGame).toHaveBeenCalledTimes(1);
    expect(engine.createGame.mock.calls[0]?.[0]).toMatchObject({ seed: 1234, maze: { id: "fixture-0" } });
    const before = engine.step.mock.calls.length;
    runner.advance(10);
    expect(engine.step.mock.calls.length).toBe(before + 10);
  });

  it("feeds the held direction and A (as ink) to the engine while playing", () => {
    const runner = make();
    toPlay(runner);
    input.push({ dir: "left", a: true }, { dir: "up" });
    runner.advance(2);
    expect(engine.inputs.slice(-2)).toEqual([
      { dir: "left", ink: true },
      { dir: "up", ink: false },
    ]);
  });

  it("dispatches each tick's events to audio, effects, the announcer, haptics and the scene", () => {
    const runner = make();
    toPlay(runner);
    engine.queue(
      { type: "sharkEaten", kind: "ambusher", chain: 1, points: 100, at: { x: 3, y: 5 } },
      { type: "catCaught", by: "hunter" },
      { type: "lifeLost", livesLeft: 2 },
    );
    runner.advance(1);
    expect(audio.handleEvents).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ type: "sharkEaten" })]));
    expect(vibrate.mock.calls).toEqual([[15], [30]]);
    expect(announce).toHaveBeenCalledWith("Caught! 2 lives left.");

    engine.queue({ type: "inkReleased", tile: { x: 2, y: 2 } });
    runner.advance(1);
    const frame = runner.lastFrame;
    if (frame?.scene.kind !== "play") throw new Error("not in play");
    expect(frame.scene.view.effects).toContainEqual({ kind: "inkPuff", at: { x: 2, y: 2 }, age: 0 });
    expect(frame.scene.view.effects).toContainEqual(expect.objectContaining({ kind: "points", points: 100, age: 1 }));
    runner.advance(1);
    const later = runner.lastFrame;
    if (later?.scene.kind !== "play") throw new Error("not in play");
    expect(later.scene.view.effects).toContainEqual({ kind: "inkPuff", at: { x: 2, y: 2 }, age: 1 });
  });

  it("keeps the last six treasures collected for the HUD row, across levels", () => {
    const runner = make();
    toPlay(runner);
    const kinds = ["shell", "starfish", "sandDollar", "seahorse", "crab", "puffer", "anchor"] as const;
    for (const kind of kinds) {
      engine.queue({ type: "bonusEaten", kind, points: 100, at: { x: 1, y: 1 } });
      runner.advance(1);
    }
    const frame = runner.lastFrame;
    if (frame?.scene.kind !== "play") throw new Error("not in play");
    expect(frame.scene.view.treasures).toEqual(kinds.slice(1));
    engine.queue({ type: "levelCleared", level: 1, bonus: 800 });
    runner.advance(1 + 120 + 180 + TRANSITION_TICKS + ZONE_CARD_TICKS + TRANSITION_TICKS);
    const next = runner.lastFrame;
    if (next?.scene.kind !== "play") throw new Error("not in play");
    expect(next.scene.view.treasures).toEqual(kinds.slice(1));
  });

  it("does not vibrate when VIBRATE is off", () => {
    const runner = make();
    settings.write({ ...settings.current, haptics: false });
    toPlay(runner);
    engine.queue({ type: "catCaught", by: "hunter" });
    runner.advance(1);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("pauses on START: the engine stops, and the pause menu takes the input", () => {
    const runner = make();
    toPlay(runner);
    input.push({ start: true });
    runner.advance(1);
    expect(runner.scene.screen).toMatchObject({ kind: "play", pause: 0 });
    const steps = engine.step.mock.calls.length;
    input.push({ menuDir: "down", dir: "down" });
    runner.advance(30);
    expect(engine.step.mock.calls.length).toBe(steps);
    expect(runner.scene.screen).toMatchObject({ pause: 1 });
  });

  it("moves to the next level through the clear box, advancing the engine at the swap", () => {
    const runner = make();
    toPlay(runner);
    engine.queue({ type: "levelCleared", level: 1, bonus: 800 });
    runner.advance(1);
    expect(runner.scene.screen).toMatchObject({ clear: { ticks: 1 } });
    runner.advance(120 + 180 + TRANSITION_TICKS);
    expect(engine.advanceLevel).toHaveBeenCalledTimes(1);
    expect(runner.game?.level).toBe(2);
    expect(runner.scene.screen).toMatchObject({ kind: "zoneCard", level: 2 });
  });

  it("drops the game at game over and records a qualifying score from name entry", () => {
    const runner = make();
    toPlay(runner);
    runner.edit((s) => ({ ...s, score: 50_000 }));
    engine.queue({ type: "gameOver", score: 50_000 });
    runner.advance(240 + TRANSITION_TICKS);
    expect(runner.game).toBeNull();
    expect(runner.scene.screen).toMatchObject({ kind: "nameEntry", score: 50_000 });
    input.push({ a: true }, { start: true });
    runner.advance(2);
    expect(scores.entries[0]).toEqual({ name: "A", score: 50_000, level: 1, date: "2026-12-21" });
    expect(runner.scene.screen).toMatchObject({ kind: "highScores", highlight: 0 });
  });

  it("lets the autopilot drive the live game when asked", () => {
    const runner = make();
    toPlay(runner);
    runner.setAutopilot(true);
    input.push({ dir: "left" });
    runner.advance(1);
    expect(engine.autopilot).toHaveBeenCalled();
    expect(engine.inputs.at(-1)).toEqual({ dir: "up", ink: false });
  });
});

describe("pausing on blur (SPEC §5)", () => {
  it("opens the pause menu when the window loses focus, and never resumes by itself", () => {
    const runner = make();
    toPlay(runner);
    const detach = runner.attach(window);
    window.dispatchEvent(new Event("blur"));
    expect(runner.scene.screen).toMatchObject({ kind: "play", pause: 0 });
    expect(input.reset).toHaveBeenCalled();
    window.dispatchEvent(new Event("focus"));
    runner.advance(60);
    expect(runner.scene.screen).toMatchObject({ pause: 0 });
    detach();
  });

  it("pauses and suspends audio when the tab is hidden, and resumes the audio (not the game) when shown", () => {
    const runner = make();
    toPlay(runner);
    runner.visibility(true);
    expect(runner.scene.screen).toMatchObject({ pause: 0 });
    expect(audio.suspend).toHaveBeenCalled();
    runner.visibility(false);
    expect(audio.resume).toHaveBeenCalled();
    expect(runner.scene.screen).toMatchObject({ pause: 0 });
  });

  it("unlocks audio on the first key or pointer press", () => {
    const runner = make();
    const detach = runner.attach(window);
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
    expect(audio.unlock).toHaveBeenCalled();
    detach();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
    expect(audio.unlock).toHaveBeenCalledTimes(1);
  });

  it("also unlocks on a touch's pointerup and touchend, which are the gestures a phone counts", () => {
    const runner = make();
    const detach = runner.attach(window);
    window.dispatchEvent(new Event("pointerup"));
    window.dispatchEvent(new Event("touchend"));
    expect(audio.unlock).toHaveBeenCalledTimes(2);
    detach();
  });
});

describe("sound that follows the scene", () => {
  it("plays the title theme, the reef under play, nothing while paused", () => {
    const runner = make();
    runner.advance(1);
    expect(audio.music).toHaveBeenLastCalledWith("title");
    toPlay(runner);
    expect(audio.music).toHaveBeenLastCalledWith("reef");
    input.push({ start: true });
    runner.advance(1);
    expect(audio.music).toHaveBeenLastCalledWith(null);
  });

  it("only calls music() when the track changes", () => {
    const runner = make();
    runner.advance(50);
    expect(audio.music).toHaveBeenCalledTimes(1);
  });

  it("feeds the ambience the crumb fraction and the daze while playing", () => {
    const runner = make();
    toPlay(runner);
    runner.edit((s) => ({ ...s, crumbsLeft: s.crumbsTotal / 2, daze: { ticksLeft: 60, chain: 0 } }));
    runner.advance(1);
    expect(audio.ambience).toHaveBeenLastCalledWith({ playing: true, crumbsLeft: 0.5, dazed: true, dazeEnding: true });
  });

  it("maps every screen to its track", () => {
    expect(musicFor(INITIAL_SCENE)).toBe("title");
    expect(musicFor({ ...INITIAL_SCENE, screen: { kind: "title", menu: null, idle: 0, attract: 1 } })).toBeNull();
    const play = { kind: "play", level: 1, pause: null, clear: null, over: null } as const;
    expect(musicFor({ ...INITIAL_SCENE, screen: { ...play, over: { ticks: 0, score: 0, full: false } } })).toBe("gameOver");
    expect(musicFor({ ...INITIAL_SCENE, screen: { kind: "nameEntry", score: 1, level: 1, name: "", col: 0, row: 0 } })).toBe(
      "highScore",
    );
  });
});

describe("attract mode (SPEC §7.1)", () => {
  it("plays a different demo each time: the fixed first game, then the next zones and new seeds", () => {
    expect(attractGame(0)).toEqual({ seed: ATTRACT_SEED, level: 1 });
    const runs = [0, 1, 2, 3, 4].map(attractGame);
    expect(new Set(runs.map((r) => r.seed)).size).toBe(5);
    expect(runs.map((r) => r.level)).toEqual([1, 3, 5, 7, 1]);
    for (const r of runs) expect(r.seed).toBe(r.seed >>> 0);
  });

  it("plays a fixed-seed game with the autopilot, silently, and stops on any press", () => {
    const runner = make();
    runner.advance(ATTRACT_IDLE_TICKS);
    expect(engine.createGame).toHaveBeenCalledWith(expect.objectContaining({ seed: ATTRACT_SEED }));
    engine.queue({ type: "crumbEaten", tile: { x: 1, y: 1 }, eatenThisLevel: 1 });
    runner.advance(5);
    expect(engine.autopilot).toHaveBeenCalled();
    expect(audio.handleEvents).not.toHaveBeenCalled();
    expect(runner.lastFrame?.scene).toMatchObject({ kind: "title", attract: { state: expect.any(Object) } });

    input.push({ b: true, any: true });
    runner.advance(1);
    expect(runner.scene.screen).toMatchObject({ kind: "title", attract: null });
    const steps = engine.step.mock.calls.length;
    runner.advance(5);
    expect(engine.step.mock.calls.length).toBe(steps);

    // Left alone again, the title plays the next demo: a new seed.
    runner.advance(ATTRACT_IDLE_TICKS);
    expect(engine.createGame).toHaveBeenLastCalledWith(expect.objectContaining({ seed: attractGame(1).seed }));
  });
});

describe("taps, settings, scores and the debug pause", () => {
  it("hit-tests a tap against the last painted frame and acts on it", () => {
    const runner = make();
    runner.advance(1);
    hitTest.mockReturnValueOnce({ kind: "advance" });
    runner.tap(108, 200);
    expect(hitTest).toHaveBeenCalledWith(runner.lastFrame, 108, 200);
    expect(runner.scene.screen).toMatchObject({ kind: "title", menu: 0 });
  });

  it("saves an options change and sends new volumes to the audio", () => {
    const runner = make();
    input.push({ a: true }, { menuDir: "up" }, { a: true }, { menuDir: "right" });
    runner.advance(4);
    expect(runner.scene.screen.kind).toBe("options");
    expect(settings.current.sfxVolume).toBe(8);
    expect(audio.setVolumes).toHaveBeenLastCalledWith({ sfx: 0.8, music: 0.5 });
  });

  it("saves seenStory when the story is first told", () => {
    const runner = make({ seenStory: false });
    input.push({ a: true }, { a: true });
    runner.advance(2 + TRANSITION_TICKS);
    expect(runner.scene.screen.kind).toBe("story");
    expect(settings.current.seenStory).toBe(true);
  });

  it("freezes the clock for the debug harness while advance() still steps", () => {
    const runner = make();
    runner.start();
    runner.freeze(true);
    clock.frame(2000);
    expect(runner.ticks).toBe(0);
    runner.advance(3);
    expect(runner.ticks).toBe(3);
    runner.freeze(false);
    clock.frame(clock.time + FRAME_MS);
    expect(runner.ticks).toBe(4);
  });

  it("applies cheats to the live game and refuses them with none", () => {
    const runner = make();
    const cheats = runnerCheats(runner);
    expect(() => cheats.setLives(5)).toThrow(/no game/);
    toPlay(runner);
    cheats.setLives(5);
    cheats.setScore(9_000);
    cheats.clearFood(2);
    cheats.daze();
    const s = runner.game;
    expect(s).toMatchObject({ lives: 5, score: 9_000, crumbsLeft: 2, catnipLeft: 0, daze: { ticksLeft: 420 } });
    expect(s?.sharks.every((k) => k.dazed)).toBe(true);
  });

  it("still runs a game whose initial state the fake engine built", () => {
    expect(fakeState().crumbsLeft).toBeGreaterThan(0);
  });
});
