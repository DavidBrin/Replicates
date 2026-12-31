/** One recipe per game event and interface sound. */
import type { GameEvent } from "../engine/types.ts";
import { burst, kalimba, tone, type Graph } from "./graph.ts";
import { degreeHz, landRoot } from "./theory.ts";
import type { UiSound } from "./types.ts";

export interface EffectState {
  root: number;
  /** When each constant effect last sounded, to stop a fidgeting thumb chattering. */
  lastCurl: number;
  lastUncurl: number;
}
export const newEffectState = (): EffectState => ({ root: landRoot(0), lastCurl: -1, lastUncurl: -1 });

/** How far the music steps back, and for how long, under a big moment. */
export function duckFor(e: GameEvent): { depth: number; hold: number } | null {
  if (e.type === "leap") return { depth: 0.5, hold: 0.7 };
  if (e.type === "newLand") return { depth: 0.55, hold: 1 };
  if (e.type === "moonstruck" && e.on) return { depth: 0.55, hold: 0.8 };
  if (e.type === "cloud") return { depth: 0.7, hold: 0.5 };
  return null;
}

const GAP = 0.09;
/** Pentatonic steps a firefly chain may climb: about an octave and a half. */
export const FIREFLY_SPAN = 7;

export function playEvent(g: Graph, s: EffectState, e: GameEvent, at: number): void {
  const hz = (degree: number) => degreeHz(s.root, degree);
  switch (e.type) {
    case "curl":
      if (at - s.lastCurl < GAP) return;
      s.lastCurl = at;
      tone(g, "sfx", at, { freq: 170, to: 105, glide: 0.06, peak: 0.17, decay: 0.08 });
      return;
    case "uncurl":
      if (at - s.lastUncurl < GAP) return;
      s.lastUncurl = at;
      burst(g, "sfx", at, { filter: "bandpass", freq: 900, to: 2200, q: 1.6, peak: 0.45, attack: 0.015, decay: 0.07 });
      return;
    case "launch": {
      const push = Math.min(1, e.speed / 1400);
      burst(g, "sfx", at, { filter: "bandpass", freq: 350, to: 900 + 900 * push, q: 1.2, peak: 0.3 + 0.3 * push, attack: 0.05, decay: 0.22 });
      return;
    }
    case "land":
      if (e.grade === "smooth") {
        const climb = Math.min(5, Math.max(0, e.streak - 1));
        kalimba(g, "sfx", at, hz(5 + climb), 0.24);
        kalimba(g, "sfx", at + 0.085, hz(8 + climb), 0.24, true);
        burst(g, "sfx", at, { filter: "lowpass", freq: 700, peak: 0.12, decay: 0.07 });
      } else if (e.grade === "soft") {
        tone(g, "sfx", at, { freq: 190, to: 120, peak: 0.3, decay: 0.13 });
        burst(g, "sfx", at, { filter: "lowpass", freq: 900, peak: 0.2, decay: 0.08 });
      } else {
        tone(g, "sfx", at, { freq: 130, to: 62, peak: 0.45, decay: 0.24 });
        tone(g, "sfx", at, { freq: 300, to: 230, type: "triangle", peak: 0.19, decay: 0.06 });
        burst(g, "sfx", at, { filter: "lowpass", freq: 500, peak: 0.3, decay: 0.11 });
      }
      return;
    case "firefly":
      kalimba(g, "sfx", at, hz(10 + Math.min(FIREFLY_SPAN, Math.max(0, e.chain - 1))), 0.23);
      return;
    case "dew":
      tone(g, "sfx", at, { freq: hz(12), to: hz(17), glide: 0.09, peak: 0.13, decay: 0.2 });
      kalimba(g, "sfx", at + 0.08, hz(15), 0.12);
      return;
    case "cloud":
      burst(g, "sfx", at, { filter: "bandpass", freq: 1500, to: 3600, q: 2.5, peak: 0.19, attack: 0.18, decay: 0.55 });
      for (let i = 0; i < 3; i++) tone(g, "sfx", at + 0.07 * i, { freq: hz(15 + i * 2), peak: 0.07, attack: 0.03, decay: 0.7, detune: 6 - i * 6 });
      // The sun, sinking back: a soft low sigh under the shimmer.
      tone(g, "sfx", at + 0.05, { freq: hz(5), to: hz(0), glide: 0.6, type: "triangle", peak: 0.09, attack: 0.08, decay: 0.7 });
      return;
    case "splash":
      burst(g, "sfx", at, { filter: "lowpass", freq: 3200, to: 300, peak: 0.34, attack: 0.008, decay: 0.45 });
      tone(g, "sfx", at + 0.04, { freq: 420, to: 140, peak: 0.16, decay: 0.16 });
      tone(g, "sfx", at + 0.2, { freq: 250, to: 520, peak: 0.07, decay: 0.09 });
      return;
    case "leap":
      kalimba(g, "sfx", at, hz(5), 0.25, true);
      kalimba(g, "sfx", at + 0.13, hz(8), 0.25, true);
      kalimba(g, "sfx", at + 0.3, hz(10), 0.32, true);
      return;
    case "newLand":
      s.root = landRoot(e.index);
      for (let i = 0; i < 4; i++) kalimba(g, "sfx", at + 0.11 * i, degreeHz(s.root, [5, 8, 10, 12][i]!), 0.2, i === 3);
      return;
    case "moonstruck":
      if (e.on) {
        for (let i = 0; i < 6; i++) kalimba(g, "sfx", at + 0.06 * i, hz(7 + i * 2), 0.15);
        burst(g, "sfx", at, { filter: "bandpass", freq: 700, to: 2800, q: 2, peak: 0.14, attack: 0.3, decay: 0.4 });
      } else {
        kalimba(g, "sfx", at, hz(10), 0.14);
        kalimba(g, "sfx", at + 0.16, hz(7), 0.14);
      }
      return;
    case "asleep":
      if (e.by === "water") {
        // Under it goes: a low swallow, then three bubbles on the way back up.
        tone(g, "sfx", at + 0.05, { freq: 190, to: 62, glide: 0.5, peak: 0.2, attack: 0.02, decay: 0.55 });
        for (let i = 0; i < 3; i++) tone(g, "sfx", at + 0.45 + i * 0.13, { freq: 260 + i * 70, to: 520 + i * 120, peak: 0.075, decay: 0.08 });
        return;
      }
      // A yawn; the music itself closes with a falling phrase.
      tone(g, "sfx", at, { freq: 330, to: 147, glide: 0.9, type: "triangle", peak: 0.14, attack: 0.25, decay: 0.8 });
      burst(g, "sfx", at, { filter: "bandpass", freq: 800, to: 300, q: 1.5, peak: 0.1, attack: 0.3, decay: 0.7 });
      return;
  }
}

export function playUi(g: Graph, s: EffectState, sound: UiSound, at: number): void {
  const hz = (degree: number) => degreeHz(s.root, degree);
  switch (sound) {
    case "press": kalimba(g, "sfx", at, hz(10), 0.17); return;
    case "back": kalimba(g, "sfx", at, hz(7), 0.17); return;
    case "tick": tone(g, "sfx", at, { freq: hz(12), type: "triangle", peak: 0.17, decay: 0.05 }); return;
    case "goal":
      kalimba(g, "sfx", at, hz(10), 0.2);
      kalimba(g, "sfx", at + 0.1, hz(13), 0.22, true);
      return;
    case "unlock":
      for (let i = 0; i < 4; i++) kalimba(g, "sfx", at + 0.1 * i, hz([5, 10, 12, 15][i]!), 0.22, i === 3);
      return;
  }
}
