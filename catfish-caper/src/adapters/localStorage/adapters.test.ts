/**
 * The localStorage adapters survive missing and corrupt storage (SPEC §6,
 * §11 "Game and input"): a bad value costs the player a setting or the score
 * table, never the game.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_HIGH_SCORES, type HighScoreEntry } from "@/ports/highScores";
import { DEFAULT_SETTINGS } from "@/ports/settings";
import { installMemoryStorage, type MemoryStorage } from "@/test-support/memoryStorage";

import { SCORES_KEY, createLocalHighScores, insertScore, qualifiesIn, rankFor, sanitiseScores } from "./highScores";
import { SETTINGS_KEY, createLocalSettings, sanitiseSettings } from "./settings";

let storage: MemoryStorage;

beforeEach(() => {
  storage = installMemoryStorage();
});

afterEach(() => {
  Object.defineProperty(window, "localStorage", { value: undefined, configurable: true, writable: true });
  vi.restoreAllMocks();
});

const entry = (name: string, score: number, level = 1): HighScoreEntry => ({ name, score, level, date: "2026-12-21" });

describe("settings (catfish-caper:settings:v1)", () => {
  it("uses the defaults when nothing is stored", () => {
    expect(createLocalSettings().read()).toEqual(DEFAULT_SETTINGS);
  });

  it("round-trips a write under the versioned key", () => {
    const port = createLocalSettings();
    port.write({ ...DEFAULT_SETTINGS, sfxVolume: 3, touch: "swipe", speed: 85 });
    expect(JSON.parse(storage.getItem(SETTINGS_KEY) ?? "{}")).toMatchObject({ sfxVolume: 3, touch: "swipe" });
    expect(createLocalSettings().read()).toMatchObject({ sfxVolume: 3, touch: "swipe", speed: 85 });
  });

  it("merges a partial value over the defaults and replaces each bad field with its default", () => {
    storage.setItem(SETTINGS_KEY, JSON.stringify({ musicVolume: 2, sfxVolume: 99, speed: 50, touch: "tilt", haptics: "yes" }));
    expect(createLocalSettings().read()).toEqual({ ...DEFAULT_SETTINGS, musicVolume: 2 });
  });

  it("falls back to the defaults on malformed JSON or a non-object", () => {
    storage.setItem(SETTINGS_KEY, "{not json");
    expect(createLocalSettings().read()).toEqual(DEFAULT_SETTINGS);
    for (const raw of [null, 7, "x", [1, 2]]) expect(sanitiseSettings(raw)).toEqual(DEFAULT_SETTINGS);
  });

  it("tells every subscriber about a write, until it unsubscribes", () => {
    const a = createLocalSettings();
    const b = createLocalSettings();
    const heard = vi.fn();
    const off = b.subscribe(heard);
    a.write({ ...DEFAULT_SETTINGS, haptics: false });
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ haptics: false }));
    off();
    a.write(DEFAULT_SETTINGS);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("still runs when storage is absent or throws", () => {
    Object.defineProperty(window, "localStorage", { value: undefined, configurable: true, writable: true });
    const port = createLocalSettings();
    expect(port.read()).toEqual(DEFAULT_SETTINGS);
    expect(() => port.write({ ...DEFAULT_SETTINGS, sfxVolume: 1 })).not.toThrow();

    const broken = installMemoryStorage();
    vi.spyOn(broken, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    vi.spyOn(broken, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(createLocalSettings().read()).toEqual(DEFAULT_SETTINGS);
    expect(() => createLocalSettings().write(DEFAULT_SETTINGS)).not.toThrow();
  });
});

describe("high scores (catfish-caper:scores:v1)", () => {
  it("shows the starter table when nothing is stored", () => {
    expect(createLocalHighScores().read()).toEqual(DEFAULT_HIGH_SCORES);
  });

  it("falls back to the starter table on any malformed value", () => {
    const bad = [
      "{oops",
      JSON.stringify({ name: "X" }),
      JSON.stringify([{ name: "TOOLONGNAME", score: 1, level: 1, date: "2026-12-21" }]),
      JSON.stringify([{ name: "A", score: -5, level: 1, date: "2026-12-21" }]),
      JSON.stringify([{ name: "A", score: 5, level: 0, date: "2026-12-21" }]),
      JSON.stringify([{ name: "A", score: 5, level: 1, date: "yesterday" }]),
      JSON.stringify(Array.from({ length: 11 }, (_, i) => entry("A", i))),
    ];
    for (const raw of bad) {
      storage.setItem(SCORES_KEY, raw);
      expect(createLocalHighScores().read()).toEqual(DEFAULT_HIGH_SCORES);
    }
  });

  it("reads a valid table highest first", () => {
    storage.setItem(SCORES_KEY, JSON.stringify([entry("LOW", 10), entry("HIGH", 900)]));
    expect(sanitiseScores(JSON.parse(storage.getItem(SCORES_KEY) ?? "[]")).map((e) => e.name)).toEqual(["HIGH", "LOW"]);
  });

  it("ranks ties below existing equal scores and keeps ten rows", () => {
    const table = DEFAULT_HIGH_SCORES;
    expect(rankFor(table, 20000)).toBe(1);
    expect(rankFor(table, 20001)).toBe(0);
    expect(rankFor(table, 2000)).toBe(-1);
    expect(rankFor(table, 2001)).toBe(9);
    expect(qualifiesIn(table, 2001)).toBe(true);
    expect(qualifiesIn(table, 0)).toBe(false);
    expect(qualifiesIn([], 1)).toBe(true);
    const placed = insertScore(table, entry("TIDBIT", 12000));
    expect(placed.rank).toBe(3);
    expect(placed.entries).toHaveLength(10);
    expect(placed.entries[3]?.name).toBe("TIDBIT");
    expect(placed.entries.at(-1)?.name).toBe("SHOAL");
  });

  it("records a qualifying score, persists it, and reports its rank", () => {
    const port = createLocalHighScores();
    expect(port.qualifies(16000)).toBe(true);
    const r = port.record(entry("CAT", 16000, 5));
    expect(r.rank).toBe(1);
    expect(createLocalHighScores().read()[1]).toEqual(entry("CAT", 16000, 5));
  });

  it("does not store a score that misses the table", () => {
    const port = createLocalHighScores();
    expect(port.record(entry("NOPE", 100)).rank).toBe(-1);
    expect(storage.getItem(SCORES_KEY)).toBeNull();
  });

  it("resets to the starter table", () => {
    const port = createLocalHighScores();
    port.record(entry("CAT", 99999));
    port.reset();
    expect(port.read()).toEqual(DEFAULT_HIGH_SCORES);
  });

  it("still runs when storage is absent: nothing persists", () => {
    Object.defineProperty(window, "localStorage", { value: undefined, configurable: true, writable: true });
    const port = createLocalHighScores();
    expect(port.record(entry("CAT", 99999)).rank).toBe(0);
    expect(port.read()).toEqual(DEFAULT_HIGH_SCORES);
  });
});
