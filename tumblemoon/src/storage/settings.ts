import type { Settings } from "../ui/types.ts";

export const DEFAULT_SETTINGS: Settings = { sound: 7, music: 6, muted: false, coach: "auto", motion: "auto", haptics: true };

export function parseSettings(value: unknown): Settings {
  const v = (value && typeof value === "object" ? value : {}) as Partial<Record<keyof Settings, unknown>>;
  const level = (n: unknown, or: number) => (typeof n === "number" && Number.isFinite(n) ? Math.min(10, Math.max(0, Math.round(n))) : or);
  const oneOf = <T extends string>(x: unknown, all: readonly T[], or: T) => (all.includes(x as T) ? (x as T) : or);
  const flag = (x: unknown, or: boolean) => (typeof x === "boolean" ? x : or);
  const d = DEFAULT_SETTINGS;
  return {
    sound: level(v.sound, d.sound), music: level(v.music, d.music), muted: flag(v.muted, d.muted),
    coach: oneOf(v.coach, ["auto", "on", "off"], d.coach), motion: oneOf(v.motion, ["auto", "full", "less"], d.motion),
    haptics: flag(v.haptics, d.haptics),
  };
}
