/**
 * Player settings (SPEC §7.6, §9). The port is an interface in domain words
 * with its defaults beside it; the localStorage adapter lives in
 * `src/adapters/localStorage/settings.ts`.
 */

export type TouchScheme = "dpad" | "swipe";

/** Simulation rate as a percentage of 60 ticks a second (SPEC §7.6). */
export type GameSpeed = 100 | 85 | 70;

export interface Settings {
  /** 0..10 */
  readonly sfxVolume: number;
  /** 0..10 */
  readonly musicVolume: number;
  /** Touch devices only; keyboard and gamepad always work. */
  readonly touch: TouchScheme;
  /** "auto" follows prefers-reduced-motion. */
  readonly reduceEffects: "auto" | "on" | "off";
  readonly speed: GameSpeed;
  /** Vibrate on a catch / a shark eaten, where the device can. */
  readonly haptics: boolean;
  /** The opening story has been shown once; NEW GAME skips it afterwards. */
  readonly seenStory: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  sfxVolume: 7,
  musicVolume: 5,
  touch: "dpad",
  reduceEffects: "auto",
  speed: 100,
  haptics: true,
  seenStory: false,
};

export interface SettingsPort {
  read(): Settings;
  write(next: Settings): void;
  /** Called after every write, by any component; returns an unsubscribe. */
  subscribe(listener: (settings: Settings) => void): () => void;
}
