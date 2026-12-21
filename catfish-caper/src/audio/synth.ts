/**
 * Game Boy–style voices, built from arithmetic.
 *
 * Nothing here is a sample. The four voice families are:
 *
 * - two **pulse** channels, each with a selectable duty (12.5 / 25 / 50 / 75 %),
 *   made by handing the Fourier series of a rectangular pulse to a
 *   `PeriodicWave`;
 * - a **wave** channel: a 32-step, 4-bit table (our own shapes) turned into
 *   `PeriodicWave` coefficients by a DFT;
 * - **noise**: the output of a linear-feedback shift register, 15 bits (hiss)
 *   or 7 bits (buzzy and tonal), pre-computed into a looping `AudioBuffer`
 *   and pitched with `playbackRate`.
 *
 * One rule governs every node: it is disconnected when its source ends
 * (SPEC §10). `playNote` wires `onended` before it returns.
 */

export type Duty = 0.125 | 0.25 | 0.5 | 0.75;
export const DUTIES: readonly Duty[] = [0.125, 0.25, 0.5, 0.75];

/** The voices a recipe or a song can ask for. */
export type VoiceKind =
  | "p12"
  | "p25"
  | "p50"
  | "p75"
  /** The hollow wave-channel bass. */
  | "wave"
  /** The softer wave-channel pad. */
  | "pad"
  /** 7-bit LFSR noise: buzzy, nearly pitched. */
  | "noise7"
  /** 15-bit LFSR noise: hiss. */
  | "noise15";

export const PULSE_DUTY: Readonly<Record<"p12" | "p25" | "p50" | "p75", Duty>> = {
  p12: 0.125,
  p25: 0.25,
  p50: 0.5,
  p75: 0.75,
};

/**
 * A thin pulse carries less energy than a square of the same peak. These gains
 * (relative, loudest = 1) even the voices out; tuned from the RMS ratios in
 * research/03 §1.2 and then by ear.
 */
export const DUTY_TRIM: Readonly<Record<Duty, number>> = {
  0.125: 1,
  0.25: 0.7,
  0.5: 0.42,
  0.75: 0.7,
};

const HARMONICS = 40;
/** Full-scale for one voice at volume 15; leaves room for a few voices to sum. */
export const VOICE_PEAK = 0.2;

/* ------------------------------------------------------------- tables --- */

export interface WaveCoefficients {
  readonly real: Float32Array;
  readonly imag: Float32Array;
}

/** Fourier coefficients of a rectangular pulse of the given duty (DC left at 0). */
export function pulseCoefficients(duty: Duty, harmonics = HARMONICS): WaveCoefficients {
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    real[n] = Math.sin(2 * Math.PI * n * duty) / (n * Math.PI);
    imag[n] = (1 - Math.cos(2 * Math.PI * n * duty)) / (n * Math.PI);
  }
  return { real, imag };
}

/**
 * Two 32-step, 4-bit shapes of our own. The bass is a hollow "fish-tail S":
 * a sine with a second harmonic folded in, so the lower lobe is fatter than
 * the upper. The pad is a plain triangle.
 */
function makeTable(fn: (phase: number) => number): readonly number[] {
  return Array.from({ length: 32 }, (_, n) => {
    const level = Math.round(7.5 + 7.5 * fn((2 * Math.PI * n) / 32));
    return Math.max(0, Math.min(15, level));
  });
}

export const WAVE_TABLES: Readonly<Record<"wave" | "pad", readonly number[]>> = {
  wave: makeTable((x) => 0.78 * Math.sin(x) + 0.34 * Math.sin(2 * x + 1.1) - 0.1 * Math.sin(3 * x)),
  pad: makeTable((x) => (2 / Math.PI) * Math.asin(Math.sin(x))),
};

/** DFT of a 32-step table into PeriodicWave coefficients. */
export function tableCoefficients(table: readonly number[]): WaveCoefficients {
  const size = table.length;
  const samples = table.map((v) => (v - 7.5) / 7.5);
  const top = size / 2 - 1;
  const real = new Float32Array(top + 1);
  const imag = new Float32Array(top + 1);
  for (let k = 1; k <= top; k++) {
    let a = 0;
    let b = 0;
    for (let n = 0; n < size; n++) {
      const s = samples[n] as number;
      a += s * Math.cos((2 * Math.PI * k * n) / size);
      b += s * Math.sin((2 * Math.PI * k * n) / size);
    }
    real[k] = (2 / size) * a;
    imag[k] = (2 / size) * b;
  }
  return { real, imag };
}

/** One full period of the LFSR output as -1 / +1 samples (7-bit period 127, 15-bit 32767). */
export function lfsrSamples(width: 7 | 15): Float32Array {
  const length = width === 15 ? 32767 : 127;
  const out = new Float32Array(length);
  let lfsr = (1 << width) - 1;
  for (let i = 0; i < length; i++) {
    const bit = (lfsr ^ (lfsr >> 1)) & 1;
    lfsr = (lfsr >> 1) | (bit << (width - 1));
    out[i] = lfsr & 1 ? 1 : -1;
  }
  return out;
}

/* -------------------------------------------------------------- synth --- */

/** Per-context caches: the waves and noise buffers every note reuses. */
export interface Synth {
  readonly ctx: BaseAudioContext;
  readonly pulses: Readonly<Record<Duty, PeriodicWave>>;
  readonly tables: Readonly<Record<"wave" | "pad", PeriodicWave>>;
  readonly noise: Readonly<Record<7 | 15, AudioBuffer>>;
}

export function createSynth(ctx: BaseAudioContext): Synth {
  const wave = (c: WaveCoefficients) => ctx.createPeriodicWave(c.real, c.imag);
  const pulses = Object.fromEntries(DUTIES.map((d) => [d, wave(pulseCoefficients(d))])) as Record<
    Duty,
    PeriodicWave
  >;
  const tables = {
    wave: wave(tableCoefficients(WAVE_TABLES.wave)),
    pad: wave(tableCoefficients(WAVE_TABLES.pad)),
  };
  const noise = {} as Record<7 | 15, AudioBuffer>;
  for (const width of [7, 15] as const) {
    const samples = lfsrSamples(width);
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    noise[width] = buffer;
  }
  return { ctx, pulses, tables, noise };
}

export type EnvShape =
  /** Full level, then a short release: sustained notes (leads, pads). */
  | "hold"
  /** A straight fall to silence over the note: blips and plucks. */
  | "fall"
  /** A fall to about a third, then a release: music leads. */
  | "pluck";

export interface NoteSpec {
  readonly voice: VoiceKind;
  /** Hz. For noise voices this is the LFSR clock rate in Hz. */
  readonly freq: number;
  /** Where the pitch glides to by the end of the note. */
  readonly freqEnd?: number;
  /** Context time the note starts. */
  readonly when: number;
  /** Seconds. */
  readonly dur: number;
  /** 0..15 on the Game Boy scale. */
  readonly vol: number;
  readonly env?: EnvShape;
  /** Pitch wobble: `depth` is a fraction (0.03 = ±3 %). */
  readonly vibrato?: { readonly rate: number; readonly depth: number };
  /** Extra gain on top of `vol` (a song's mix level). */
  readonly gain?: number;
}

/** A note in flight. `cut` ends it early (music stop, voice stealing). */
export interface NoteVoice {
  cut(at: number): void;
}

const ATTACK = 0.004;
const RELEASE = 0.012;
const VIBRATO_STEP = 0.008;
const MAX_NOISE_RATE = 8;

/**
 * One voice through one gain envelope, into `destination`.
 * Disconnects its nodes when the source ends.
 */
export function playNote(synth: Synth, destination: AudioNode, spec: NoteSpec): NoteVoice {
  const { ctx } = synth;
  const when = Math.max(spec.when, 0);
  const dur = Math.max(0.01, spec.dur);
  const end = when + dur;
  const isNoise = spec.voice === "noise7" || spec.voice === "noise15";

  const gain = ctx.createGain();
  let source: OscillatorNode | AudioBufferSourceNode;
  let trim = 1;

  if (isNoise) {
    const node = ctx.createBufferSource();
    node.buffer = synth.noise[spec.voice === "noise7" ? 7 : 15];
    node.loop = true;
    const rate = (hz: number) => Math.min(MAX_NOISE_RATE, Math.max(0.02, hz / ctx.sampleRate));
    node.playbackRate.setValueAtTime(rate(spec.freq), when);
    if (spec.freqEnd !== undefined) {
      node.playbackRate.linearRampToValueAtTime(rate(spec.freqEnd), end);
    }
    source = node;
    trim = 0.8;
  } else {
    const osc = ctx.createOscillator();
    if (spec.voice === "wave" || spec.voice === "pad") {
      osc.setPeriodicWave(synth.tables[spec.voice]);
      trim = spec.voice === "wave" ? 0.9 : 0.6;
    } else {
      const duty = PULSE_DUTY[spec.voice];
      osc.setPeriodicWave(synth.pulses[duty]);
      trim = DUTY_TRIM[duty];
    }
    schedulePitch(osc.frequency, spec, when, end);
    source = osc;
  }

  const peak = Math.max(0, Math.min(1, spec.vol / 15)) * VOICE_PEAK * trim * (spec.gain ?? 1);
  const shape = spec.env ?? "fall";
  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(peak, when + Math.min(ATTACK, dur / 2));
  const releaseStart = Math.max(when + ATTACK, end - RELEASE);
  if (shape === "fall") {
    gain.gain.linearRampToValueAtTime(0, end);
  } else if (shape === "pluck") {
    gain.gain.linearRampToValueAtTime(peak * 0.35, releaseStart);
    gain.gain.linearRampToValueAtTime(0, end);
  } else {
    gain.gain.setValueAtTime(peak, releaseStart);
    gain.gain.linearRampToValueAtTime(0, end);
  }

  source.connect(gain);
  gain.connect(destination);
  source.start(when);
  source.stop(end + 0.02);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };

  return {
    cut(at) {
      const cutAt = Math.max(at, 0);
      if (cutAt >= end) return;
      gain.gain.cancelScheduledValues(cutAt);
      gain.gain.setValueAtTime(cutAt <= when ? 0 : peak, cutAt);
      gain.gain.linearRampToValueAtTime(0, cutAt + 0.015);
      source.stop(cutAt + 0.02);
    },
  };
}

function schedulePitch(param: AudioParam, spec: NoteSpec, when: number, end: number): void {
  const from = Math.max(1, spec.freq);
  const to = Math.max(1, spec.freqEnd ?? spec.freq);
  const vibrato = spec.vibrato;
  if (!vibrato) {
    param.setValueAtTime(from, when);
    if (spec.freqEnd !== undefined) param.exponentialRampToValueAtTime(to, end);
    return;
  }
  // A vibrato is a stepped pitch curve: cheaper than an LFO node and exact.
  const steps = Math.max(1, Math.ceil((end - when) / VIBRATO_STEP));
  for (let i = 0; i <= steps; i++) {
    const t = Math.min(end, when + i * VIBRATO_STEP);
    const k = (t - when) / (end - when);
    const base = from * (to / from) ** k;
    const wobble = 1 + vibrato.depth * Math.sin(2 * Math.PI * vibrato.rate * (t - when));
    param.setValueAtTime(base * wobble, t);
  }
}
