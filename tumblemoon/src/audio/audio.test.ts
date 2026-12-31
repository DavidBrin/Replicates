import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameEvent } from "../engine/types.ts";
import { buildGraph, kalimba, liveVoices, VOICE_CAP } from "./graph.ts";
import { createAudio, LOOKAHEAD_S, TIMER_MS } from "./index.ts";
import { MockContext } from "./mockContext.ts";
import { layersFor, newMood, newMusic, scheduleMusic, THIN_AT } from "./music.ts";
import { barNotes, STEP_SECONDS, STEPS_PER_BAR } from "./piece.ts";
import type { AudioFrame, GameAudio, UiSound } from "./types.ts";

const at = { x: 0, y: 0 };
const EVENTS: GameEvent[] = [
  { type: "curl" }, { type: "uncurl" }, { type: "launch", speed: 900 },
  ...(["smooth", "soft", "thud"] as const).map((grade): GameEvent => ({ type: "land", grade, speed: 800, impact: 0.3, streak: 2, points: 0, ...at })),
  { type: "firefly", id: 1, chain: 30, points: 5, ...at }, { type: "dew", id: 2, ...at }, { type: "cloud", points: 40 },
  { type: "splash", speed: 500, ...at }, { type: "leap", points: 100 }, { type: "newLand", index: 1, points: 50 },
  { type: "moonstruck", on: true }, { type: "moonstruck", on: false }, { type: "asleep", by: "dawn" }, { type: "asleep", by: "water" },
];
const UI: UiSound[] = ["press", "back", "tick", "goal", "unlock"];
const frame = (patch: Partial<AudioFrame> = {}): AudioFrame => ({
  playing: true, speed: 0.6, grounded: true, curled: false, inWater: false, moonstruck: false, asleep: false, dawn: 0, landIndex: 0, tempo: 1, ...patch,
});

let ctx: MockContext;
let audio: GameAudio;
beforeEach(() => {
  vi.useFakeTimers();
  ctx = new MockContext();
  audio = createAudio({ createContext: () => ctx.asContext() });
});
afterEach(() => {
  audio.dispose();
  vi.useRealTimers();
});

/** Move the audio clock and the timer together. */
function run(seconds: number): void {
  for (let t = 0; t < seconds; t += TIMER_MS / 1000) {
    ctx.advance(TIMER_MS / 1000);
    vi.advanceTimersByTime(TIMER_MS);
  }
}
const made = (action: () => void) => {
  const before = ctx.notes.length;
  action();
  return ctx.notes.slice(before);
};

describe("sounds", () => {
  it.each(EVENTS.map((e, i) => [`${i} ${e.type}`, e] as const))("makes an audible sound for %s", (_name, event) => {
    audio.unlock();
    const notes = made(() => audio.notify([event]));
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.every((n) => ctx.audible(n))).toBe(true);
  });

  it.each(UI)("makes an audible sound for ui %s", (sound) => {
    audio.unlock();
    const notes = made(() => audio.ui(sound));
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.every((n) => ctx.audible(n))).toBe(true);
  });

  it("stops the firefly climb at an octave and a half", () => {
    audio.unlock();
    const pitch = (chain: number) => made(() => audio.notify([{ type: "firefly", id: 0, chain, points: 5, ...at }]))[0]!.frequency.events[0]!.value;
    expect(pitch(2)).toBeGreaterThan(pitch(1));
    expect(pitch(8) / pitch(1)).toBeLessThan(3);
    expect(pitch(40)).toBeCloseTo(pitch(8), 5);
  });

  it("disconnects a voice once it has ended", () => {
    audio.unlock();
    const notes = made(() => audio.ui("press"));
    run(5);
    expect(notes.every((n) => n.disconnected)).toBe(true);
  });
});

describe("silence", () => {
  it("does nothing while locked", () => {
    expect(() => {
      audio.notify(EVENTS);
      for (const s of UI) audio.ui(s);
      audio.frame(frame());
      audio.setVolumes({ sound: 1, music: 1 });
      audio.suspend();
      audio.resume();
    }).not.toThrow();
    expect(ctx.nodes).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("never throws when a context cannot be made, and only tries once", () => {
    const create = vi.fn(() => { throw new Error("refused"); });
    const silent = createAudio({ createContext: create });
    expect(() => {
      silent.unlock();
      silent.unlock();
      silent.notify(EVENTS);
      silent.ui("press");
      silent.frame(frame());
      silent.setVolumes({ sound: 1, music: 1 });
      silent.suspend();
      silent.resume();
      silent.dispose();
    }).not.toThrow();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("is silent at zero volume", () => {
    audio.setVolumes({ sound: 0, music: 0 });
    audio.unlock();
    audio.notify(EVENTS);
    for (const s of UI) audio.ui(s);
    audio.frame(frame({ speed: 1 }));
    run(3);
    expect(ctx.notes).toHaveLength(0);
    for (const bed of ctx.sources) expect(ctx.audible(bed)).toBe(false);
  });

  it("schedules nothing while suspended", () => {
    audio.unlock();
    audio.suspend();
    const before = ctx.notes.length;
    audio.notify(EVENTS);
    audio.ui("press");
    run(3);
    expect(ctx.notes).toHaveLength(before);
    audio.resume();
    run(1);
    expect(ctx.notes.length).toBeGreaterThan(before);
  });
});

describe("scheduler", () => {
  it("does not burst after a stall", () => {
    audio.unlock();
    audio.frame(frame({ speed: 0.9, moonstruck: true }));
    run(1);
    ctx.advance(30);
    const fresh = made(() => vi.advanceTimersByTime(TIMER_MS));
    expect(fresh.length).toBeLessThan(12);
    for (const n of fresh) {
      expect(n.startTime!).toBeGreaterThanOrEqual(ctx.currentTime);
      expect(n.startTime!).toBeLessThan(ctx.currentTime + LOOKAHEAD_S + 0.02);
    }
  });

  it("plays faster as the tempo rises", () => {
    const g = buildGraph(ctx.asContext()); const steps = (tempo: number) => {
      const music = newMusic(); scheduleMusic(g, music, { ...newMood(), playing: true, tempo }, 0, 10); return music.step;
    };
    expect(steps(1.5) / steps(1)).toBeCloseTo(1.5, 1);
  });

  it("changes layers only on bar lines", () => {
    const g = buildGraph(ctx.asContext());
    const music = newMusic();
    const mood = { ...newMood(), playing: true, speed: 0.1 };
    scheduleMusic(g, music, mood, 0, STEP_SECONDS * 3);
    expect(music.layers.right).toBe(false);
    mood.speed = 0.9;
    scheduleMusic(g, music, mood, 0, STEP_SECONDS * (STEPS_PER_BAR - 1));
    expect(music.step).toBeLessThanOrEqual(STEPS_PER_BAR);
    expect(music.layers.right).toBe(false);
    scheduleMusic(g, music, mood, 0, STEP_SECONDS * (STEPS_PER_BAR + 1));
    expect(music.layers).toMatchObject({ right: true, answer: true });
  });

  it("adds layers with speed and does not flap at the line", () => {
    const mood = { ...newMood(), playing: true, speed: 0.3 };
    const on = layersFor(mood, newMusic().layers);
    expect(on).toMatchObject({ right: true, answer: false });
    expect(layersFor({ ...mood, speed: 0.23 }, on).right).toBe(true);
    expect(layersFor({ ...mood, speed: 0.23 }, newMusic().layers).right).toBe(false);
  });

  it("halves the density near dawn and is sparse on menus", () => {
    const full = { sparse: false, right: true, answer: true, shaker: false, thin: false };
    const count = (layers: typeof full) => {
      let n = 0;
      for (let bar = 0; bar < 64; bar++) n += barNotes(bar, layers).length;
      return n;
    };
    const all = count(full);
    expect(count({ ...full, thin: true }) / all).toBeGreaterThan(0.35);
    expect(count({ ...full, thin: true }) / all).toBeLessThan(0.65);
    expect(count({ ...full, sparse: true })).toBeLessThan(all / 3);
    expect(layersFor({ ...newMood(), playing: true, dawn: THIN_AT + 0.01 }, full).thin).toBe(true);
  });

  it("repeats only after a long cycle, and is deterministic", () => {
    const layers = { sparse: false, right: true, answer: true, shaker: false, thin: false };
    const phrase = (p: number) => JSON.stringify([0, 1, 2, 3].map((b) => barNotes(p * 4 + b, layers)));
    expect(phrase(3)).toBe(phrase(3));
    for (let p = 1; p < 105; p++) expect(phrase(p)).not.toBe(phrase(0));
  });

  it("falls asleep into a phrase, then silence until the next run", () => {
    audio.unlock();
    audio.frame(frame());
    run(1);
    audio.notify([{ type: "asleep", by: "water" }]);
    audio.frame(frame({ playing: false, asleep: true, dawn: 0.2 }));
    run(10);
    const quiet = made(() => run(8));
    expect(quiet).toHaveLength(0);
    audio.frame(frame({ dawn: 0 }));
    expect(made(() => run(3)).length).toBeGreaterThan(0);
  });
});

describe("voices", () => {
  it("holds the cap, stealing the oldest first", () => {
    const g = buildGraph(ctx.asContext());
    for (let i = 0; i < VOICE_CAP * 3; i++) kalimba(g, "sfx", 0.01, 220, 0.2);
    expect(liveVoices(g, 0.02)).toBe(VOICE_CAP);
    expect(g.voices.slice(0, VOICE_CAP * 2).every((v) => v.cut)).toBe(true);
    expect(g.voices.slice(-VOICE_CAP).every((v) => !v.cut)).toBe(true);
  });
});

describe("frame", () => {
  it("writes no parameters when nothing has moved", () => {
    audio.unlock();
    audio.frame(frame());
    const writes = () => ctx.nodes.reduce((n, node) => n + node.gain.writes + node.frequency.writes, 0);
    const before = writes();
    for (let i = 0; i < 100; i++) audio.frame(frame({ speed: 0.6001 }));
    expect(writes()).toBe(before);
  });
});

describe("dispose", () => {
  it("stops the timer, closes the context and stays quiet", () => {
    audio.unlock();
    expect(vi.getTimerCount()).toBe(1);
    audio.dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(ctx.closed).toBe(true);
    const before = ctx.nodes.length;
    audio.unlock();
    audio.notify(EVENTS);
    audio.ui("press");
    expect(ctx.nodes).toHaveLength(before);
  });
});
