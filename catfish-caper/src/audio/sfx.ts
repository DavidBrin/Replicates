/**
 * Sound effects: engine events in, recipes out.
 *
 * `cuesFor` is pure — events to cues, at most one cue per event kind, the
 * loudest candidate winning — and `recipeFor` is pure too, so the whole
 * mapping is testable without an AudioContext. Every recipe is our own
 * composition from the Game Boy–style voices in `synth.ts`; offsets and
 * durations are in seconds, volumes on the 0..15 chip scale.
 */
import type { GameEvent, GameEventType } from "@/engine";
import { hz } from "./notes";
import type { EnvShape, VoiceKind } from "./synth";

export type RecipeId =
  | "munchA"
  | "munchB"
  | "catnip"
  | "gulp"
  | "sweep"
  | "faint"
  | "levelStart"
  | "levelClear"
  | "extraLife"
  | "treasure"
  | "inkWhoosh"
  | "frenzySting"
  | "huntBloop";

export interface SfxCue {
  readonly id: RecipeId;
  /** Chain step 0..3 for the gulp, stage 0..1 for the frenzy sting, else 0. */
  readonly variant: number;
}

/** One voice of a recipe, relative to the moment the recipe is played. */
export interface RecipeTone {
  readonly voice: VoiceKind;
  /** Seconds after the cue. */
  readonly at: number;
  readonly dur: number;
  readonly freq: number;
  readonly freqEnd?: number;
  readonly vol: number;
  readonly env?: EnvShape;
  readonly vibrato?: { readonly rate: number; readonly depth: number };
}

export interface Recipe {
  readonly tones: readonly RecipeTone[];
  /** Seconds until the last tone is done. */
  readonly length: number;
}

/* --------------------------------------------------------- the mapping --- */

interface Candidate {
  readonly cue: SfxCue;
  /** Larger is louder; the biggest candidate of one event kind plays. */
  readonly weight: number;
}

function candidateFor(event: GameEvent): Candidate | null {
  switch (event.type) {
    case "crumbEaten":
      // Alternate two bloops so a run of crumbs reads as chewing.
      return { cue: { id: event.eatenThisLevel % 2 === 0 ? "munchA" : "munchB", variant: 0 }, weight: 0 };
    case "catnipEaten":
      return { cue: { id: "catnip", variant: 0 }, weight: 0 };
    case "sharkEaten": {
      const step = Math.min(3, Math.max(0, event.chain - 1));
      return { cue: { id: "gulp", variant: step }, weight: step };
    }
    case "sweep":
      return { cue: { id: "sweep", variant: 0 }, weight: event.points };
    case "faint":
      return { cue: { id: "faint", variant: 0 }, weight: 0 };
    case "levelStarted":
      return { cue: { id: "levelStart", variant: 0 }, weight: 0 };
    case "levelCleared":
      return { cue: { id: "levelClear", variant: 0 }, weight: 0 };
    case "extraLife":
      return { cue: { id: "extraLife", variant: 0 }, weight: 0 };
    case "bonusEaten":
      return { cue: { id: "treasure", variant: 0 }, weight: event.points };
    case "inkReleased":
      return { cue: { id: "inkWhoosh", variant: 0 }, weight: 0 };
    case "frenzy":
      return { cue: { id: "frenzySting", variant: event.stage === 2 ? 1 : 0 }, weight: event.stage };
    case "waveChanged":
      return event.mode === "hunt" ? { cue: { id: "huntBloop", variant: 0 }, weight: 0 } : null;
    default:
      // play, dazeWarning, dazeEnded (the ambience owns the daze sound),
      // sharkReleased, sharkHome, bonusAppeared, bonusPopped, inkFaded,
      // catCaught (the faint follows it), lifeLost, gameOver (a music sting).
      return null;
  }
}

/**
 * The cues one tick's events call for: at most one per event kind, the loudest
 * candidate winning (ties go to the first), in order of first appearance.
 */
export function cuesFor(events: readonly GameEvent[]): SfxCue[] {
  const best = new Map<GameEventType, Candidate>();
  for (const event of events) {
    const candidate = candidateFor(event);
    if (!candidate) continue;
    const held = best.get(event.type);
    if (!held || candidate.weight > held.weight) best.set(event.type, candidate);
  }
  return [...best.values()].map((c) => c.cue);
}

/* ------------------------------------------------------------ recipes --- */

const tone = (t: RecipeTone): RecipeTone => t;

/** A run of equal-length notes on one voice. */
function run(
  voice: VoiceKind,
  names: readonly string[],
  each: number,
  vol: number,
  from = 0,
  env: EnvShape = "pluck",
): RecipeTone[] {
  return names.map((name, i) => tone({ voice, at: from + i * each, dur: each * 0.95, freq: hz(name), vol, env }));
}

function lengthOf(tones: readonly RecipeTone[]): number {
  return tones.reduce((max, t) => Math.max(max, t.at + t.dur), 0);
}

function make(tones: readonly RecipeTone[]): Recipe {
  return { tones, length: lengthOf(tones) };
}

/** Semitones to a ratio. */
const semis = (n: number) => 2 ** (n / 12);

function build(cue: SfxCue): Recipe {
  switch (cue.id) {
    case "munchA":
      return make([tone({ voice: "p25", at: 0, dur: 0.06, freq: 440, freqEnd: 660, vol: 12, env: "fall" })]);
    case "munchB":
      return make([tone({ voice: "p25", at: 0, dur: 0.06, freq: 392, freqEnd: 587, vol: 12, env: "fall" })]);
    case "catnip":
      return make([...run("p50", ["D5", "F5", "A5", "D6"], 0.04, 12), ...run("p12", ["D6"], 0.1, 6, 0.16, "fall")]);
    case "gulp": {
      const r = semis(2 * cue.variant);
      return make([
        tone({ voice: "p50", at: 0, dur: 0.12, freq: 220 * r, freqEnd: 880 * r, vol: 12, env: "fall" }),
        tone({ voice: "noise7", at: 0, dur: 0.06, freq: 24000, freqEnd: 12000, vol: 9, env: "fall" }),
        // The last step of a chain gets a bright tag so it reads as the biggest.
        ...(cue.variant === 3
          ? [tone({ voice: "p12", at: 0.12, dur: 0.1, freq: 880 * r, freqEnd: 1320 * r, vol: 9, env: "fall" })]
          : []),
      ]);
    }
    case "sweep":
      return make([
        ...run("p50", ["G5", "B5", "D6", "G6"], 0.055, 12),
        tone({ voice: "p50", at: 0.22, dur: 0.4, freq: hz("G5"), vol: 11, env: "pluck" }),
        tone({ voice: "p25", at: 0.22, dur: 0.4, freq: hz("D6"), vol: 10, env: "pluck" }),
        tone({ voice: "wave", at: 0.22, dur: 0.4, freq: hz("G3"), vol: 13, env: "pluck" }),
      ]);
    case "faint":
      return make([
        tone({
          voice: "p25",
          at: 0,
          dur: 0.9,
          freq: 880,
          freqEnd: 110,
          vol: 11,
          env: "hold",
          vibrato: { rate: 6, depth: 0.03 },
        }),
        tone({ voice: "p25", at: 0.92, dur: 0.1, freq: hz("A3"), vol: 10, env: "fall" }),
        tone({ voice: "p25", at: 1.03, dur: 0.1, freq: hz("F3"), vol: 10, env: "fall" }),
        tone({ voice: "p25", at: 1.14, dur: 0.12, freq: hz("D3"), vol: 10, env: "fall" }),
        tone({ voice: "noise15", at: 1.28, dur: 0.12, freq: 20000, freqEnd: 6000, vol: 11, env: "fall" }),
      ]);
    case "levelStart":
      return make([
        ...run("p50", ["D5", "F5", "A5", "G5", "D6"], 0.11, 11),
        tone({ voice: "wave", at: 0, dur: 0.3, freq: hz("D3"), vol: 13, env: "pluck" }),
        tone({ voice: "wave", at: 0.33, dur: 0.3, freq: hz("A2"), vol: 13, env: "pluck" }),
        tone({ voice: "wave", at: 0.66, dur: 0.5, freq: hz("D3"), vol: 13, env: "pluck" }),
      ]);
    case "levelClear":
      return make([
        ...run("p50", ["D5", "E5", "F5", "G5", "A5", "B5", "C6", "D6"], 0.06, 11),
        tone({ voice: "p50", at: 0.5, dur: 0.5, freq: hz("D5"), vol: 10, env: "pluck" }),
        tone({ voice: "p25", at: 0.5, dur: 0.5, freq: hz("A5"), vol: 10, env: "pluck" }),
        tone({ voice: "wave", at: 0.5, dur: 0.5, freq: hz("D3"), vol: 13, env: "pluck" }),
      ]);
    case "extraLife": {
      const trill = ["D5", "F5", "A5", "D6", "F6", "A6"];
      return make([...run("p12", trill, 0.05, 11, 0, "fall"), ...run("p12", trill, 0.05, 11, 0.36, "fall")]);
    }
    case "treasure":
      return make([
        tone({ voice: "p12", at: 0, dur: 0.09, freq: hz("E6"), vol: 11, env: "fall" }),
        tone({ voice: "p12", at: 0.09, dur: 0.12, freq: hz("A6"), vol: 11, env: "fall" }),
        // An echo, a third as loud.
        tone({ voice: "p12", at: 0.12, dur: 0.09, freq: hz("E6"), vol: 4, env: "fall" }),
        tone({ voice: "p12", at: 0.21, dur: 0.12, freq: hz("A6"), vol: 4, env: "fall" }),
      ]);
    case "inkWhoosh":
      return make([
        tone({ voice: "noise15", at: 0, dur: 0.38, freq: 52000, freqEnd: 7000, vol: 10, env: "fall" }),
      ]);
    case "frenzySting": {
      const lift = cue.variant === 1 ? semis(4) : 1;
      return make([
        tone({ voice: "p25", at: 0, dur: 0.07, freq: hz("A3") * lift, vol: 11, env: "fall" }),
        tone({ voice: "p25", at: 0.08, dur: 0.12, freq: hz("D4") * lift, vol: 11, env: "fall" }),
      ]);
    }
    case "huntBloop":
      return make([tone({ voice: "wave", at: 0, dur: 0.14, freq: 124, freqEnd: 82, vol: 13, env: "fall" })]);
  }
}

const CACHE = new Map<string, Recipe>();

/** The recipe for a cue (memoised; recipes are immutable data). */
export function recipeFor(cue: SfxCue): Recipe {
  const key = `${cue.id}:${cue.variant}`;
  let recipe = CACHE.get(key);
  if (!recipe) {
    recipe = build(cue);
    CACHE.set(key, recipe);
  }
  return recipe;
}

/* ---------------------------------------------------------------- ui ---- */

export type UiSoundName = "move" | "select" | "back" | "pause" | "text" | "deny";

export function uiRecipe(sound: UiSoundName): Recipe {
  switch (sound) {
    case "move":
      return make([tone({ voice: "p50", at: 0, dur: 0.02, freq: 880, vol: 9, env: "fall" })]);
    case "select":
      return make([
        tone({ voice: "p50", at: 0, dur: 0.035, freq: 660, vol: 10, env: "hold" }),
        tone({ voice: "p50", at: 0.035, dur: 0.05, freq: 990, vol: 10, env: "fall" }),
      ]);
    case "back":
      return make([
        tone({ voice: "p50", at: 0, dur: 0.035, freq: 660, vol: 9, env: "hold" }),
        tone({ voice: "p50", at: 0.035, dur: 0.05, freq: 440, vol: 9, env: "fall" }),
      ]);
    case "pause":
      return make([tone({ voice: "p50", at: 0, dur: 0.06, freq: 330, freqEnd: 247, vol: 10, env: "fall" })]);
    case "text":
      return make([tone({ voice: "p25", at: 0, dur: 0.018, freq: 1320, vol: 6, env: "fall" })]);
    case "deny":
      return make([
        tone({ voice: "p25", at: 0, dur: 0.05, freq: 196, vol: 11, env: "hold" }),
        tone({ voice: "p25", at: 0.06, dur: 0.07, freq: 147, vol: 11, env: "fall" }),
      ]);
  }
}

/* ------------------------------------------------------------ ambient --- */

/** Sonar ping interval, ms: 1,200 with every crumb left, 450 with none. */
export function sonarIntervalMs(crumbsLeft: number): number {
  const k = Math.min(1, Math.max(0, Number.isFinite(crumbsLeft) ? crumbsLeft : 1));
  return 450 + (1200 - 450) * k;
}

/** The flee throb: 6 Hz, or 12 Hz in the warning. */
export function throbIntervalMs(ending: boolean): number {
  return ending ? 1000 / 12 : 1000 / 6;
}

export function sonarPing(): Recipe {
  return make([tone({ voice: "pad", at: 0, dur: 0.22, freq: 587, freqEnd: 523, vol: 7, env: "fall" })]);
}

export function throbPulse(ending: boolean): Recipe {
  const gate = throbIntervalMs(ending) / 1000;
  return make([tone({ voice: "p12", at: 0, dur: gate * 0.55, freq: 165, vol: 8, env: "hold" })]);
}
