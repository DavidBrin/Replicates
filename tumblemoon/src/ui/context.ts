import type { UiSound } from "../audio/types.ts";
import type { ScreenName, Settings, UiActions, UiModel } from "./types.ts";

export type PanelName = Extract<ScreenName, "howto" | "goals" | "settings">;

/** What a screen may ask of the interface around it. */
export interface Context {
  model(): UiModel;
  actions: UiActions;
  open(panel: PanelName): void;
  close(): void;
  change(patch: Partial<Settings>): void;
  toggleMute(): void;
  sound(sound: UiSound): void;
  /** Spoken by screen readers. */
  say(text: string): void;
  /** True when the player or the device asks for less motion. */
  calm(): boolean;
}

export interface Screen {
  el: HTMLElement;
  /** Fill in everything that depends on the model. Runs before the screen appears and after changes. */
  refresh(): void;
  /** Runs once the screen is visible and has a size. */
  shown?(): void;
  hidden?(): void;
  /** What takes focus when the screen opens; the screen itself if absent. */
  first?(): HTMLElement;
}
