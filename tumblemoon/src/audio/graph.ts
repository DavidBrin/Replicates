/**
 * The node graph and the two sound sources everything is made of: a tone and a burst
 * of noise. Takes a BaseAudioContext so the same graph renders offline for measurement.
 */
export const VOICE_CAP = 28;
const SILENT = 0.0001;

export type Bus = "music" | "sfx";

interface Voice {
  start: number;
  end: number;
  bus: Bus;
  out: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  cut: boolean;
}

export interface Graph {
  ctx: BaseAudioContext;
  master: GainNode;
  music: GainNode;
  duck: GainNode;
  sfx: GainNode;
  /** The rolling and wind beds: effects volume, but not effects loudness. */
  noise: AudioBuffer;
  voices: Voice[];
  /** Counts notes, for detune and overtone variety without randomness. */
  counter: number;
}

/** Output trim after the compressor, which adds make-up gain of its own. */
const TRIM = 0.8;
/** Effects sit this far above their written levels, to be heard over the tune. */
const SFX_LIFT = 1.3;
const MUSIC_LIFT = 1.12;

export function buildGraph(ctx: BaseAudioContext): Graph {
  const gain = (value: number, to: AudioNode) => {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const trim = gain(TRIM, ctx.destination);
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 8;
  compressor.ratio.value = 5;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.22;
  compressor.connect(trim);
  const master = gain(1, compressor);
  const duck = gain(1, master);
  return {
    ctx, master, duck,
    music: gain(1, gain(MUSIC_LIFT, duck)),
    sfx: gain(1, gain(SFX_LIFT, master)),
    noise: makeNoise(ctx),
    voices: [],
    counter: 0,
  };
}

/** White noise from a fixed seed: every run of the game, and every test, sounds the same. */
function makeNoise(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 0x2f6e2b1;
  for (let i = 0; i < data.length; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    data[i] = (seed >>> 0) / 0x80000000 - 1;
  }
  return buffer;
}

/** Fades a voice out over a few milliseconds, so stealing does not click. */
function cutVoice(voice: Voice, at: number): void {
  if (voice.cut) return;
  voice.cut = true;
  voice.out.gain.setValueAtTime(1, at);
  voice.out.gain.linearRampToValueAtTime(0, at + 0.015);
  for (const source of voice.sources) source.stop(at + 0.02);
  voice.end = Math.min(voice.end, at + 0.02);
}

export function cutBus(g: Graph, bus: Bus, at: number): void {
  for (const voice of g.voices) if (voice.bus === bus && voice.end > at) cutVoice(voice, at);
}

/** Voices still sounding at `at`. */
export function liveVoices(g: Graph, at: number): number {
  let n = 0;
  for (const v of g.voices) if (!v.cut && v.start <= at && v.end > at) n++;
  return n;
}

function openVoice(g: Graph, bus: Bus, start: number): Voice {
  const now = g.ctx.currentTime;
  for (let i = g.voices.length - 1; i >= 0; i--) if (g.voices[i]!.end < now) g.voices.splice(i, 1);
  let live = liveVoices(g, start);
  for (let i = 0; live >= VOICE_CAP && i < g.voices.length; i++) {
    const v = g.voices[i]!;
    if (v.cut || v.start > start || v.end <= start) continue;
    cutVoice(v, start);
    live--;
  }
  const out = g.ctx.createGain();
  out.connect(bus === "music" ? g.music : g.sfx);
  const voice: Voice = { start, end: start, bus, out, sources: [], nodes: [out], cut: false };
  g.voices.push(voice);
  return voice;
}

/** Disconnect a voice once its longest source ends. */
function closeVoice(voice: Voice, last: AudioScheduledSourceNode): void {
  last.onended = () => {
    for (const node of voice.nodes) node.disconnect();
  };
}

/** Attack to a peak, then an exponential fall to nothing. */
function envelope(g: Graph, voice: Voice, at: number, peak: number, attack: number, decay: number): GainNode {
  const env = g.ctx.createGain();
  env.gain.setValueAtTime(SILENT, at);
  env.gain.linearRampToValueAtTime(peak, at + attack);
  env.gain.exponentialRampToValueAtTime(SILENT, at + attack + decay);
  env.connect(voice.out);
  voice.nodes.push(env);
  return env;
}

export interface Tone {
  freq: number;
  /** Glide to this frequency over `glide` seconds. */
  to?: number;
  glide?: number;
  type?: OscillatorType;
  peak: number;
  attack?: number;
  decay: number;
  detune?: number;
}
export interface Burst {
  peak: number;
  attack?: number;
  decay: number;
  filter: BiquadFilterType;
  freq: number;
  to?: number;
  q?: number;
}

function addTone(g: Graph, voice: Voice, at: number, t: Tone): OscillatorNode {
  const osc = g.ctx.createOscillator();
  const attack = t.attack ?? 0.004;
  const stop = at + attack + t.decay + 0.02;
  osc.type = t.type ?? "sine";
  osc.frequency.setValueAtTime(t.freq, at);
  if (t.to !== undefined) osc.frequency.exponentialRampToValueAtTime(t.to, at + (t.glide ?? t.decay));
  if (t.detune) osc.detune.setValueAtTime(t.detune, at);
  osc.connect(envelope(g, voice, at, t.peak, attack, t.decay));
  osc.start(at);
  osc.stop(stop);
  voice.sources.push(osc);
  voice.nodes.push(osc);
  voice.end = Math.max(voice.end, stop);
  return osc;
}

function addBurst(g: Graph, voice: Voice, at: number, b: Burst): AudioBufferSourceNode {
  const source = g.ctx.createBufferSource();
  const filter = g.ctx.createBiquadFilter();
  const attack = b.attack ?? 0.002;
  const stop = at + attack + b.decay + 0.02;
  source.buffer = g.noise;
  source.loop = true;
  filter.type = b.filter;
  filter.frequency.setValueAtTime(b.freq, at);
  if (b.to !== undefined) filter.frequency.exponentialRampToValueAtTime(b.to, at + attack + b.decay);
  filter.Q.value = b.q ?? 0.8;
  source.connect(filter);
  filter.connect(envelope(g, voice, at, b.peak, attack, b.decay));
  // A moving read position keeps repeated bursts from sounding like the same click.
  source.start(at, (g.counter++ * 0.137) % 1.5);
  source.stop(stop);
  voice.sources.push(source);
  voice.nodes.push(source, filter);
  voice.end = Math.max(voice.end, stop);
  return source;
}

export function tone(g: Graph, bus: Bus, at: number, t: Tone): void {
  const voice = openVoice(g, bus, at);
  closeVoice(voice, addTone(g, voice, at, t));
}

export function burst(g: Graph, bus: Bus, at: number, b: Burst): void {
  const voice = openVoice(g, bus, at);
  closeVoice(voice, addBurst(g, voice, at, b));
}

/** One tine: a fundamental, a fast-dying inharmonic partial, and the tick of the thumb. */
export function kalimba(g: Graph, bus: Bus, at: number, freq: number, level: number, buzz = false): void {
  const n = g.counter++;
  const voice = openVoice(g, bus, at);
  const detune = (((n * 7) % 11) - 5) * 0.9;
  // Low tines ring longer.
  const ring = Math.min(2.2, Math.max(0.4, 1.3 * Math.sqrt(220 / freq)));
  const main = addTone(g, voice, at, { freq, peak: level, decay: ring, detune });
  const overtone = freq * (5.55 + ((n % 5) - 2) * 0.04);
  if (overtone < 7000) {
    // Quieter up high, so the top stays soft.
    const share = 0.16 * Math.min(1, 440 / freq + 0.25);
    addTone(g, voice, at, { freq: overtone, peak: level * share, decay: ring * 0.12, attack: 0.002, detune });
  }
  addBurst(g, voice, at, { filter: "bandpass", freq: Math.min(2600, freq * 4), q: 1.4, peak: level * 0.22, decay: 0.012 });
  if (buzz) addTone(g, voice, at, { freq, type: "triangle", peak: level * 0.22, decay: ring * 0.3, detune: detune + 14 });
  closeVoice(voice, main);
}
