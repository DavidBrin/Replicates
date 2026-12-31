import type { GameEvent } from "../engine/types.ts";
export interface AudioFrame {
  playing: boolean;
  /** Speed over the engine's top speed, 0 to 1. */
  speed: number;
  grounded: boolean; curled: boolean; inWater: boolean; moonstruck: boolean;
  /** The run is over and the pangolin sleeps. */
  asleep: boolean;
  /** dawnCloseness, 0 to 1. */
  dawn: number;
  landIndex: number;
  /** How fast the world runs, 1 and up. The music keeps up with it. */
  tempo: number;
}
export type UiSound = "press" | "back" | "tick" | "goal" | "unlock";
/** `audio/index.ts` exports `createAudio(options?: { createContext?: () => AudioContext }): GameAudio`. */
export interface GameAudio {
  /** Call inside a user gesture. Safe to call every time. */
  unlock(): void;
  /** 0 to 1 each. */
  setVolumes(volumes: { sound: number; music: number }): void;
  notify(events: readonly GameEvent[]): void;
  /** Once per drawn frame. Must be cheap. */
  frame(frame: AudioFrame): void;
  ui(sound: UiSound): void;
  suspend(): void;
  resume(): void;
  dispose(): void;
}
