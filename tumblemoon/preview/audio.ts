/** A bench for hearing the game's sound, plus `measure()` for offline level checks. */
import type { GameEvent } from "../src/engine/types.ts";
import { newEffectState, playEvent, playUi } from "../src/audio/effects.ts";
import { buildGraph, type Graph } from "../src/audio/graph.ts";
import { buildBeds, updateBeds } from "../src/audio/beds.ts";
import { createAudio, volumeGain } from "../src/audio/index.ts";
import { newMood, newMusic, scheduleMusic, type Mood } from "../src/audio/music.ts";
import type { UiSound } from "../src/audio/types.ts";

const at = { x: 0, y: 0 };
const land = (grade: "smooth" | "soft" | "thud", streak: number): GameEvent => ({ type: "land", grade, speed: 800, impact: 0.3, streak, points: 0, ...at });
const EVENTS: Record<string, GameEvent> = {
  curl: { type: "curl" }, uncurl: { type: "uncurl" }, launch: { type: "launch", speed: 900 },
  smooth: land("smooth", 1), "smooth x6": land("smooth", 6), soft: land("soft", 0), thud: land("thud", 0),
  firefly: { type: "firefly", id: 0, chain: 1, points: 5, ...at }, "firefly x8": { type: "firefly", id: 0, chain: 8, points: 5, ...at },
  dew: { type: "dew", id: 0, ...at }, cloud: { type: "cloud", points: 40 }, splash: { type: "splash", speed: 700, ...at },
  leap: { type: "leap", points: 100 }, "new land": { type: "newLand", index: 1, points: 50 },
  "moonstruck on": { type: "moonstruck", on: true }, "moonstruck off": { type: "moonstruck", on: false }, asleep: { type: "asleep", by: "dawn" }, sunk: { type: "asleep", by: "water" },
};
const UI: UiSound[] = ["press", "back", "tick", "goal", "unlock"];
/** The game's default sliders (7 and 6 of 10). */
const DEFAULTS = { sound: 0.7, music: 0.6 };

const audio = createAudio();
const state = { playing: true, speed: 0.4, dawn: 0, grounded: true, inWater: false, moonstruck: false, asleep: false, landIndex: 0, tempo: 1 };
audio.setVolumes(DEFAULTS);

function button(parent: string, label: string, run: () => void): void {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = () => { audio.unlock(); run(); };
  document.getElementById(parent)!.append(b);
}
for (const [name, event] of Object.entries(EVENTS)) button("events", name, () => audio.notify([event]));
for (const name of UI) button("ui", name, () => audio.ui(name));

function control(label: string, type: "range" | "checkbox", key: keyof typeof state | "sound" | "music", max = 1): void {
  const row = document.createElement("label");
  const input = document.createElement("input");
  input.type = type;
  if (type === "range") {
    input.min = "0"; input.max = String(max); input.step = max === 1 ? "0.01" : "1";
    input.value = String(key === "sound" || key === "music" ? DEFAULTS[key] : state[key]);
  } else input.checked = Boolean(state[key as keyof typeof state]);
  input.oninput = () => {
    audio.unlock();
    if (key === "sound" || key === "music") { DEFAULTS[key] = Number(input.value); audio.setVolumes(DEFAULTS); }
    else Object.assign(state, { [key]: type === "range" ? Number(input.value) : input.checked });
  };
  row.append(`${label} `, input);
  document.getElementById("state")!.append(row);
}
control("Speed", "range", "speed");
control("Dawn", "range", "dawn");
control("Land", "range", "landIndex", 5);
control("Sound", "range", "sound");
control("Music", "range", "music");
for (const key of ["playing", "grounded", "inWater", "moonstruck"] as const) control(key, "checkbox", key);

const tick = () => { audio.frame({ ...state, curled: false }); requestAnimationFrame(tick); };
requestAnimationFrame(tick);

/* ------------------------------------------------------------ measuring --- */

const RATE = 44100;

async function render(seconds: number, fill: (g: Graph) => void): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, Math.ceil(RATE * seconds), RATE);
  const g = buildGraph(ctx);
  g.sfx.gain.value = volumeGain(0.7);
  g.music.gain.value = volumeGain(0.6);
  fill(g);
  return (await ctx.startRendering()).getChannelData(0);
}

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k);
      const p = i + k, q = p + len / 2;
      const r = re[q]! * c - im[q]! * s, m = re[q]! * s + im[q]! * c;
      re[q] = re[p]! - r; im[q] = im[p]! - m; re[p] = re[p]! + r; im[p] = im[p]! + m;
    }
  }
}

const db = (v: number) => (v > 0 ? Math.round(200 * Math.log10(v)) / 10 : -Infinity);

function stats(data: Float32Array) {
  let peak = 0, sum = 0, squares = 0, clipped = 0, last = 0;
  for (let i = 0; i < data.length; i++) {
    const v = data[i]!;
    peak = Math.max(peak, Math.abs(v)); sum += v; squares += v * v;
    if (Math.abs(v) >= 0.999) clipped++;
    if (Math.abs(v) > 0.001) last = i;
  }
  // RMS over the sounding part, and the loudest 50 ms.
  let active = 0;
  for (let i = 0; i <= last; i++) active += data[i]! ** 2;
  const win = Math.floor(RATE * 0.05);
  let loud = 0;
  for (let i = 0; i + win <= data.length; i += win >> 1) {
    let s = 0;
    for (let j = i; j < i + win; j++) s += data[j]! ** 2;
    loud = Math.max(loud, s / win);
  }
  const N = 4096;
  let weighted = 0, total = 0;
  for (let i = 0; i + N <= data.length; i += N) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let j = 0; j < N; j++) re[j] = data[i + j]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / N));
    fft(re, im);
    for (let k = 1; k < N / 2; k++) { const mag = Math.hypot(re[k]!, im[k]!); weighted += mag * mag * ((k * RATE) / N); total += mag * mag; }
  }
  return {
    peak: db(peak), rms: db(Math.sqrt(active / (last + 1))), loudest: db(Math.sqrt(loud)),
    mean: db(Math.sqrt(squares / data.length)), dc: Number((sum / data.length).toExponential(1)),
    clipped, centroid: Math.round(total ? weighted / total : 0),
  };
}

const play = (speed: number, extra: Partial<Mood> = {}) => (g: Graph, seconds: number) => {
  const mood = { ...newMood(), playing: true, speed, ...extra };
  scheduleMusic(g, newMusic(), mood, 0, seconds);
};

async function measure() {
  const out: Record<string, ReturnType<typeof stats>> = {};
  for (const [name, event] of Object.entries(EVENTS)) {
    out[name] = stats(await render(2.5, (g) => playEvent(g, newEffectState(), event, 0.05)));
  }
  for (const name of UI) out[`ui ${name}`] = stats(await render(1.5, (g) => playUi(g, newEffectState(), name, 0.05)));
  const tunes: [string, number, Partial<Mood>][] = [
    ["music 0.1", 0.1, {}], ["music 0.5", 0.5, {}], ["music 0.9", 0.9, {}],
    ["music 0.9 moonstruck", 0.9, { moonstruck: true }], ["music menu", 0, { playing: false }], ["music 0.9 dawn", 0.9, { dawn: 0.8 }],
  ];
  for (const [name, speed, extra] of tunes) out[name] = stats(await render(30, (g) => play(speed, extra)(g, 30)));
  for (const speed of [0.1, 0.5, 0.9]) for (const grounded of [true, false]) {
    out[`beds ${speed} ${grounded ? "ground" : "air"}`] = stats(await render(4, (g) => updateBeds(buildBeds(g), 0, true, speed, grounded, false)));
  }
  // The whole mix, with effects arriving as they would in a busy run.
  for (const speed of [0.1, 0.5, 0.9]) {
    out[`mix ${speed}`] = stats(await render(30, (g) => {
      play(speed, { moonstruck: speed > 0.8 })(g, 30);
      updateBeds(buildBeds(g), 0, true, speed, true, false);
      const fx = newEffectState();
      const cycle = ["curl", "uncurl", "launch", "firefly", "firefly", "firefly x8", "smooth", "dew", "leap", "splash", "thud", "new land"];
      for (let i = 0; i < 90; i++) playEvent(g, fx, EVENTS[cycle[i % cycle.length]!]!, 0.3 + i * 0.32);
    }));
  }
  // Everything at once at full volume: the headroom check.
  out["stress"] = stats(await render(3, (g) => {
    g.sfx.gain.value = 1; g.music.gain.value = 1;
    play(0.9, { moonstruck: true })(g, 3);
    updateBeds(buildBeds(g), 0, true, 1, true, false);
    for (const e of Object.values(EVENTS)) playEvent(g, newEffectState(), e, 1);
  }));
  return out;
}
Object.assign(window, { measure });
