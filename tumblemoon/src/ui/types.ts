import type { Mode } from "../engine/types.ts";
import type { PeltId } from "../render/inks.ts";
import type { PageView, RunSummary } from "../progress/types.ts";
import type { UiSound } from "../audio/types.ts";

export interface Settings {
  /** 0 to 10. */
  sound: number; music: number;
  muted: boolean;
  coach: "auto" | "on" | "off";
  motion: "auto" | "full" | "less";
  haptics: boolean;
}
export type ScreenName = "title" | "play" | "paused" | "over" | "howto" | "goals" | "settings";

export interface InkChoice { id: PeltId; name: string; unlocked: boolean; unlockPage: number | null; selected: boolean }

/** Read fresh every time a screen opens, so the interface never holds stale data. */
export interface UiModel {
  settings: Settings;
  best: number; bestMetres: number; multiplier: number;
  tonight: { date: string; best: number } | null;
  moonPhaseName: string;
  pages: PageView[];
  inks: InkChoice[];
  summary: RunSummary | null;
  /** Why the last run ended, one plain sentence. */
  ending: string;
  canHaptics: boolean;
}
export interface UiActions {
  start(mode: Mode): void;
  pause(): void; resume(): void; restart(): void; quit(): void;
  changeSettings(patch: Partial<Settings>): void;
  choosePelt(id: PeltId): void;
  eraseProgress(): void;
  /** Resolves false if the clipboard refused; the interface then shows the text to select. */
  copyResult(): Promise<{ ok: boolean; text: string }>;
  sound(sound: UiSound): void;
  /** Draws a pangolin swatch, curled 0 to 1, for the ink choices on the Goals screen. */
  drawPelt(canvas: HTMLCanvasElement, id: PeltId, curl: number): void;
  /** Runs the small self-playing demo into a canvas; `onHold` fires as the bot presses. Returns stop. */
  demo(canvas: HTMLCanvasElement, onHold: (holding: boolean) => void): () => void;
}
export interface HudView {
  mode: Mode; score: number; metres: number; multiplier: number;
  /** 0 to 3 pips; while moonstruck, `moon` is the remaining share 0 to 1. */
  streak: number; moonstruck: boolean; moon: number;
  landName: string;
  /** Positive: ahead of the ghost, in metres. Null when there is none. */
  ghostLead: number | null;
}
export interface Ui {
  readonly screen: ScreenName;
  /** Panels (howto, goals, inks, settings) return to whichever screen opened them. */
  show(screen: ScreenName): void;
  /** Called every frame while playing; must only touch the DOM when a value changed. */
  hud(view: HudView): void;
  /** A land's name, a goal finished mid-run, or a warning of water ahead. */
  announce(text: string, kind: "land" | "goal" | "water"): void;
}
/**
 * `ui/index.ts` exports `createUi: CreateUi`. Who owns what:
 * - The interface opens and closes the three panels (howto, goals, settings) itself, and owns the
 *   keys Esc (close a panel; in play, pause; when paused, resume), P (pause or resume) and M
 *   (mute, through `changeSettings`). Every other change of screen comes from the session
 *   calling `show`.
 * - The root lets pointers through to the canvas during play, except the pause and mute buttons,
 *   and after `show("play")` no control keeps focus: Space must roll, not press a button.
 * - It re-reads `model()` after every `changeSettings`, `choosePelt` and `eraseProgress`.
 * - In Stroll the HUD shows distance only.
 */
export type CreateUi = (root: HTMLElement, model: () => UiModel, actions: UiActions) => Ui;
