import { describe, expect, it } from "vitest";
import { asAudioContext, MockAudioContext, MockGain, MockOscillator, MockBufferSource } from "./mockContext";
import {
  createSynth,
  DUTIES,
  lfsrSamples,
  playNote,
  pulseCoefficients,
  tableCoefficients,
  WAVE_TABLES,
} from "./synth";

function setup() {
  const mock = new MockAudioContext();
  const ctx = asAudioContext(mock);
  const dest = mock.createGain();
  return { mock, synth: createSynth(ctx), dest: dest as unknown as AudioNode, destMock: dest };
}

describe("voices", () => {
  it("builds one PeriodicWave per pulse duty and two wave tables", () => {
    const { mock } = setup();
    expect(mock.waves).toHaveLength(DUTIES.length + 2);
    expect(DUTIES).toEqual([0.125, 0.25, 0.5, 0.75]);
  });

  it("pulse coefficients follow the rectangular-pulse series with no DC", () => {
    const c = pulseCoefficients(0.5, 8);
    expect(c.real[0]).toBe(0);
    expect(c.imag[0]).toBe(0);
    // A 50% square has only odd harmonics, with b_n = 2 / (n pi).
    expect(c.imag[1]).toBeCloseTo(2 / Math.PI, 6);
    expect(c.imag[2]).toBeCloseTo(0, 6);
    expect(c.imag[3]).toBeCloseTo(2 / (3 * Math.PI), 6);
    // 25% and 75% share magnitudes but differ in phase.
    const a = pulseCoefficients(0.25, 8);
    const b = pulseCoefficients(0.75, 8);
    for (let n = 1; n <= 8; n++) {
      expect(Math.hypot(a.real[n]!, a.imag[n]!)).toBeCloseTo(Math.hypot(b.real[n]!, b.imag[n]!), 6);
    }
    expect(a.real[1]).not.toBeCloseTo(b.real[1]!, 3);
  });

  it("the wave tables are 32 steps of 4 bits and are not flat", () => {
    for (const table of Object.values(WAVE_TABLES)) {
      expect(table).toHaveLength(32);
      for (const v of table) {
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(15);
      }
      expect(Math.max(...table) - Math.min(...table)).toBeGreaterThan(8);
    }
    expect(WAVE_TABLES.wave).not.toEqual(WAVE_TABLES.pad);
  });

  it("the DFT of a table reconstructs it", () => {
    const table = WAVE_TABLES.wave;
    const { real, imag } = tableCoefficients(table);
    const mean = table.reduce((a, b) => a + b, 0) / 32;
    for (let n = 0; n < 32; n++) {
      let x = 0;
      for (let k = 1; k < real.length; k++) {
        x += real[k]! * Math.cos((2 * Math.PI * k * n) / 32) + imag[k]! * Math.sin((2 * Math.PI * k * n) / 32);
      }
      // Reconstruction omits DC and Nyquist, so allow a loose tolerance.
      expect(x * 7.5 + mean).toBeCloseTo(table[n]!, 0);
    }
  });

  it("LFSR noise has the 7-bit and 15-bit periods and is balanced +/-1", () => {
    for (const [width, length] of [
      [7, 127],
      [15, 32767],
    ] as const) {
      const s = lfsrSamples(width);
      expect(s).toHaveLength(length);
      expect(new Set(s)).toEqual(new Set([-1, 1]));
      const ones = s.filter((v) => v === 1).length;
      expect(Math.abs(ones - length / 2)).toBeLessThan(length * 0.02 + 2);
    }
    // 7-bit loop is exactly periodic in 127: a maximal sequence has 64 ones.
    expect(lfsrSamples(7).filter((v) => v === 1)).toHaveLength(64);
  });
});

describe("playNote", () => {
  it("plays a pulse through its duty wave into the destination", () => {
    const { mock, synth, dest } = setup();
    playNote(synth, dest, { voice: "p25", freq: 440, freqEnd: 660, when: 1, dur: 0.1, vol: 12 });
    const osc = mock.oscillators[0] as MockOscillator;
    expect(osc.wave).toBe(synth.pulses[0.25]);
    expect(osc.startTime).toBe(1);
    expect(osc.frequency.events.map((e) => [e.method, e.value])).toEqual([
      ["setValueAtTime", 440],
      ["exponentialRampToValueAtTime", 660],
    ]);
    const gain = mock.gains.at(-1) as MockGain;
    expect(gain.outputs).toEqual([dest]);
  });

  it("scales loudness by volume and duty trim, never past full scale", () => {
    const { mock, synth, dest } = setup();
    playNote(synth, dest, { voice: "p12", freq: 440, when: 0, dur: 0.1, vol: 15 });
    playNote(synth, dest, { voice: "p50", freq: 440, when: 0, dur: 0.1, vol: 15 });
    playNote(synth, dest, { voice: "p50", freq: 440, when: 0, dur: 0.1, vol: 0 });
    const peaks = mock.gains.slice(1).map((g) => Math.max(...g.gain.events.map((e) => e.value)));
    expect(peaks[0]!).toBeGreaterThan(peaks[1]!);
    expect(peaks[0]!).toBeLessThanOrEqual(0.25);
    expect(peaks[2]).toBe(0);
  });

  it("plays noise from the LFSR buffer, pitched by playbackRate, clamped", () => {
    const { mock, synth, dest } = setup();
    playNote(synth, dest, { voice: "noise7", freq: 24000, freqEnd: 12000, when: 0, dur: 0.1, vol: 10 });
    playNote(synth, dest, { voice: "noise15", freq: 9e9, when: 0, dur: 0.1, vol: 10 });
    const [a, b] = mock.bufferSources as [MockBufferSource, MockBufferSource];
    expect(a.buffer).toBe(synth.noise[7]);
    expect(a.loop).toBe(true);
    expect(a.playbackRate.events[0]!.value).toBeCloseTo(0.5, 6);
    expect(a.playbackRate.events[1]!.value).toBeCloseTo(0.25, 6);
    expect(b.buffer).toBe(synth.noise[15]);
    expect(b.playbackRate.events[0]!.value).toBeLessThanOrEqual(8);
  });

  it("stepped vibrato wobbles the pitch around the glide", () => {
    const { mock, synth, dest } = setup();
    playNote(synth, dest, {
      voice: "p25",
      freq: 880,
      freqEnd: 110,
      when: 0,
      dur: 0.5,
      vol: 10,
      vibrato: { rate: 6, depth: 0.03 },
    });
    const values = (mock.oscillators[0] as MockOscillator).frequency.events.map((e) => e.value);
    expect(values.length).toBeGreaterThan(30);
    expect(values[0]).toBeCloseTo(880, 3);
    expect(values.at(-1)!).toBeLessThan(120);
  });

  it("disconnects every node when its source ends, and not before", () => {
    const { mock, synth, dest } = setup();
    const before = mock.created.length;
    playNote(synth, dest, { voice: "p50", freq: 440, when: 0, dur: 0.2, vol: 10 });
    playNote(synth, dest, { voice: "noise15", freq: 20000, when: 0, dur: 0.3, vol: 10 });
    const mine = mock.created.slice(before);
    expect(mine).toHaveLength(4);
    mock.advance(0.1);
    expect(mine.every((n) => n.disconnectCount === 0)).toBe(true);
    mock.advance(0.5);
    expect(mine.every((n) => n.disconnectCount > 0)).toBe(true);
  });

  it("cut ends a note early with a short fade", () => {
    const { mock, synth, dest } = setup();
    const voice = playNote(synth, dest, { voice: "p50", freq: 440, when: 0, dur: 5, vol: 10, env: "hold" });
    voice.cut(0.5);
    const osc = mock.oscillators[0] as MockOscillator;
    expect(osc.stopTime).toBeLessThan(0.6);
    mock.advance(1);
    expect(osc.ended).toBe(true);
  });
});
