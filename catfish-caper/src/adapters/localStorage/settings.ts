/**
 * The Settings port over localStorage (SPEC §6: `catfish-caper:settings:v1`).
 *
 * A read merges what is stored over `DEFAULT_SETTINGS` field by field, and a
 * field that is missing, of the wrong type or out of range takes its default.
 * So a hand-edited or half-written value costs the player one setting, never
 * the whole set, and never a crash.
 */
import { DEFAULT_SETTINGS, type GameSpeed, type Settings, type SettingsPort } from "@/ports/settings";

import { createChannel, readJson, writeJson } from "./store";

export const SETTINGS_KEY = "catfish-caper:settings:v1";

const SPEEDS: readonly GameSpeed[] = [100, 85, 70];

function volume(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 10 ? value : fallback;
}

function oneOf<T>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/** Any stored value to a whole, valid `Settings`. Exported for the tests. */
export function sanitiseSettings(raw: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return d;
  const r = raw as Record<string, unknown>;
  return {
    sfxVolume: volume(r.sfxVolume, d.sfxVolume),
    musicVolume: volume(r.musicVolume, d.musicVolume),
    touch: oneOf(r.touch, ["dpad", "swipe"] as const, d.touch),
    reduceEffects: oneOf(r.reduceEffects, ["auto", "on", "off"] as const, d.reduceEffects),
    speed: oneOf(r.speed, SPEEDS, d.speed),
    haptics: bool(r.haptics, d.haptics),
    seenStory: bool(r.seenStory, d.seenStory),
  };
}

/**
 * One shared channel for the whole page: the runner writes, and the touch deck
 * (which shows or hides its D-pad by `touch`) hears it.
 */
const channel = createChannel<Settings>();

export function createLocalSettings(): SettingsPort {
  return {
    read: () => sanitiseSettings(readJson(SETTINGS_KEY)),
    write(next) {
      const clean = sanitiseSettings(next);
      writeJson(SETTINGS_KEY, clean);
      channel.emit(clean);
    },
    subscribe: (listener) => channel.subscribe(listener),
  };
}
