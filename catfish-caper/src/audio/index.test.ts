import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@/engine";
import { createAudio, MAX_VOICES, RECOVERY_CHECK_MS, type Ambience, type GameAudio } from "./index";
import { asAudioContext, MockAudioContext } from "./mockContext";
import { recipeFor, sonarIntervalMs, throbIntervalMs, uiRecipe } from "./sfx";

const T = { x: 1, y: 1 };
const calm: Ambience = { playing: true, crumbsLeft: 1, dazed: false, dazeEnding: false };

let contexts: MockAudioContext[];
let audio: GameAudio;

function make(options: Parameters<typeof createAudio>[0] = {}): GameAudio {
  audio = createAudio({
    contextFactory: () => {
      const mock = new MockAudioContext();
      contexts.push(mock);
      return asAudioContext(mock);
    },
    ...options,
  });
  return audio;
}

const flush = () => vi.advanceTimersByTimeAsync(0);

async function unlocked(options?: Parameters<typeof createAudio>[0]): Promise<MockAudioContext> {
  make(options);
  audio.unlock();
  await flush();
  return contexts[0] as MockAudioContext;
}

/** Sources created after the buses (which are plain gains). */
const voicesOf = (c: MockAudioContext) => c.sources;

beforeEach(() => {
  vi.useFakeTimers();
  contexts = [];
});
afterEach(() => {
  audio?.dispose();
  vi.useRealTimers();
});

describe("silence mode", () => {
  it("does nothing, and does not throw, when there is no AudioContext", () => {
    const a = createAudio(); // jsdom has none
    a.unlock();
    expect(a.unlocked).toBe(false);
    expect(() => {
      a.handleEvents([{ type: "faint" }]);
      a.ui("select");
      a.music("title");
      a.ambience(calm);
      a.setVolumes({ sfx: 0.5, music: 0.5 });
      a.suspend();
      a.resume();
      a.dispose();
    }).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("falls silent when the constructor throws, and does not keep retrying", () => {
    const factory = vi.fn(() => {
      throw new Error("blocked");
    });
    const a = createAudio({ contextFactory: factory });
    a.unlock();
    a.unlock();
    expect(a.unlocked).toBe(false);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(() => a.handleEvents([{ type: "faint" }])).not.toThrow();
  });

  it("never touches navigator.audioSession (the iOS silent switch is respected)", async () => {
    const nav = navigator as unknown as { audioSession?: { type: string } };
    const session = { type: "auto" };
    nav.audioSession = session;
    await unlocked();
    expect(session.type).toBe("auto");
    delete nav.audioSession;
  });
});

describe("locking", () => {
  it("builds nothing until unlock", () => {
    make();
    audio.handleEvents([{ type: "faint" }]);
    audio.ui("select");
    audio.music("title");
    audio.ambience(calm);
    expect(contexts).toHaveLength(0);
    expect(audio.unlocked).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stays silent while the context is suspended (a refused resume)", async () => {
    const refusing = new MockAudioContext();
    refusing.allowResume = false;
    audio = createAudio({ contextFactory: () => asAudioContext(refusing) });
    audio.unlock();
    await flush();
    expect(refusing.state).toBe("suspended");
    expect(audio.unlocked).toBe(false);
    audio.handleEvents([{ type: "faint" }]);
    audio.ui("select");
    audio.ambience(calm);
    audio.music("title");
    expect(voicesOf(refusing)).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("unlock is lazy, idempotent and reports unlocked", async () => {
    const ctx = await unlocked();
    expect(contexts).toHaveLength(1);
    expect(audio.unlocked).toBe(true);
    audio.unlock();
    audio.unlock();
    expect(contexts).toHaveLength(1);
    expect(ctx.state).toBe("running");
  });

  it("starts remembered music when it unlocks", async () => {
    make();
    audio.music("title");
    expect(vi.getTimerCount()).toBe(0);
    audio.unlock();
    await flush();
    expect(vi.getTimerCount()).toBe(1);
    expect(voicesOf(contexts[0] as MockAudioContext).length).toBeGreaterThan(0);
  });
});

describe("events become recipes", () => {
  const cases: [string, GameEvent, Parameters<typeof recipeFor>[0]][] = [
    ["crumbEaten", { type: "crumbEaten", tile: T, eatenThisLevel: 2 }, { id: "munchA", variant: 0 }],
    ["catnipEaten", { type: "catnipEaten", tile: T }, { id: "catnip", variant: 0 }],
    ["sharkEaten", { type: "sharkEaten", kind: "ambusher", chain: 3, points: 400, at: T }, { id: "gulp", variant: 2 }],
    ["sweep", { type: "sweep", points: 1000 }, { id: "sweep", variant: 0 }],
    ["faint", { type: "faint" }, { id: "faint", variant: 0 }],
    ["levelStarted", { type: "levelStarted", level: 1 }, { id: "levelStart", variant: 0 }],
    ["levelCleared", { type: "levelCleared", level: 1, bonus: 0 }, { id: "levelClear", variant: 0 }],
    ["extraLife", { type: "extraLife", lives: 4 }, { id: "extraLife", variant: 0 }],
    ["bonusEaten", { type: "bonusEaten", kind: "crab", points: 700, at: T }, { id: "treasure", variant: 0 }],
    ["inkReleased", { type: "inkReleased", tile: T }, { id: "inkWhoosh", variant: 0 }],
    ["frenzy", { type: "frenzy", stage: 2 }, { id: "frenzySting", variant: 1 }],
    ["waveChanged", { type: "waveChanged", mode: "hunt" }, { id: "huntBloop", variant: 0 }],
  ];

  it.each(cases)("%s plays its recipe", async (_name, event, cue) => {
    const ctx = await unlocked();
    audio.handleEvents([event]);
    const recipe = recipeFor(cue);
    expect(voicesOf(ctx)).toHaveLength(recipe.tones.length);
    const starts = voicesOf(ctx).map((s) => s.startTime as number);
    expect(starts.slice().sort((a, b) => a - b)).toEqual(
      recipe.tones.map((t) => t.at).sort((a, b) => a - b).map((n) => expect.closeTo(n, 9)),
    );
    // the first tone's pitch reaches the oscillator or noise rate
    const first = recipe.tones[0]!;
    if (first.voice.startsWith("noise")) {
      expect(ctx.bufferSources[0]!.playbackRate.events[0]!.value).toBeGreaterThan(0);
    } else {
      expect(ctx.oscillators[0]!.frequency.events[0]!.value).toBeCloseTo(first.freq, 6);
    }
  });

  it("plays nothing for events that have no effect sound", async () => {
    const ctx = await unlocked();
    audio.handleEvents([
      { type: "play" },
      { type: "dazeWarning" },
      { type: "dazeEnded" },
      { type: "sharkReleased", kind: "shy" },
      { type: "sharkHome", kind: "shy" },
      { type: "waveChanged", mode: "patrol" },
      { type: "bonusAppeared", kind: "shell" },
      { type: "bonusPopped" },
      { type: "inkFaded" },
      { type: "catCaught", by: "hunter" },
      { type: "lifeLost", livesLeft: 1 },
      { type: "gameOver", score: 5 },
    ]);
    expect(voicesOf(ctx)).toHaveLength(0);
  });

  it("plays one sound per event kind per tick, the loudest chain step", async () => {
    const ctx = await unlocked();
    audio.handleEvents([
      { type: "sharkEaten", kind: "hunter", chain: 1, points: 100, at: T },
      { type: "sharkEaten", kind: "shy", chain: 4, points: 800, at: T },
      { type: "sweep", points: 1000 },
    ]);
    const expected = recipeFor({ id: "gulp", variant: 3 }).tones.length + recipeFor({ id: "sweep", variant: 0 }).tones.length;
    expect(voicesOf(ctx)).toHaveLength(expected);
  });

  it("plays UI sounds", async () => {
    const ctx = await unlocked();
    audio.ui("select");
    expect(voicesOf(ctx)).toHaveLength(uiRecipe("select").tones.length);
    audio.ui("deny");
    audio.ui("text");
    audio.ui("move");
    audio.ui("back");
    audio.ui("pause");
    expect(voicesOf(ctx).length).toBeGreaterThan(6);
  });

  it("disconnects every node it made once the sounds end", async () => {
    const ctx = await unlocked();
    audio.handleEvents([{ type: "faint" }, { type: "levelCleared", level: 1, bonus: 0 }]);
    audio.ui("select");
    const sources = voicesOf(ctx);
    const gains = ctx.gains.slice(2); // skip the two buses
    expect(sources.length).toBeGreaterThan(10);
    expect(sources.every((n) => n.disconnectCount === 0)).toBe(true);
    ctx.advance(5);
    expect(sources.every((n) => n.ended && n.disconnectCount > 0)).toBe(true);
    expect(gains.every((n) => n.disconnectCount > 0)).toBe(true);
  });

  it("caps live voices so a spam of events cannot pile up nodes", async () => {
    const ctx = await unlocked();
    for (let i = 0; i < 50; i++) audio.handleEvents([{ type: "levelCleared", level: 1, bonus: 0 }]);
    // A recipe lasts about a second, so the oldest were cut within ~35 ms.
    const cut = voicesOf(ctx).filter((s) => s.stopTime !== null && s.stopTime < 0.05);
    expect(cut.length).toBeGreaterThan(voicesOf(ctx).length - MAX_VOICES - 12);
    expect(cut.length).toBeGreaterThan(0);
  });
});

describe("volumes", () => {
  const busGains = (c: MockAudioContext) => ({
    sfx: c.gains[0]!.gain,
    music: c.gains[1]!.gain,
  });

  it("applies separate sfx and music volumes", async () => {
    const ctx = await unlocked({ volumes: { sfx: 0.3, music: 0.9 } });
    expect(busGains(ctx)).toMatchObject({ sfx: { value: 0.3 }, music: { value: 0.9 } });
    audio.setVolumes({ sfx: 0.5, music: 0.2 });
    expect(busGains(ctx).sfx.value).toBe(0.5);
    expect(busGains(ctx).music.value).toBe(0.2);
  });

  it("clamps to 0..1", async () => {
    const ctx = await unlocked();
    audio.setVolumes({ sfx: 7, music: -3 });
    expect(busGains(ctx).sfx.value).toBe(1);
    expect(busGains(ctx).music.value).toBe(0);
  });

  it("clamps the initial volumes and ignores non-numbers", async () => {
    const ctx = await unlocked({ volumes: { sfx: 4, music: -1 } });
    expect(busGains(ctx).sfx.value).toBe(1);
    expect(busGains(ctx).music.value).toBe(0);
    audio.setVolumes({ sfx: Number.NaN, music: 0.4 });
    expect(busGains(ctx).sfx.value).toBe(1);
    expect(busGains(ctx).music.value).toBe(0.4);
  });

  it("remembers volumes set before unlock", async () => {
    make();
    audio.setVolumes({ sfx: 0.1, music: 0.7 });
    audio.unlock();
    await flush();
    const ctx = contexts[0] as MockAudioContext;
    expect(busGains(ctx).sfx.value).toBe(0.1);
    expect(busGains(ctx).music.value).toBe(0.7);
  });

  it("routes effects and music through different buses", async () => {
    const ctx = await unlocked();
    const [sfxBus, musicBus] = ctx.gains.slice(0, 2);
    audio.ui("select");
    const effectGain = ctx.gains[2]!;
    expect(effectGain.outputs).toEqual([sfxBus]);
    audio.music("reef");
    const musicVoice = ctx.gains.at(-1)!;
    expect(musicVoice.outputs).toEqual([musicBus]);
  });
});

describe("music", () => {
  it("runs the scheduler only while music plays", async () => {
    const ctx = await unlocked();
    expect(vi.getTimerCount()).toBe(0);
    audio.music("title");
    expect(vi.getTimerCount()).toBe(1);
    audio.music(null);
    expect(vi.getTimerCount()).toBe(0);
    audio.music("reef");
    expect(vi.getTimerCount()).toBe(1);
    audio.suspend();
    expect(vi.getTimerCount()).toBe(0);
    audio.resume();
    await flush();
    ctx.advance(0.1); // the resumed clock is alive, so no rebuild
    await vi.advanceTimersByTimeAsync(RECOVERY_CHECK_MS + 10);
    expect(vi.getTimerCount()).toBe(1);
    expect(contexts).toHaveLength(1);
  });

  it("does not restart a track that is already playing", async () => {
    const ctx = await unlocked();
    audio.music("title");
    const count = voicesOf(ctx).length;
    audio.music("title");
    expect(voicesOf(ctx)).toHaveLength(count);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("switching tracks stops the old tune's notes", async () => {
    const ctx = await unlocked();
    audio.music("title");
    ctx.advance(0.01);
    const before = voicesOf(ctx).slice();
    audio.music("highScore");
    expect(vi.getTimerCount()).toBe(1);
    const stopped = before.filter((s) => (s.stopTime ?? 99) < 0.1);
    expect(stopped.length).toBeGreaterThan(0);
  });

  it("schedules notes 100 ms ahead as the clock advances, and stops cleanly", async () => {
    const ctx = await unlocked();
    audio.music("title");
    const first = voicesOf(ctx).length;
    expect(first).toBeGreaterThan(0);
    for (let i = 0; i < 80; i++) {
      ctx.advance(0.025);
      await vi.advanceTimersByTimeAsync(25);
    }
    expect(voicesOf(ctx).length).toBeGreaterThan(first + 10);
    const lastStart = Math.max(...voicesOf(ctx).map((s) => s.startTime as number));
    expect(lastStart).toBeLessThanOrEqual(ctx.currentTime + 0.1 + 1e-9);
    audio.music(null);
    ctx.advance(1);
    expect(voicesOf(ctx).every((s) => s.disconnectCount > 0)).toBe(true);
  });

  it("plays the game-over sting once and lets it be asked for again", async () => {
    const ctx = await unlocked();
    audio.music("gameOver");
    for (let i = 0; i < 160; i++) {
      ctx.advance(0.025);
      await vi.advanceTimersByTimeAsync(25);
    }
    expect(vi.getTimerCount()).toBe(0);
    const once = voicesOf(ctx).length;
    audio.music("gameOver");
    expect(voicesOf(ctx).length).toBeGreaterThan(once);
  });

  it("mixes the reef loop lower than the title", async () => {
    const ctx = await unlocked();
    const peak = () => Math.max(...ctx.gains.slice(2).flatMap((g) => g.gain.events.map((e) => e.value)));
    audio.music("title");
    const title = peak();
    audio.music(null);
    const mark = ctx.gains.length;
    audio.music("reef");
    const reef = Math.max(...ctx.gains.slice(mark).flatMap((g) => g.gain.events.map((e) => e.value)));
    expect(reef).toBeLessThan(title);
  });
});

describe("ambience", () => {
  /** Run the ambience once per 1/60 s tick for `seconds`; returns ping start times. */
  async function run(ctx: MockAudioContext, state: Ambience, seconds: number): Promise<number[]> {
    const before = voicesOf(ctx).length;
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      audio.ambience(state);
      ctx.advance(1 / 60);
    }
    return voicesOf(ctx)
      .slice(before)
      .map((s) => s.startTime as number);
  }

  it("pings the sonar every 1200 ms with all crumbs left", async () => {
    const ctx = await unlocked();
    const starts = await run(ctx, calm, 5);
    expect(starts.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeCloseTo(1.2, 6);
  });

  it("pings faster as the crumbs fall", async () => {
    const ctx = await unlocked();
    const starts = await run(ctx, { ...calm, crumbsLeft: 0 }, 3);
    for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeCloseTo(sonarIntervalMs(0) / 1000, 6);
    expect(starts.length).toBeGreaterThanOrEqual(5);
  });

  it("replaces the sonar with the flee throb while dazed, and doubles it in the warning", async () => {
    const ctx = await unlocked();
    const dazed = await run(ctx, { ...calm, dazed: true }, 2);
    for (let i = 1; i < dazed.length; i++) expect(dazed[i]! - dazed[i - 1]!).toBeCloseTo(throbIntervalMs(false) / 1000, 6);
    expect(dazed.length / 2).toBeGreaterThan(5);
    // The throb is the thin 12.5 % pulse at 165 Hz.
    const throb = ctx.oscillators.at(-1)!;
    expect(throb.frequency.events[0]!.value).toBeCloseTo(165, 6);
    const fast = await run(ctx, { ...calm, dazed: true, dazeEnding: true }, 2);
    expect(fast.length).toBeGreaterThan(dazed.length * 1.7);
    const gaps = fast.slice(1).map((t, i) => t - fast[i]!);
    for (const g of gaps.slice(1)) expect(g).toBeCloseTo(throbIntervalMs(true) / 1000, 6);
  });

  it("is silent when not playing and resumes the sonar when play starts", async () => {
    const ctx = await unlocked();
    expect(await run(ctx, { ...calm, playing: false }, 3)).toEqual([]);
    expect((await run(ctx, calm, 2)).length).toBeGreaterThan(0);
  });

  it("is silent while locked", async () => {
    make();
    audio.ambience(calm);
    expect(contexts).toHaveLength(0);
  });
});

describe("suspend, resume and dispose", () => {
  it("suspend freezes the context and resume picks it up again", async () => {
    const ctx = await unlocked();
    audio.suspend();
    await flush();
    expect(ctx.state).toBe("suspended");
    expect(audio.unlocked).toBe(false);
    audio.handleEvents([{ type: "faint" }]);
    expect(voicesOf(ctx)).toHaveLength(0);
    audio.resume();
    await flush();
    expect(ctx.state).toBe("running");
    expect(audio.unlocked).toBe(true);
  });

  it("a gesture while the game holds a pause does not undo it", async () => {
    const ctx = await unlocked();
    audio.suspend();
    await flush();
    audio.unlock();
    await flush();
    expect(ctx.state).toBe("suspended");
  });

  it("resumes music from where it left off, not from the top", async () => {
    const ctx = await unlocked();
    audio.music("title");
    for (let i = 0; i < 20; i++) {
      ctx.advance(0.025);
      await vi.advanceTimersByTimeAsync(25);
    }
    const lastStep = Math.max(...voicesOf(ctx).map((s) => s.startTime as number));
    audio.suspend();
    await flush();
    audio.resume();
    ctx.advance(0.2);
    await vi.advanceTimersByTimeAsync(200);
    const after = voicesOf(ctx).filter((s) => (s.startTime as number) > lastStep);
    expect(after.length).toBeGreaterThan(0);
    expect(Math.min(...after.map((s) => s.startTime as number))).toBeGreaterThan(lastStep);
  });

  it("dispose closes the context, clears timers and silences everything", async () => {
    const ctx = await unlocked();
    audio.music("title");
    audio.dispose();
    await flush();
    expect(ctx.closed).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    expect(audio.unlocked).toBe(false);
    audio.unlock();
    audio.handleEvents([{ type: "faint" }]);
    expect(contexts).toHaveLength(1);
    expect(() => audio.dispose()).not.toThrow();
  });
});

describe("recovery", () => {
  it("re-resumes an interrupted context on the next gesture", async () => {
    const ctx = await unlocked();
    ctx.interrupt();
    expect(audio.unlocked).toBe(false);
    audio.handleEvents([{ type: "faint" }]);
    expect(voicesOf(ctx)).toHaveLength(0);
    audio.unlock();
    await flush();
    expect(ctx.state).toBe("running");
    expect(contexts).toHaveLength(1);
    ctx.advance(0.5); // the clock is alive
    await vi.advanceTimersByTimeAsync(RECOVERY_CHECK_MS + 10);
    expect(contexts).toHaveLength(1);
  });

  it("rebuilds the context when resume leaves the clock frozen", async () => {
    const ctx = await unlocked();
    audio.music("title");
    ctx.interrupt();
    audio.unlock();
    await flush();
    // currentTime never advances: iOS's "running but frozen" bug.
    await vi.advanceTimersByTimeAsync(RECOVERY_CHECK_MS + 10);
    expect(contexts).toHaveLength(2);
    expect(ctx.closed).toBe(true);
    const fresh = contexts[1] as MockAudioContext;
    expect(fresh.state).toBe("running");
    expect(audio.unlocked).toBe(true);
    // The tune and the effects work on the new context.
    expect(voicesOf(fresh).length).toBeGreaterThan(0);
    audio.ui("select");
    expect(voicesOf(fresh).length).toBeGreaterThan(0);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("rebuilds a closed context at once", async () => {
    const ctx = await unlocked();
    await ctx.close();
    audio.resume();
    await flush();
    expect(contexts).toHaveLength(2);
    expect(audio.unlocked).toBe(true);
  });
});
