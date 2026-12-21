import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOOKAHEAD_S, MusicScheduler, TIMER_MS } from "./scheduler";
import { stepSeconds, type NoteEvent, type Song } from "./songs";

const song: Song = {
  id: "reef",
  bpm: 120,
  stepsPerBeat: 4, // 125 ms a step
  stepsPerBar: 4,
  loopSteps: 4,
  loop: true,
  mix: 1,
  tracks: [{ voice: "p50", vol: 10, env: "hold", pattern: ["C4", "D4", "E4", "F4"] }],
};

describe("MusicScheduler", () => {
  let clock = 0;
  let played: { step: number; when: number }[];
  let ended: number;
  let scheduler: MusicScheduler;

  beforeEach(() => {
    vi.useFakeTimers();
    clock = 0;
    played = [];
    ended = 0;
    scheduler = new MusicScheduler({
      now: () => clock,
      play: (e: NoteEvent, when) => played.push({ step: e.step, when }),
      onEnd: () => ended++,
    });
  });
  afterEach(() => {
    scheduler.stop();
    vi.useRealTimers();
  });

  /** Advance the audio clock and the JS timer together, 25 ms at a time. */
  function run(seconds: number) {
    const ticks = Math.round((seconds * 1000) / TIMER_MS);
    for (let i = 0; i < ticks; i++) {
      clock += TIMER_MS / 1000;
      vi.advanceTimersByTime(TIMER_MS);
    }
  }

  it("runs a timer only while music plays", () => {
    expect(vi.getTimerCount()).toBe(0);
    scheduler.start(song);
    expect(scheduler.running).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    scheduler.pause();
    expect(vi.getTimerCount()).toBe(0);
    scheduler.resume();
    expect(vi.getTimerCount()).toBe(1);
    scheduler.stop();
    expect(vi.getTimerCount()).toBe(0);
    expect(scheduler.running).toBe(false);
    scheduler.resume(); // nothing to resume
    expect(vi.getTimerCount()).toBe(0);
  });

  it("schedules no further than 100 ms ahead of the audio clock", () => {
    scheduler.start(song);
    expect(played.every((p) => p.when <= clock + LOOKAHEAD_S)).toBe(true);
    for (let i = 0; i < 40; i++) {
      run(0.025);
      for (const p of played) expect(p.when).toBeLessThanOrEqual(clock + LOOKAHEAD_S + 1e-9);
    }
  });

  it("keeps time: steps land exactly one step apart, in order, none dropped", () => {
    scheduler.start(song);
    run(3);
    const dt = stepSeconds(song);
    expect(played.length).toBeGreaterThan(20);
    played.forEach((p, i) => {
      expect(p.step).toBe(i);
      expect(p.when).toBeCloseTo(0.05 + i * dt, 9);
    });
  });

  it("pause keeps the position; resume continues from it", () => {
    scheduler.start(song);
    run(0.5);
    const count = played.length;
    scheduler.pause();
    vi.advanceTimersByTime(1000); // a suspended context's clock is frozen too
    expect(played).toHaveLength(count);
    scheduler.resume();
    run(0.5);
    expect(played.length).toBeGreaterThan(count);
    expect(played[count]!.step).toBe(count);
  });

  it("does not fire a burst of stale notes after a stall", () => {
    scheduler.start(song);
    run(0.2);
    scheduler.pause();
    clock += 10;
    scheduler.resume();
    expect(played.every((p, i) => i < 5 || p.when >= 0)).toBe(true);
    const late = played.filter((p) => p.when < clock - 1);
    // Only the notes scheduled before the stall are in the past.
    expect(late.length).toBe(played.filter((p) => p.when < 1).length);
  });

  it("a one-shot song stops its timer and reports the end", () => {
    scheduler.start({ ...song, loop: false });
    run(1.5);
    expect(played.map((p) => p.step)).toEqual([0, 1, 2, 3]);
    expect(ended).toBe(1);
    expect(scheduler.running).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("start replaces the previous song with one timer", () => {
    scheduler.start(song);
    scheduler.start(song);
    expect(vi.getTimerCount()).toBe(1);
  });
});
