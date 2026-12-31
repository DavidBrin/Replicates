/**
 * The score: a pure function of bar number and mood, so it is repeatable and testable.
 * 12/8 with two interlocking hands. Table lengths (5, 7, 3, 4) are coprime, so the
 * same phrase does not come round for hundreds of phrases.
 */
export const BPM = 92;
export const STEPS_PER_BAR = 12;
export const STEP_SECONDS = 60 / BPM / 3;
export const BARS_PER_PHRASE = 4;

export interface Layers {
  /** Menu or pause: only a hint of the tune. */
  sparse: boolean;
  right: boolean;
  answer: boolean;
  shaker: boolean;
  /** Dawn is near: half the density. */
  thin: boolean;
}
export type Part = "bass" | "right" | "answer" | "shaker";
export interface Note { step: number; part: Part; degree: number; velocity: number; }

type Cell = readonly (readonly [step: number, degree: number])[];

/** Bar roots, one phrase each. */
const PROGRESSIONS = [[0, 0, 3, 2], [0, 4, 3, 0], [2, 2, 0, 1], [0, 3, 4, 2], [3, 3, 0, 0]] as const;
const THUMB: readonly Cell[] = [
  [[0, 0], [6, 2]],
  [[0, 0], [3, 3], [6, 0], [9, 2]],
  [[0, 0], [5, 3], [6, 2]],
];
/** Mostly between the thumb's beats: that is what makes the two hands interlock. */
const RIGHT: readonly Cell[] = [
  [[2, 2], [4, 3], [8, 5], [10, 3]],
  [[1, 3], [2, 5], [5, 2], [8, 3], [11, 2]],
  [[2, 5], [4, 3], [7, 2], [10, 0]],
  [[3, 4], [4, 5], [8, 3], [9, 2], [11, 3]],
  [[2, 0], [5, 2], [8, 3]],
  [[1, 5], [4, 4], [7, 3], [8, 2], [10, 3]],
  [[4, 2], [10, 5]],
];
/** The high line answers in the back half of a phrase (bars 3 and 4). */
const ANSWERS: readonly (readonly [Cell, Cell])[] = [
  [[[6, 4], [9, 3]], [[0, 2], [3, 0]]],
  [[[7, 2], [8, 3], [10, 5]], [[6, 3]]],
  [[[3, 5], [9, 4]], [[3, 3], [6, 2], [9, 0]]],
];
const RIGHT_OCTAVE = 10;
const ANSWER_OCTAVE = 15;

export function barNotes(bar: number, layers: Layers): Note[] {
  const phrase = Math.floor(bar / BARS_PER_PHRASE);
  const inPhrase = bar % BARS_PER_PHRASE;
  const root = PROGRESSIONS[phrase % PROGRESSIONS.length]![inPhrase]!;
  const notes: Note[] = [];
  const add = (part: Part, step: number, degree: number, velocity: number) => notes.push({ part, step, degree, velocity });
  const pattern = RIGHT[(phrase + (inPhrase === 1 ? 2 : 0)) % RIGHT.length]!;

  if (layers.sparse) {
    add("bass", 0, root, 0.75);
    if (inPhrase % 2 === 0) for (let i = 0; i < pattern.length; i += 2) {
      add("right", pattern[i]![0], root + pattern[i]![1] + RIGHT_OCTAVE, 0.45);
    }
    return notes;
  }

  for (const [step, degree] of THUMB[phrase % THUMB.length]!) {
    if (layers.thin && step % 6 !== 0) continue;
    add("bass", step, root + degree, step === 0 ? 1 : 0.7);
  }
  if (layers.right) {
    // The hand lifts at the end of each phrase, and for a whole bar every eighth phrase.
    const breath = phrase % 8 === 6 && inPhrase % 2 === 1;
    let i = 0;
    for (const [step, degree] of pattern) {
      const n = i++;
      if (breath || (inPhrase === 3 && step >= 6) || (layers.thin && n % 2 === 1)) continue;
      add("right", step, root + degree + RIGHT_OCTAVE, n === 0 ? 0.8 : 0.62);
    }
  }
  if (layers.answer && inPhrase >= 2 && phrase % 4 !== 3) {
    let i = 0;
    for (const [step, degree] of ANSWERS[phrase % ANSWERS.length]![inPhrase - 2]!) {
      if (layers.thin && i++ % 2 === 1) continue;
      add("answer", step, root + degree + ANSWER_OCTAVE, 0.55);
    }
  }
  if (layers.shaker) {
    for (let step = 0; step < STEPS_PER_BAR; step += layers.thin ? 2 : 1) add("shaker", step, 0, step % 3 === 0 ? 1 : 0.5);
  }
  return notes;
}
