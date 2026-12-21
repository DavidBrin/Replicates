/**
 * Every line of text the game shows outside the HUD (SPEC §7). Text boxes
 * hold at most 2 lines of 24 characters; `text.test.ts` enforces it, because
 * the renderer clips rather than wraps.
 *
 * PLACEHOLDER — the content slice (S2) replaces the bodies below with the
 * final copy. The exported names and types are the contract.
 */
import type { SharkKind, ZoneId } from "@/engine";

/** A subject of the Field Guide (how-to-play) pages. */
export type GuideSubject = "cat" | "food" | "catnip" | "ink" | "bonus" | "current" | SharkKind;

export interface GuidePage {
  readonly subject: GuideSubject;
  /** Upper case, at most 14 characters. */
  readonly title: string;
  /** One or more text-box pages of up to 2 lines × 24 characters. */
  readonly boxes: readonly (readonly string[])[];
}

/** The opening story: text-box pages of up to 2 lines × 24 characters. */
export const STORY_PAGES: readonly (readonly string[])[] = [];

export const GUIDE_PAGES: readonly GuidePage[] = [];

/** Upper case, at most 14 characters: shown on the zone card. */
export const ZONE_NAMES: Readonly<Record<ZoneId, string>> = {
  shallows: "SHALLOWS",
  kelp: "KELP FOREST",
  wreck: "SHIPWRECK",
  trench: "TRENCH",
};

/** One of these is shown (by level, cycling) in the text box after a clear. */
export const LEVEL_CLEAR_LINES: readonly (readonly string[])[] = [];
