import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings } from "./settings.ts";
import { createStore } from "./store.ts";

const memory = (seed: Record<string, string> = {}): Storage => {
  const m = new Map(Object.entries(seed));
  return {
    get length() { return m.size; }, key: () => null, clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k),
  };
};
const boom = (): never => { throw new Error("blocked"); };

describe("store", () => {
  it("round trips and removes", () => {
    const store = createStore(() => shared);
    const shared = memory();
    store.write("a", { n: 1 });
    expect(store.read("a")).toEqual({ n: 1 });
    store.remove("a");
    expect(store.read("a")).toBeUndefined();
  });

  it("reads missing and corrupt values as undefined", () => {
    const shared = memory({ bad: "{not json" });
    const store = createStore(() => shared);
    expect(store.read("none")).toBeUndefined();
    expect(store.read("bad")).toBeUndefined();
  });

  it.each([
    ["blocked", boom],
    ["throwing", () => ({ ...memory(), getItem: boom, setItem: boom, removeItem: boom })],
  ])("never throws when storage is %s", (_, get) => {
    const store = createStore(get);
    expect(store.read("a")).toBeUndefined();
    expect(() => { store.write("a", 1); store.remove("a"); }).not.toThrow();
  });
});

describe("settings", () => {
  it("falls back for anything malformed", () => {
    for (const value of [undefined, null, 3, "x", [], { sound: NaN, coach: "maybe", muted: "yes" }]) {
      expect(parseSettings(value)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it("clamps and rounds levels and keeps good values", () => {
    expect(parseSettings({ sound: 99, music: -3.4, muted: true, coach: "off", motion: "less", haptics: false }))
      .toEqual({ sound: 10, music: 0, muted: true, coach: "off", motion: "less", haptics: false });
  });
});
