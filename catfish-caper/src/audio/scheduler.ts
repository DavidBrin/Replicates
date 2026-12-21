/**
 * The two-clock lookahead scheduler (SPEC §10; research/03 §1.5).
 *
 * A JS timer wakes every 25 ms and schedules only the notes that fall inside
 * the next 100 ms of the audio clock. The timer slips under load; the audio
 * clock does not, so the music stays on the beat. The timer exists ONLY while
 * music plays: `stop`, `pause` and the end of a one-shot sting clear it.
 */
import { songEvents, stepSeconds, type NoteEvent, type Song } from "./songs";

export const TIMER_MS = 25;
export const LOOKAHEAD_S = 0.1;
/** Silence before the first note, so the first step is never scheduled in the past. */
const START_DELAY_S = 0.05;

export interface SchedulerDeps {
  /** The audio clock, in seconds. */
  now(): number;
  /** Plays one note event at an audio-clock time. */
  play(event: NoteEvent, when: number, stepSeconds: number): void;
  /** Injected so tests can drive time; defaults to the globals. */
  setInterval?: (fn: () => void, ms: number) => unknown;
  clearInterval?: (handle: unknown) => void;
  /** Called when a one-shot song has played its last step. */
  onEnd?: () => void;
}

export class MusicScheduler {
  private song: Song | null = null;
  private step = 0;
  private nextTime = 0;
  private timer: unknown = null;

  constructor(private readonly deps: SchedulerDeps) {}

  /** True while the timer is armed. */
  get running(): boolean {
    return this.timer !== null;
  }

  get current(): Song | null {
    return this.song;
  }

  start(song: Song): void {
    this.clear();
    this.song = song;
    this.step = 0;
    this.nextTime = this.deps.now() + START_DELAY_S;
    this.arm();
    this.pump();
  }

  /** Stop and forget the song. */
  stop(): void {
    this.clear();
    this.song = null;
  }

  /** Disarm the timer but keep the position (the audio clock is frozen with it). */
  pause(): void {
    this.clear();
  }

  /** Re-arm after `pause`. Does nothing with no song or one that has ended. */
  resume(): void {
    if (this.song && this.timer === null) {
      this.arm();
      this.pump();
    }
  }

  private arm(): void {
    const set = this.deps.setInterval ?? ((fn, ms) => globalThis.setInterval(fn, ms));
    this.timer = set(() => this.pump(), TIMER_MS);
  }

  private clear(): void {
    if (this.timer === null) return;
    const clear = this.deps.clearInterval ?? ((h) => globalThis.clearInterval(h as never));
    clear(this.timer);
    this.timer = null;
  }

  private pump(): void {
    const song = this.song;
    if (!song || this.timer === null) return;
    const dt = stepSeconds(song);
    // Catch-up guard: after a long stall do not fire a burst of stale notes.
    const floor = this.deps.now();
    while (this.nextTime < floor + LOOKAHEAD_S) {
      if (!song.loop && this.step >= song.loopSteps) {
        this.clear();
        this.deps.onEnd?.();
        return;
      }
      if (this.nextTime >= floor) {
        for (const event of songEvents(song, this.step, this.step + 1)) {
          this.deps.play(event, this.nextTime, dt);
        }
      }
      this.nextTime += dt;
      this.step++;
    }
  }
}
