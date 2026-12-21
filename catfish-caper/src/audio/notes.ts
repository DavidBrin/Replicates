/** Note names to pitch. Pure, so the sequencer and the recipes share it. */

const SEMITONE: Readonly<Record<string, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const NOTE_PATTERN = /^([A-G])(#|b)?(-?\d)$/;

/** "A4" is 69, "C4" (middle C) is 60. Returns null for anything that is not a note name. */
export function noteToMidi(name: string): number | null {
  const match = NOTE_PATTERN.exec(name);
  if (!match) return null;
  const base = SEMITONE[match[1] as string] as number;
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  const octave = Number(match[3]);
  return (octave + 1) * 12 + base + accidental;
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Frequency of a note name; throws on a typo so a bad recipe fails in a test, not in silence. */
export function hz(name: string): number {
  const midi = noteToMidi(name);
  if (midi === null) throw new Error(`audio: "${name}" is not a note name`);
  return midiToHz(midi);
}
