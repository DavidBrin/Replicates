/** Turns the score into scheduled notes, one step at a time on the audio clock. */
import { burst, cutBus, kalimba, type Graph } from "./graph.ts";
import { barNotes, STEP_SECONDS, STEPS_PER_BAR, type Layers, type Note } from "./piece.ts";
import { degreeHz, landRoot } from "./theory.ts";

/** What the game is doing now; read only at bar lines, except for the tempo. */
export interface Mood {
  playing: boolean;
  speed: number;
  moonstruck: boolean;
  dawn: number;
  landIndex: number;
  tempo: number;
}
export const newMood = (): Mood => ({ playing: false, speed: 0, moonstruck: false, dawn: 0, landIndex: 0, tempo: 1 });

export const RIGHT_AT = 0.25;
export const ANSWER_AT = 0.55;
/** A layer leaves a little below where it entered, so hovering at the line does not flap. */
const SLACK = 0.05;
export const THIN_AT = 0.6;
/** Later than this and the step is dropped: no burst of stale notes after a stall. */
const LATE = 0.05;
const RESTART_DELAY = 0.08;

const LEVEL = { bass: 0.33, right: 0.52, answer: 0.32, shaker: 0.12 } as const;

export interface Music {
  step: number;
  next: number;
  bar: Note[];
  layers: Layers;
  root: number;
  asleep: boolean;
}

export const newMusic = (): Music => ({
  step: 0, next: 0, bar: [], root: landRoot(0), asleep: false,
  layers: { sparse: true, right: false, answer: false, shaker: false, thin: false },
});

export function layersFor(mood: Mood, was: Layers): Layers {
  const on = mood.playing;
  return {
    sparse: !on,
    right: on && mood.speed >= RIGHT_AT - (was.right ? SLACK : 0),
    answer: on && mood.speed >= ANSWER_AT - (was.answer ? SLACK : 0),
    shaker: on && mood.moonstruck,
    thin: on && mood.dawn > THIN_AT,
  };
}

function sound(g: Graph, root: number, note: Note, at: number): void {
  const level = LEVEL[note.part] * note.velocity;
  if (note.part === "shaker") {
    burst(g, "music", at, { filter: "highpass", freq: 3800, peak: level, attack: 0.008, decay: 0.05 });
    return;
  }
  kalimba(g, "music", at, degreeHz(root, note.degree), level, note.part === "bass" && note.step === 0);
}

/** Schedule every step that starts before `until`. */
export function scheduleMusic(g: Graph, m: Music, mood: Mood, now: number, until: number): void {
  if (m.asleep) return;
  if (m.next < now - LATE) m.next = now + RESTART_DELAY;
  while (m.next < until) {
    const inBar = m.step % STEPS_PER_BAR;
    if (inBar === 0 || m.bar.length === 0) {
      m.layers = layersFor(mood, m.layers);
      m.root = landRoot(mood.landIndex);
      m.bar = barNotes(Math.floor(m.step / STEPS_PER_BAR), m.layers);
    }
    // The middle eighth of each triplet drags a touch: the lilt.
    const at = m.next + (inBar % 3 === 1 ? 0.012 : 0);
    for (const note of m.bar) if (note.step === inBar) sound(g, m.root, note, at);
    m.step++;
    m.next += STEP_SECONDS / mood.tempo;
  }
}

/** A slow falling phrase, then nothing until the pangolin wakes. */
export function fallAsleep(g: Graph, m: Music, at: number): void {
  if (m.asleep) return;
  m.asleep = true;
  cutBus(g, "music", at);
  let t = at + 0.5;
  const phrase = [13, 12, 10, 8, 7, 5];
  phrase.forEach((degree, i) => {
    kalimba(g, "music", t, degreeHz(m.root, degree), 0.3 - i * 0.022);
    t += 0.48 + i * 0.11;
  });
  kalimba(g, "music", t + 0.2, degreeHz(m.root, 0), 0.32);
}

export function wake(g: Graph | null, m: Music, now: number): void {
  if (!m.asleep) return;
  // The rest of the lullaby is already scheduled; it must not play over a new run.
  if (g) cutBus(g, "music", now);
  m.asleep = false;
  m.step = 0;
  m.bar = [];
  m.next = now + RESTART_DELAY;
}
