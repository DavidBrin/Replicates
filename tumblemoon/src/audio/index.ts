/**
 * Synthesised sound for Tumblemoon. Silence is a supported mode: with no AudioContext,
 * before `unlock()` or while suspended, every call is a quiet no-op.
 */
import type { GameEvent } from "../engine/types.ts";
import { buildBeds, stopBeds, updateBeds, type Beds } from "./beds.ts";
import { duckFor, newEffectState, playEvent, playUi } from "./effects.ts";
import { buildGraph, type Graph } from "./graph.ts";
import { fallAsleep, newMood, newMusic, scheduleMusic, wake } from "./music.ts";
import { landRoot } from "./theory.ts";
import type { GameAudio } from "./types.ts";

export const TIMER_MS = 25;
export const LOOKAHEAD_S = 0.1;
const VOLUME_TAU = 0.03;

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
/** Ears hear loudness as a curve; this spreads the slider's steps more evenly. */
export const volumeGain = (v: number) => clamp01(v) ** 1.5;

export function createAudio(options: { createContext?: () => AudioContext } = {}): GameAudio {
  const create = options.createContext ?? (() => new AudioContext());
  let ctx: AudioContext | null = null;
  let graph: Graph | null = null;
  let beds: Beds | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let failed = false, disposed = false, held = false, resuming = false;
  const volumes = { sound: 0.7, music: 0.6 };
  const mood = newMood();
  const music = newMusic();
  const effects = newEffectState();

  /** Nothing is scheduled on a frozen clock: it would all sound at once on resume. */
  const live = () => !held && graph !== null && ctx !== null && (ctx.state === "running" || resuming);

  function pump(): void {
    if (!graph || !ctx || held || ctx.state !== "running" || volumes.music === 0) return;
    try {
      scheduleMusic(graph, music, mood, ctx.currentTime, ctx.currentTime + LOOKAHEAD_S);
    } catch { /* a failed note is not worth a broken game */ }
  }
  function startTimer(): void {
    if (timer === null) timer = setInterval(pump, TIMER_MS);
  }
  function stopTimer(): void {
    if (timer !== null) clearInterval(timer);
    timer = null;
  }
  function resumeContext(): void {
    if (!ctx || ctx.state === "running" || ctx.state === "closed") return;
    resuming = true;
    const done = () => { resuming = false; };
    try { ctx.resume().then(done, done); } catch { done(); }
  }
  function applyVolumes(): void {
    if (!graph || !ctx) return;
    graph.sfx.gain.setTargetAtTime(volumeGain(volumes.sound), ctx.currentTime, VOLUME_TAU);
    graph.music.gain.setTargetAtTime(volumeGain(volumes.music), ctx.currentTime, VOLUME_TAU);
  }
  function build(): void {
    if (graph || failed) return;
    try {
      ctx = create();
      graph = buildGraph(ctx);
      graph.sfx.gain.value = volumeGain(volumes.sound);
      graph.music.gain.value = volumeGain(volumes.music);
      beds = buildBeds(graph);
    } catch {
      failed = true;
      try { void ctx?.close().catch(() => {}); } catch { /* already gone */ }
      ctx = graph = beds = null;
    }
  }
  function duck(depth: number, hold: number): void {
    const gain = graph!.duck.gain;
    const at = ctx!.currentTime;
    gain.cancelScheduledValues(at);
    gain.setTargetAtTime(depth, at, 0.03);
    gain.setTargetAtTime(1, at + hold, 0.35);
  }
  function handle(e: GameEvent): void {
    const at = ctx!.currentTime + 0.005;
    if (e.type === "newLand") effects.root = landRoot(e.index);
    if (volumes.sound > 0) playEvent(graph!, effects, e, at);
    if (e.type === "asleep" && volumes.music > 0) fallAsleep(graph!, music, at);
    else if (e.type === "asleep") music.asleep = true;
    const d = duckFor(e);
    if (d) duck(d.depth, d.hold);
  }

  return {
    unlock() {
      if (disposed) return;
      build();
      if (!graph || held) return;
      resumeContext();
      startTimer();
    },
    setVolumes(next) {
      volumes.sound = clamp01(next.sound);
      volumes.music = clamp01(next.music);
      try { applyVolumes(); } catch { /* silence */ }
    },
    notify(events) {
      if (!live()) return;
      for (const e of events) {
        try { handle(e); } catch { /* silence */ }
      }
    },
    frame(f) {
      mood.playing = f.playing;
      mood.speed = f.speed;
      mood.moonstruck = f.moonstruck;
      mood.dawn = f.dawn;
      mood.tempo = f.tempo;
      if (f.landIndex !== mood.landIndex) {
        mood.landIndex = f.landIndex;
        effects.root = landRoot(f.landIndex);
      }
      // A new run or the title.
      if (music.asleep && !f.asleep) wake(graph, music, ctx?.currentTime ?? 0);
      if (!beds || !ctx || held || ctx.state !== "running") return;
      updateBeds(beds, ctx.currentTime, f.playing && volumes.sound > 0, f.speed, f.grounded, f.inWater);
    },
    ui(sound) {
      if (!live() || volumes.sound === 0) return;
      try { playUi(graph!, effects, sound, ctx!.currentTime + 0.005); } catch { /* silence */ }
    },
    suspend() {
      if (disposed) return;
      held = true;
      stopTimer();
      // Back before the suspend settled: it would otherwise land after the resume and stay silent.
      try { void ctx?.suspend().then(() => { if (!held && !disposed) resumeContext(); }).catch(() => {}); } catch { /* silence */ }
    },
    resume() {
      if (disposed) return;
      held = false;
      if (!graph) return;
      resumeContext();
      startTimer();
    },
    dispose() {
      if (disposed) return;
      disposed = held = true;
      stopTimer();
      try {
        if (beds) stopBeds(beds);
        void ctx?.close().catch(() => {});
      } catch { /* already gone */ }
      ctx = graph = beds = null;
    },
  };
}
