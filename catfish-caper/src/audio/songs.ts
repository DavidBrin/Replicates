/**
 * The step sequencer's data and its pure core.
 *
 * A `Song` is a few tracks of one-token-per-step patterns. `songEvents`
 * expands them, exactly and without touching an AudioContext, so the loop
 * logic is testable; `scheduler.ts` is the thin impure layer on top.
 *
 * Token grammar (one token per step):
 *   "A4" "C#5" "Bb3"  start a note
 *   "="               hold the previous note one more step
 *   "-"               rest
 *   "k" "s" "h"       kick, snare, hat (noise tracks)
 *
 * All four tunes are original compositions.
 */
import type { MusicTrack } from "./index";
import { noteToMidi } from "./notes";
import type { EnvShape, VoiceKind } from "./synth";

export type Drum = "k" | "s" | "h";

export interface Track {
  readonly voice: VoiceKind;
  /** 0..15 */
  readonly vol: number;
  readonly env: EnvShape;
  /** Exactly `Song.loopSteps` tokens. */
  readonly pattern: readonly string[];
}

export interface Song {
  readonly id: MusicTrack;
  readonly bpm: number;
  readonly stepsPerBeat: number;
  readonly stepsPerBar: number;
  readonly loopSteps: number;
  /** False for a sting: it plays once and stops. */
  readonly loop: boolean;
  /** Mix level under the music volume (the in-game loop sits low). */
  readonly mix: number;
  readonly tracks: readonly Track[];
}

export interface NoteEvent {
  /** Absolute step (keeps counting past the loop point). */
  readonly step: number;
  readonly track: number;
  readonly voice: VoiceKind;
  /** MIDI pitch, or null for a drum hit. */
  readonly midi: number | null;
  readonly drum: Drum | null;
  /** Length in steps (a note plus its ties). */
  readonly steps: number;
  readonly vol: number;
  readonly env: EnvShape;
}

export function stepSeconds(song: Song): number {
  return 60 / song.bpm / song.stepsPerBeat;
}

interface Slot {
  readonly midi: number | null;
  readonly drum: Drum | null;
  readonly steps: number;
}

const SLOTS = new WeakMap<Track, readonly (Slot | null)[]>();

function isDrum(token: string): token is Drum {
  return token === "k" || token === "s" || token === "h";
}

/** Parses a pattern into note starts (with tie lengths); throws on a bad token. */
function slotsOf(track: Track): readonly (Slot | null)[] {
  const cached = SLOTS.get(track);
  if (cached) return cached;
  const slots: (Slot | null)[] = track.pattern.map(() => null);
  let open = -1;
  track.pattern.forEach((token, i) => {
    if (token === "-") {
      open = -1;
    } else if (token === "=") {
      const head = open >= 0 ? slots[open] : null;
      if (!head) throw new Error(`audio: a tie with nothing to hold at step ${i}`);
      slots[open] = { ...head, steps: head.steps + 1 };
    } else if (isDrum(token)) {
      slots[i] = { midi: null, drum: token, steps: 1 };
      open = -1;
    } else {
      const midi = noteToMidi(token);
      if (midi === null) throw new Error(`audio: bad token "${token}" at step ${i}`);
      slots[i] = { midi, drum: null, steps: 1 };
      open = i;
    }
  });
  SLOTS.set(track, slots);
  return slots;
}

/**
 * Every note that STARTS in steps [from, to), in step order. A looping song
 * wraps by modulo `loopSteps`; a sting yields nothing past its end.
 */
export function songEvents(song: Song, from: number, to: number): NoteEvent[] {
  const events: NoteEvent[] = [];
  for (let step = Math.max(0, from); step < to; step++) {
    if (!song.loop && step >= song.loopSteps) break;
    const at = step % song.loopSteps;
    song.tracks.forEach((track, index) => {
      const slot = slotsOf(track)[at];
      if (!slot) return;
      events.push({
        step,
        track: index,
        voice: track.voice,
        midi: slot.midi,
        drum: slot.drum,
        steps: slot.steps,
        vol: track.vol,
        env: track.env,
      });
    });
  }
  return events;
}

/* ----------------------------------------------------------- authoring --- */

/** "A4:3 -:2 =" style shorthand: `X:n` is a note then n-1 ties, `-:n` n rests. */
function bar(spec: string, steps: number): string[] {
  const out: string[] = [];
  for (const part of spec.trim().split(/\s+/)) {
    const [name = "", count] = part.split(":");
    const n = count === undefined ? 1 : Number(count);
    if (name === "-") out.push(...Array<string>(n).fill("-"));
    else out.push(name, ...Array<string>(n - 1).fill("="));
  }
  if (out.length !== steps) throw new Error(`audio: bar "${spec}" is ${out.length} steps, not ${steps}`);
  return out;
}

function bars(specs: readonly string[], steps: number): string[] {
  return specs.flatMap((s) => bar(s, steps));
}

/* ---------------------------------------------------------------- title --- */

/**
 * Sixteen bars of 6/8 in D Dorian at a dotted-quarter of 84: a swaying sea
 * shanty. One step is a sixteenth, so an eighth is `:2` and a dotted quarter
 * `:6`. Chords: Dm C Dm Am | Dm C G Am | F C G Dm | F C G Am.
 */
const TITLE_STEPS = 12;

const TITLE_LEAD = [
  "A4:3 D5:3 F5:2 E5:2 D5:2",
  "E5:3 C5:3 E5:2 D5:2 C5:2",
  "D5:2 F5:2 A5:2 G5:2 F5:2 E5:2",
  "E5:3 D5:3 C5:6",
  "A4:3 D5:3 F5:2 G5:2 A5:2",
  "G5:3 E5:3 G5:2 F5:2 E5:2",
  "D5:3 G5:3 B4:2 D5:2 G5:2",
  "A5:3 G5:3 E5:3 C5:3",
  "C5:2 F5:2 A5:2 C6:3 A5:1 F5:2",
  "G5:2 E5:2 C5:2 E5:2 G5:4",
  "B5:2 A5:2 G5:2 D5:2 B4:2 D5:2",
  "D5:4 E5:2 F5:6",
  "A5:3 F5:3 C5:3 F5:3",
  "G5:3 E5:3 C5:3 E5:3",
  "D5:2 G5:2 B5:2 A5:2 G5:2 F5:2",
  "E5:4 A4:2 C5:3 E5:3",
];

/** [bass root, bass fifth, arpeggio triad] per bar. */
const TITLE_CHORDS: readonly (readonly [string, string, readonly [string, string, string]])[] = [
  ["D3", "A2", ["D4", "F4", "A4"]],
  ["C3", "G2", ["C4", "E4", "G4"]],
  ["D3", "A2", ["D4", "F4", "A4"]],
  ["A2", "E3", ["A3", "C4", "E4"]],
  ["D3", "A2", ["D4", "F4", "A4"]],
  ["C3", "G2", ["C4", "E4", "G4"]],
  ["G2", "D3", ["G3", "B3", "D4"]],
  ["A2", "E3", ["A3", "C4", "E4"]],
  ["F2", "C3", ["F3", "A3", "C4"]],
  ["C3", "G2", ["C4", "E4", "G4"]],
  ["G2", "D3", ["G3", "B3", "D4"]],
  ["D3", "A2", ["D4", "F4", "A4"]],
  ["F2", "C3", ["F3", "A3", "C4"]],
  ["C3", "G2", ["C4", "E4", "G4"]],
  ["G2", "D3", ["G3", "B3", "D4"]],
  ["A2", "E3", ["A3", "C4", "E4"]],
];

const TITLE_DRUMS = (i: number): string => {
  if (i === 15) return "k:1 -:1 h:1 -:1 h:1 -:1 s:1 -:1 s:1 s:1 s:1 s:1";
  if (i % 4 === 3) return "k:1 -:1 h:1 -:1 h:1 -:1 s:1 -:1 s:1 -:1 s:1 s:1";
  return "k:1 -:1 h:1 -:1 h:1 -:1 s:1 -:1 h:1 -:1 h:1 -:1";
};

const title: Song = {
  id: "title",
  bpm: 84,
  stepsPerBeat: 6,
  stepsPerBar: TITLE_STEPS,
  loopSteps: 16 * TITLE_STEPS,
  loop: true,
  mix: 1,
  tracks: [
    { voice: "p25", vol: 11, env: "pluck", pattern: bars(TITLE_LEAD, TITLE_STEPS) },
    {
      voice: "p12",
      vol: 5,
      env: "fall",
      pattern: bars(
        TITLE_CHORDS.map(([, , [a, b, c]]) => `${a}:2 ${b}:2 ${c}:2 ${b}:2 ${c}:2 ${b}:2`),
        TITLE_STEPS,
      ),
    },
    {
      voice: "wave",
      vol: 12,
      env: "pluck",
      pattern: bars(
        TITLE_CHORDS.map(([root, fifth]) => `${root}:3 -:3 ${fifth}:3 -:3`),
        TITLE_STEPS,
      ),
    },
    { voice: "noise7", vol: 6, env: "fall", pattern: bars(Array.from({ length: 16 }, (_, i) => TITLE_DRUMS(i)), TITLE_STEPS) },
  ],
};

/* ----------------------------------------------------------------- reef --- */

/**
 * Eight sparse bars in E Dorian: a bass note or two, two held pad voices and
 * the odd bubble. Em Em A A | Em D A Em. Mixed low so the sonar and the
 * effects stay readable.
 */
const REEF_STEPS = 16;

const REEF_CHORDS: readonly (readonly [string, string, string, string])[] = [
  // bass root, bass fifth, pad a, pad b
  ["E2", "B2", "G4", "B4"],
  ["E2", "B2", "G4", "B4"],
  ["A2", "E3", "E4", "A4"],
  ["A2", "E3", "E4", "A4"],
  ["E2", "B2", "G4", "B4"],
  ["D3", "A2", "F#4", "A4"],
  ["A2", "E3", "E4", "A4"],
  ["E2", "B2", "G4", "B4"],
];

const reef: Song = {
  id: "reef",
  bpm: 76,
  stepsPerBeat: 4,
  stepsPerBar: REEF_STEPS,
  loopSteps: 8 * REEF_STEPS,
  loop: true,
  mix: 0.5,
  tracks: [
    {
      voice: "wave",
      vol: 11,
      env: "pluck",
      pattern: bars(
        REEF_CHORDS.map(([root, fifth]) => `${root}:6 -:2 ${fifth}:4 -:4`),
        REEF_STEPS,
      ),
    },
    { voice: "pad", vol: 5, env: "hold", pattern: bars(REEF_CHORDS.map(([, , a]) => `${a}:16`), REEF_STEPS) },
    { voice: "pad", vol: 5, env: "hold", pattern: bars(REEF_CHORDS.map(([, , , b]) => `${b}:16`), REEF_STEPS) },
    {
      voice: "p12",
      vol: 4,
      env: "fall",
      pattern: bars(
        [
          "-:16",
          "-:10 B5:1 -:5",
          "-:16",
          "-:6 E6:1 -:9",
          "-:16",
          "-:12 A5:1 -:3",
          "-:16",
          "-:4 G5:1 -:6 B5:1 -:4",
        ],
        REEF_STEPS,
      ),
    },
  ],
};

/* ------------------------------------------------------------- gameOver --- */

/** A three-second sinking line: A G F E D over a low D, a bitter C-sharp below. */
const gameOver: Song = {
  id: "gameOver",
  bpm: 96,
  stepsPerBeat: 4,
  stepsPerBar: 20,
  loopSteps: 20,
  loop: false,
  mix: 1,
  tracks: [
    { voice: "p25", vol: 11, env: "pluck", pattern: bar("A4:3 G4:3 F4:3 E4:3 D4:8", 20) },
    { voice: "p12", vol: 6, env: "pluck", pattern: bar("F4:3 E4:3 D4:3 C4:3 A3:8", 20) },
    { voice: "wave", vol: 12, env: "pluck", pattern: bar("D3:20", 20) },
    { voice: "noise7", vol: 6, env: "fall", pattern: bar("k:1 -:11 k:1 -:7", 20) },
  ],
};

/* ------------------------------------------------------------ highScore --- */

/** Four bright bars in G Mixolydian (G C D G), looping under the name entry. */
const HIGH_STEPS = 16;

const highScore: Song = {
  id: "highScore",
  bpm: 140,
  stepsPerBeat: 4,
  stepsPerBar: HIGH_STEPS,
  loopSteps: 4 * HIGH_STEPS,
  loop: true,
  mix: 0.9,
  tracks: [
    {
      voice: "p25",
      vol: 11,
      env: "pluck",
      pattern: bars(
        [
          "G4:2 B4:2 D5:2 G5:4 D5:2 B4:2 D5:2",
          "C5:2 E5:2 G5:2 C6:4 G5:2 E5:2 G5:2",
          "D5:2 F#5:2 A5:2 D6:4 A5:2 F#5:2 A5:2",
          "B5:2 A5:2 G5:2 F5:2 D5:4 G5:4",
        ],
        HIGH_STEPS,
      ),
    },
    {
      voice: "wave",
      vol: 12,
      env: "pluck",
      pattern: bars(
        [
          "G2:2 -:2 D3:2 -:2 G2:2 -:2 D3:2 -:2",
          "C3:2 -:2 G2:2 -:2 C3:2 -:2 G2:2 -:2",
          "D3:2 -:2 A2:2 -:2 D3:2 -:2 A2:2 -:2",
          "G2:2 -:2 D3:2 -:2 G2:2 -:2 D3:2 -:2",
        ],
        HIGH_STEPS,
      ),
    },
    {
      voice: "noise7",
      vol: 6,
      env: "fall",
      pattern: bars(Array.from({ length: 4 }, () => "k:1 -:3 h:1 -:3 s:1 -:3 h:1 -:1 h:1 -:1"), HIGH_STEPS),
    },
  ],
};

export const SONGS: Readonly<Record<MusicTrack, Song>> = { title, reef, gameOver, highScore };

/* ----------------------------------------------------------------- drums --- */

/** The noise recipes behind the `k`, `s` and `h` tokens (clock in Hz). */
export const DRUM_VOICES: Readonly<
  Record<Drum, { voice: "noise7" | "noise15"; freq: number; freqEnd: number; dur: number; vol: number }>
> = {
  k: { voice: "noise15", freq: 9000, freqEnd: 2500, dur: 0.09, vol: 13 },
  s: { voice: "noise15", freq: 42000, freqEnd: 22000, dur: 0.11, vol: 10 },
  h: { voice: "noise7", freq: 65536, freqEnd: 65536, dur: 0.035, vol: 6 },
};
