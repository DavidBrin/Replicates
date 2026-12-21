import { describe, expect, it } from "vitest";
import type { GameEvent } from "@/engine";
import { hz } from "./notes";
import {
  cuesFor,
  recipeFor,
  sonarIntervalMs,
  sonarPing,
  throbIntervalMs,
  throbPulse,
  uiRecipe,
  type RecipeId,
  type UiSoundName,
} from "./sfx";

const T = { x: 3, y: 4 };

/** One of every GameEvent kind, so a new kind fails to compile here. */
const SAMPLE: Record<GameEvent["type"], GameEvent> = {
  levelStarted: { type: "levelStarted", level: 1 },
  play: { type: "play" },
  crumbEaten: { type: "crumbEaten", tile: T, eatenThisLevel: 1 },
  catnipEaten: { type: "catnipEaten", tile: T },
  dazeWarning: { type: "dazeWarning" },
  dazeEnded: { type: "dazeEnded" },
  sharkEaten: { type: "sharkEaten", kind: "hunter", chain: 1, points: 100, at: T },
  sweep: { type: "sweep", points: 1000 },
  sharkReleased: { type: "sharkReleased", kind: "pincer" },
  sharkHome: { type: "sharkHome", kind: "shy" },
  waveChanged: { type: "waveChanged", mode: "hunt" },
  frenzy: { type: "frenzy", stage: 1 },
  bonusAppeared: { type: "bonusAppeared", kind: "shell" },
  bonusEaten: { type: "bonusEaten", kind: "shell", points: 100, at: T },
  bonusPopped: { type: "bonusPopped" },
  inkReleased: { type: "inkReleased", tile: T },
  inkFaded: { type: "inkFaded" },
  catCaught: { type: "catCaught", by: "hunter" },
  faint: { type: "faint" },
  lifeLost: { type: "lifeLost", livesLeft: 2 },
  extraLife: { type: "extraLife", lives: 4 },
  levelCleared: { type: "levelCleared", level: 1, bonus: 500 },
  gameOver: { type: "gameOver", score: 1200 },
};

const EXPECTED: Partial<Record<GameEvent["type"], RecipeId>> = {
  levelStarted: "levelStart",
  crumbEaten: "munchB", // eatenThisLevel 1 is odd
  catnipEaten: "catnip",
  sharkEaten: "gulp",
  sweep: "sweep",
  waveChanged: "huntBloop",
  frenzy: "frenzySting",
  bonusEaten: "treasure",
  inkReleased: "inkWhoosh",
  faint: "faint",
  extraLife: "extraLife",
  levelCleared: "levelClear",
};

describe("cuesFor: every event maps to the intended recipe", () => {
  for (const [type, event] of Object.entries(SAMPLE)) {
    const want = EXPECTED[type as GameEvent["type"]];
    it(want ? `${type} -> ${want}` : `${type} makes no effect sound`, () => {
      const cues = cuesFor([event]);
      if (want) expect(cues.map((c) => c.id)).toEqual([want]);
      else expect(cues).toEqual([]);
    });
  }

  it("alternates the munch on the crumb count", () => {
    const munch = (n: number) =>
      cuesFor([{ type: "crumbEaten", tile: T, eatenThisLevel: n }])[0]?.id;
    expect([1, 2, 3, 4].map(munch)).toEqual(["munchB", "munchA", "munchB", "munchA"]);
  });

  it("steps the gulp up the chain, clamped to four", () => {
    const gulp = (chain: number) =>
      cuesFor([{ type: "sharkEaten", kind: "hunter", chain, points: 0, at: T }])[0]?.variant;
    expect([1, 2, 3, 4, 9].map(gulp)).toEqual([0, 1, 2, 3, 3]);
  });

  it("plays the bloop only when the wave turns to hunt", () => {
    expect(cuesFor([{ type: "waveChanged", mode: "patrol" }])).toEqual([]);
    expect(cuesFor([{ type: "waveChanged", mode: "hunt" }]).map((c) => c.id)).toEqual(["huntBloop"]);
  });

  it("plays one cue per event kind per tick, the loudest winning", () => {
    const eat = (chain: number): GameEvent => ({ type: "sharkEaten", kind: "shy", chain, points: 0, at: T });
    const cues = cuesFor([eat(2), eat(4), eat(1), SAMPLE.crumbEaten, { type: "crumbEaten", tile: T, eatenThisLevel: 2 }]);
    expect(cues.filter((c) => c.id === "gulp")).toEqual([{ id: "gulp", variant: 3 }]);
    expect(cues.filter((c) => c.id.startsWith("munch"))).toHaveLength(1);
    expect(cuesFor([{ type: "frenzy", stage: 2 }, { type: "frenzy", stage: 1 }])).toEqual([
      { id: "frenzySting", variant: 1 },
    ]);
    const treasures = cuesFor([
      { type: "bonusEaten", kind: "shell", points: 100, at: T },
      { type: "bonusEaten", kind: "crab", points: 700, at: T },
    ]);
    expect(treasures).toHaveLength(1);
  });

  it("returns nothing for no events", () => {
    expect(cuesFor([])).toEqual([]);
  });
});

describe("recipes", () => {
  const cues = [
    ...(["munchA", "munchB", "catnip", "sweep", "faint", "levelStart", "levelClear", "extraLife", "treasure", "inkWhoosh", "huntBloop"] as const).map(
      (id) => ({ id, variant: 0 }),
    ),
    ...[0, 1, 2, 3].map((variant) => ({ id: "gulp" as const, variant })),
    ...[0, 1].map((variant) => ({ id: "frenzySting" as const, variant })),
  ];

  it.each(cues.map((c) => [`${c.id}:${c.variant}`, c] as const))("%s is well formed", (_n, cue) => {
    const r = recipeFor(cue);
    expect(r.tones.length).toBeGreaterThan(0);
    for (const t of r.tones) {
      expect(t.dur).toBeGreaterThan(0);
      expect(t.at).toBeGreaterThanOrEqual(0);
      expect(t.freq).toBeGreaterThan(0);
      expect(t.vol).toBeGreaterThan(0);
      expect(t.vol).toBeLessThanOrEqual(15);
    }
    expect(r.length).toBeLessThan(2);
  });

  it("matches the specified shapes", () => {
    const [a] = recipeFor({ id: "munchA", variant: 0 }).tones;
    expect(a).toMatchObject({ voice: "p25", freq: 440, freqEnd: 660 });
    expect(a?.dur).toBeLessThanOrEqual(0.06);
    const arp = recipeFor({ id: "catnip", variant: 0 }).tones.filter((t) => t.voice === "p50");
    expect(arp).toHaveLength(4);
    expect(arp.map((t) => t.at)).toEqual([0, 0.04, 0.08, 0.12].map((n) => expect.closeTo(n, 5)));
    const clear = recipeFor({ id: "levelClear", variant: 0 }).tones;
    expect(clear.filter((t) => t.at < 0.5)).toHaveLength(8);
    expect(clear.some((t) => t.voice === "wave")).toBe(true);
    const trill = recipeFor({ id: "extraLife", variant: 0 }).tones;
    expect(trill).toHaveLength(12);
    expect(trill.every((t) => t.voice === "p12")).toBe(true);
    const ink = recipeFor({ id: "inkWhoosh", variant: 0 }).tones;
    expect(ink[0]).toMatchObject({ voice: "noise15" });
    expect(ink[0]!.freqEnd).toBeLessThan(ink[0]!.freq);
    const faint = recipeFor({ id: "faint", variant: 0 });
    expect(faint.length).toBeGreaterThan(1.2);
    expect(faint.length).toBeLessThan(1.6);
    expect(faint.tones[0]!.vibrato).toBeDefined();
    expect(faint.tones.at(-1)!.voice).toBe("noise15");
    expect(recipeFor({ id: "huntBloop", variant: 0 }).tones[0]!.voice).toBe("wave");
  });

  it("rises with the chain: each gulp starts two semitones above the last", () => {
    const starts = [0, 1, 2, 3].map((v) => recipeFor({ id: "gulp", variant: v }).tones[0]!.freq);
    for (let i = 1; i < 4; i++) expect(starts[i]! / starts[i - 1]!).toBeCloseTo(2 ** (2 / 12), 6);
  });

  it("the second frenzy stage sits higher than the first", () => {
    const f = (v: number) => recipeFor({ id: "frenzySting", variant: v }).tones[0]!.freq;
    expect(f(1)).toBeGreaterThan(f(0));
  });

  it("returns the same recipe object for the same cue", () => {
    expect(recipeFor({ id: "catnip", variant: 0 })).toBe(recipeFor({ id: "catnip", variant: 0 }));
  });
});

describe("ui sounds", () => {
  const names: UiSoundName[] = ["move", "select", "back", "pause", "text", "deny"];
  it.each(names)("%s is short and audible", (name) => {
    const r = uiRecipe(name);
    expect(r.tones.length).toBeGreaterThan(0);
    expect(r.length).toBeLessThan(0.3);
  });
  it("select climbs and back falls", () => {
    const [s1, s2] = uiRecipe("select").tones;
    expect(s2!.freq).toBeGreaterThan(s1!.freq);
    const [b1, b2] = uiRecipe("back").tones;
    expect(b2!.freq).toBeLessThan(b1!.freq);
  });
});

describe("ambience timing", () => {
  it("runs the sonar from 1200 ms down to 450 ms as crumbs fall", () => {
    expect(sonarIntervalMs(1)).toBe(1200);
    expect(sonarIntervalMs(0)).toBe(450);
    expect(sonarIntervalMs(0.5)).toBeCloseTo(825, 6);
    expect(sonarIntervalMs(2)).toBe(1200);
    expect(sonarIntervalMs(-1)).toBe(450);
    expect(sonarIntervalMs(Number.NaN)).toBe(1200);
  });
  it("throbs at 6 Hz and doubles it in the warning", () => {
    expect(1000 / throbIntervalMs(false)).toBeCloseTo(6, 6);
    expect(1000 / throbIntervalMs(true)).toBeCloseTo(12, 6);
  });
  it("the throb is a low thin pulse and the ping a wave blip", () => {
    expect(throbPulse(false).tones[0]).toMatchObject({ voice: "p12", freq: 165 });
    expect(throbPulse(true).tones[0]!.dur).toBeLessThan(throbPulse(false).tones[0]!.dur);
    expect(sonarPing().tones[0]!.voice).toBe("pad");
  });
});

describe("notes", () => {
  it("A4 is 440 Hz", () => {
    expect(hz("A4")).toBeCloseTo(440, 6);
    expect(hz("C#5")).toBeCloseTo(554.365, 2);
    expect(() => hz("H4")).toThrow();
  });
});
