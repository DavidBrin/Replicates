/** A minor pentatonic in scale degrees, so every part stays consonant whatever it picks. */
const PENTATONIC = [0, 3, 5, 7, 10] as const;
/** Semitones from A, one per land: near keys, so a new print sounds new without jarring. */
const LAND_ROOTS = [0, -2, 3, -5, 2, -4] as const;
/** A2, degree 0 of the thumb line. */
const BASE_MIDI = 45;

export const landRoot = (landIndex: number): number =>
  BASE_MIDI + LAND_ROOTS[((Math.floor(landIndex) % LAND_ROOTS.length) + LAND_ROOTS.length) % LAND_ROOTS.length]!;

export function degreeHz(root: number, degree: number): number {
  const octave = Math.floor(degree / PENTATONIC.length);
  const midi = root + 12 * octave + PENTATONIC[degree - octave * PENTATONIC.length]!;
  return 440 * 2 ** ((midi - 69) / 12);
}
