/**
 * The audio layer's public API (SPEC §4.1, §8.8). Every sound is synthesised
 * at runtime from Game Boy–style voices — two pulse channels with selectable
 * duty, a 32-step wave channel and LFSR noise — and every tune is original.
 * No audio file exists in the repository.
 *
 * Silence is a supported mode: with no AudioContext (SSR, jsdom, a refused
 * constructor) or before `unlock()`, every method is a quiet no-op.
 */
import type { GameEvent } from "@/engine";

export type MusicTrack =
  /** The title-screen theme. */
  | "title"
  /** The quiet in-game loop under the sonar (one per zone feel, same track). */
  | "reef"
  /** The game-over sting, played once. */
  | "gameOver"
  /** The high-score fanfare under the name entry. */
  | "highScore";

export type UiSound =
  | "move"
  | "select"
  | "back"
  | "pause"
  /** One typewriter blip per revealed character group in a text box. */
  | "text"
  /** A refused action (a disabled menu item, a full name). */
  | "deny";

export interface Volumes {
  /** 0..1 */
  readonly sfx: number;
  /** 0..1 */
  readonly music: number;
}

/** The continuous in-play state the ambient layer follows every tick. */
export interface Ambience {
  /** True while a level is actually being played (not paused, not on a menu). */
  readonly playing: boolean;
  /** Crumbs left / crumbs at level start, 0..1 — the sonar pings faster as it falls. */
  readonly crumbsLeft: number;
  /** True while any shark is dazed: the throbbing flee loop replaces the sonar. */
  readonly dazed: boolean;
  /** True in the last stretch of a daze: the flee loop doubles its rate. */
  readonly dazeEnding: boolean;
}

export interface GameAudio {
  /**
   * Creates or resumes the AudioContext. Call it from inside a user-gesture
   * handler (keydown, pointerdown); browsers start audio suspended.
   */
  unlock(): void;
  /** True once a context exists and is running. */
  readonly unlocked: boolean;
  /** Plays the sounds one tick's engine events call for (at most one per kind). */
  handleEvents(events: readonly GameEvent[]): void;
  ui(sound: UiSound): void;
  /** Starts `track` (restarting nothing if it is already playing); null stops music. */
  music(track: MusicTrack | null): void;
  /** Called once per tick with the play state; drives the sonar and flee loops. */
  ambience(state: Ambience): void;
  setVolumes(volumes: Volumes): void;
  /** Pause everything (tab hidden, game paused) and pick up where it left off. */
  suspend(): void;
  resume(): void;
  dispose(): void;
}

export interface AudioOptions {
  /** Injected so tests pass a fake and nothing is constructed during SSR. */
  readonly contextFactory?: () => AudioContext;
  readonly volumes?: Volumes;
}

export function createAudio(options?: AudioOptions): GameAudio {
  void options;
  throw new Error("audio: createAudio is not implemented yet");
}
