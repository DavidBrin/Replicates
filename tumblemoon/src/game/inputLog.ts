/** The one button over a whole run, stored as the ticks at which it changed. */
export interface InputRecorder { note(tick: number, hold: boolean): void; readonly log: number[] }

export function createRecorder(): InputRecorder {
  const log: number[] = []; let held = false;
  return { log, note(tick, hold) { if (hold !== held) { held = hold; log.push(tick); } } };
}
export function createPlayback(log: readonly number[]): (tick: number) => boolean {
  let i = 0; let held = false;
  return (tick) => { while (i < log.length && log[i]! <= tick) { held = !held; i++; } return held; };
}
