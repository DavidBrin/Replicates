import { describe, expect, it } from "vitest";
import { noteToMidi } from "./notes";
import { SONGS, songEvents, stepSeconds, type Song } from "./songs";

const tiny: Song = {
  id: "reef",
  bpm: 120,
  stepsPerBeat: 4,
  stepsPerBar: 8,
  loopSteps: 8,
  loop: true,
  mix: 1,
  tracks: [
    { voice: "p50", vol: 10, env: "hold", pattern: ["C4", "=", "=", "-", "E4", "G4", "=", "-"] },
    { voice: "noise7", vol: 6, env: "fall", pattern: ["k", "-", "h", "-", "s", "-", "h", "-"] },
  ],
};

describe("songEvents", () => {
  it("expands a pattern exactly: starts, tie lengths, rests, drums", () => {
    const events = songEvents(tiny, 0, 8);
    expect(events.map((e) => [e.step, e.track, e.midi, e.drum, e.steps])).toEqual([
      [0, 0, 60, null, 3],
      [0, 1, null, "k", 1],
      [2, 1, null, "h", 1],
      [4, 0, 64, null, 1],
      [4, 1, null, "s", 1],
      [5, 0, 67, null, 2],
      [6, 1, null, "h", 1],
    ]);
  });

  it("only returns notes that START inside the requested window", () => {
    const events = songEvents(tiny, 1, 3);
    expect(events.map((e) => e.step)).toEqual([2]);
    expect(songEvents(tiny, 2, 2)).toEqual([]);
  });

  it("loops by modulo and keeps absolute step numbers", () => {
    const events = songEvents(tiny, 8, 16);
    expect(events.map((e) => e.step)).toEqual([8, 8, 10, 12, 12, 13, 14]);
    const firstPass = songEvents(tiny, 0, 8).map((e) => ({ ...e, step: e.step + 8 }));
    expect(events).toEqual(firstPass);
  });

  it("concatenated windows equal one big window", () => {
    const whole = songEvents(tiny, 0, 40);
    const parts = [0, 7, 19, 33].flatMap((from, i, a) => songEvents(tiny, from, a[i + 1] ?? 40));
    expect(parts).toEqual(whole);
  });

  it("yields nothing past the end of a one-shot song", () => {
    const sting: Song = { ...tiny, loop: false };
    expect(songEvents(sting, 8, 24)).toEqual([]);
    expect(songEvents(sting, 0, 24)).toHaveLength(7);
  });

  it("rejects a tie with nothing to hold and a bad token", () => {
    const tie: Song = { ...tiny, tracks: [{ ...tiny.tracks[0]!, pattern: ["=", "-", "-", "-", "-", "-", "-", "-"] }] };
    expect(() => songEvents(tie, 0, 1)).toThrow(/tie/);
    const bad: Song = { ...tiny, tracks: [{ ...tiny.tracks[0]!, pattern: ["H9", "-", "-", "-", "-", "-", "-", "-"] }] };
    expect(() => songEvents(bad, 0, 1)).toThrow(/bad token/);
  });
});

describe("the four tunes", () => {
  const all = Object.values(SONGS);

  it("has all four tracks", () => {
    expect(Object.keys(SONGS).sort()).toEqual(["gameOver", "highScore", "reef", "title"]);
    for (const [id, song] of Object.entries(SONGS)) expect(song.id).toBe(id);
  });

  it.each(all.map((s) => [s.id, s] as const))("%s: every pattern is exactly loopSteps long and parses", (_id, song) => {
    expect(song.loopSteps % song.stepsPerBar).toBe(0);
    for (const track of song.tracks) {
      expect(track.pattern).toHaveLength(song.loopSteps);
      expect(track.pattern[0]).not.toBe("=");
    }
    expect(() => songEvents(song, 0, song.loopSteps)).not.toThrow();
  });

  it("title is sixteen bars of 6/8 in D Dorian", () => {
    const song = SONGS.title;
    expect(song.loopSteps / song.stepsPerBar).toBe(16);
    expect(song.stepsPerBar).toBe(12);
    expect(song.loop).toBe(true);
    const dorianSet = new Set([2, 4, 5, 7, 9, 11, 0]); // D E F G A B C
    const lead = songEvents(song, 0, song.loopSteps).filter((e) => e.track === 0);
    expect(lead.length).toBeGreaterThan(50);
    for (const e of lead) expect(dorianSet.has((e.midi as number) % 12)).toBe(true);
    // The loop is long enough to be a tune: 16 bars is 20+ seconds.
    expect(song.loopSteps * stepSeconds(song)).toBeGreaterThan(20);
    // The hook comes back: bars 1 and 5 start on the same two notes.
    const bar = (n: number) => lead.filter((e) => e.step >= n * 12 && e.step < n * 12 + 12);
    expect(bar(0).slice(0, 2).map((e) => e.midi)).toEqual(bar(4).slice(0, 2).map((e) => e.midi));
  });

  it("reef is sparse and mixed low", () => {
    const reef = SONGS.reef;
    expect(reef.mix).toBeLessThan(0.6);
    const density = (s: Song) => songEvents(s, 0, s.loopSteps).length / s.loopSteps;
    expect(density(reef)).toBeLessThan(density(SONGS.title) / 2);
  });

  it("gameOver is a 3 second one-shot sting", () => {
    const sting = SONGS.gameOver;
    expect(sting.loop).toBe(false);
    const seconds = sting.loopSteps * stepSeconds(sting);
    expect(seconds).toBeGreaterThan(2.8);
    expect(seconds).toBeLessThan(3.3);
  });

  it("highScore is a short loop", () => {
    const song = SONGS.highScore;
    const seconds = song.loopSteps * stepSeconds(song);
    expect(song.loop).toBe(true);
    expect(seconds).toBeGreaterThan(4);
    expect(seconds).toBeLessThan(12);
  });

  it("every pitched note is in a playable range", () => {
    for (const song of all) {
      for (const e of songEvents(song, 0, song.loopSteps)) {
        if (e.midi === null) continue;
        expect(e.midi).toBeGreaterThanOrEqual(noteToMidi("C2") as number);
        expect(e.midi).toBeLessThanOrEqual(noteToMidi("C7") as number);
      }
    }
  });
});
