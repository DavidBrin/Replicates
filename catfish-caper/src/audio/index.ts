/**
 * The audio layer's public API (SPEC §4.1, §8.8). Every sound is synthesised
 * at runtime from Game Boy–style voices — two pulse channels with selectable
 * duty, a 32-step wave channel and LFSR noise — and every tune is original.
 * No audio file exists in the repository.
 *
 * Silence is a supported mode: with no AudioContext (SSR, jsdom, a refused
 * constructor) or before `unlock()`, every method is a quiet no-op.
 */
import type { GameEvent } from "@/engine";
import { midiToHz } from "./notes";
import { MusicScheduler } from "./scheduler";
import {
  cuesFor,
  recipeFor,
  sonarIntervalMs,
  sonarPing,
  throbIntervalMs,
  throbPulse,
  uiRecipe,
  type Recipe,
} from "./sfx";
import { DRUM_VOICES, SONGS, type NoteEvent, type Song } from "./songs";
import { createSynth, playNote, type NoteVoice, type Synth } from "./synth";

export type MusicTrack =
  /** The title-screen theme. */
  | "title"
  /** The quiet in-game loop under the sonar (one per zone feel, same track). */
  | "reef"
  /** The game-over sting, played once. */
  | "gameOver"
  /** The high-score fanfare under the name entry. */
  | "highScore";

export type UiSound =
  | "move"
  | "select"
  | "back"
  | "pause"
  /** One typewriter blip per revealed character group in a text box. */
  | "text"
  /** A refused action (a disabled menu item, a full name). */
  | "deny";

export interface Volumes {
  /** 0..1 */
  readonly sfx: number;
  /** 0..1 */
  readonly music: number;
}

/** The continuous in-play state the ambient layer follows every tick. */
export interface Ambience {
  /** True while a level is actually being played (not paused, not on a menu). */
  readonly playing: boolean;
  /** Crumbs left / crumbs at level start, 0..1 — the sonar pings faster as it falls. */
  readonly crumbsLeft: number;
  /** True while any shark is dazed: the throbbing flee loop replaces the sonar. */
  readonly dazed: boolean;
  /** True in the last stretch of a daze: the flee loop doubles its rate. */
  readonly dazeEnding: boolean;
}

export interface GameAudio {
  /**
   * Creates or resumes the AudioContext. Call it from inside a user-gesture
   * handler (keydown, pointerdown); browsers start audio suspended.
   */
  unlock(): void;
  /** True once a context exists and is running. */
  readonly unlocked: boolean;
  /** Plays the sounds one tick's engine events call for (at most one per kind). */
  handleEvents(events: readonly GameEvent[]): void;
  ui(sound: UiSound): void;
  /** Starts `track` (restarting nothing if it is already playing); null stops music. */
  music(track: MusicTrack | null): void;
  /** Called once per tick with the play state; drives the sonar and flee loops. */
  ambience(state: Ambience): void;
  setVolumes(volumes: Volumes): void;
  /** Pause everything (tab hidden, game paused) and pick up where it left off. */
  suspend(): void;
  resume(): void;
  dispose(): void;
}

export interface AudioOptions {
  /** Injected so tests pass a fake and nothing is constructed during SSR. */
  readonly contextFactory?: () => AudioContext;
  readonly volumes?: Volumes;
}

export const DEFAULT_VOLUMES: Volumes = { sfx: 0.8, music: 0.6 };

/** Most voices alive at once; past it the oldest is cut (a crumb spree cannot pile up nodes). */
export const MAX_VOICES = 14;
/** How long after a resume the clock is checked for an interrupted (frozen) context. */
export const RECOVERY_CHECK_MS = 150;
/** How far ahead of the clock the ambient loops schedule. */
const AMBIENT_AHEAD_S = 0.05;

const clamp01 = (n: number, fallback: number): number =>
  Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;

function defaultFactory(): AudioContext {
  const Ctor =
    typeof globalThis.AudioContext === "function"
      ? globalThis.AudioContext
      : (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) throw new Error("Web Audio is unavailable in this environment");
  return new Ctor();
}

type AmbientMode = "off" | "sonar" | "throb" | "throbFast";

/** Everything tied to one AudioContext; rebuilt whole when a context is lost. */
interface Graph {
  readonly ctx: AudioContext;
  readonly synth: Synth;
  readonly sfxBus: GainNode;
  readonly musicBus: GainNode;
  readonly voices: { voice: NoteVoice; music: boolean; end: number }[];
}

export function createAudio(options: AudioOptions = {}): GameAudio {
  const factory = options.contextFactory ?? defaultFactory;
  let volumes: Volumes = {
    sfx: clamp01(options.volumes?.sfx ?? DEFAULT_VOLUMES.sfx, DEFAULT_VOLUMES.sfx),
    music: clamp01(options.volumes?.music ?? DEFAULT_VOLUMES.music, DEFAULT_VOLUMES.music),
  };

  let graph: Graph | null = null;
  let noContext = false;
  let disposed = false;
  /** The game asked for a pause; gestures must not undo it. */
  let heldSuspended = false;
  /** The track the game wants, whether or not it can sound yet. */
  let wanted: MusicTrack | null = null;
  let playing: MusicTrack | null = null;
  let ambientMode: AmbientMode = "off";
  let nextAmbient = 0;
  let recoveryTimer: ReturnType<typeof setTimeout> | null = null;

  const running = (): boolean => !disposed && graph !== null && graph.ctx.state === "running";

  /* ------------------------------------------------------------ voices --- */

  function trackVoice(g: Graph, voice: NoteVoice, music: boolean, end: number): void {
    const now = g.ctx.currentTime;
    for (let i = g.voices.length - 1; i >= 0; i--) {
      if ((g.voices[i] as { end: number }).end < now) g.voices.splice(i, 1);
    }
    g.voices.push({ voice, music, end });
    // Steal from effects first: the tune is not what should drop out.
    while (g.voices.length > MAX_VOICES) {
      const victim = g.voices.findIndex((v) => !v.music);
      const [gone] = g.voices.splice(victim === -1 ? 0 : victim, 1);
      gone?.voice.cut(now);
    }
  }

  function playRecipe(g: Graph, recipe: Recipe, bus: GainNode, when: number, gain = 1): void {
    for (const t of recipe.tones) {
      const start = when + t.at;
      const voice = playNote(g.synth, bus, {
        voice: t.voice,
        freq: t.freq,
        freqEnd: t.freqEnd,
        when: start,
        dur: t.dur,
        vol: t.vol,
        env: t.env,
        vibrato: t.vibrato,
        gain,
      });
      trackVoice(g, voice, false, start + t.dur);
    }
  }

  /* ------------------------------------------------------------- music --- */

  function playMusicNote(g: Graph, song: Song, e: NoteEvent, when: number, dt: number): void {
    let spec;
    if (e.drum) {
      const d = DRUM_VOICES[e.drum];
      spec = {
        voice: d.voice,
        freq: d.freq,
        freqEnd: d.freqEnd,
        when,
        dur: d.dur,
        vol: d.vol * (e.vol / 10),
        env: "fall" as const,
        gain: song.mix,
      };
    } else if (e.midi !== null) {
      spec = {
        voice: e.voice,
        freq: midiToHz(e.midi),
        when,
        dur: e.steps * dt * 0.97,
        vol: e.vol,
        env: e.env,
        gain: song.mix,
      };
    } else return;
    trackVoice(g, playNote(g.synth, g.musicBus, spec), true, when + spec.dur);
  }

  const scheduler = new MusicScheduler({
    now: () => graph?.ctx.currentTime ?? 0,
    play: (e, when, dt) => {
      if (graph && scheduler.current) playMusicNote(graph, scheduler.current, e, when, dt);
    },
    onEnd: () => {
      // A sting has played out: let the same track be asked for again.
      playing = null;
      wanted = null;
    },
  });

  function stopMusicNow(): void {
    scheduler.stop();
    playing = null;
    if (!graph) return;
    const now = graph.ctx.currentTime;
    for (const v of graph.voices) if (v.music) v.voice.cut(now);
    graph.voices.splice(0, graph.voices.length, ...graph.voices.filter((v) => !v.music));
  }

  function startWanted(): void {
    if (!running() || heldSuspended) return;
    if (wanted === null) {
      if (playing !== null) stopMusicNow();
      return;
    }
    if (playing === wanted && scheduler.current) {
      scheduler.resume(); // paused where it was: pick up there
      return;
    }
    stopMusicNow();
    playing = wanted;
    scheduler.start(SONGS[wanted]);
  }

  /* ----------------------------------------------------------- context --- */

  function applyVolumes(g: Graph): void {
    const t = g.ctx.currentTime;
    g.sfxBus.gain.setTargetAtTime(volumes.sfx, t, 0.01);
    g.musicBus.gain.setTargetAtTime(volumes.music, t, 0.01);
  }

  function build(): Graph | null {
    if (noContext || disposed) return null;
    let ctx: AudioContext;
    try {
      ctx = factory();
    } catch {
      noContext = true; // silence mode: never retried, never an error
      return null;
    }
    const sfxBus = ctx.createGain();
    const musicBus = ctx.createGain();
    sfxBus.gain.value = volumes.sfx;
    musicBus.gain.value = volumes.music;
    sfxBus.connect(ctx.destination);
    musicBus.connect(ctx.destination);
    const g: Graph = { ctx, synth: createSynth(ctx), sfxBus, musicBus, voices: [] };
    ctx.onstatechange = () => {
      if (graph !== g) return;
      if (ctx.state === "running") startWanted();
      else scheduler.pause(); // interrupted or suspended: the clock is not ticking
    };
    return g;
  }

  function teardown(): void {
    stopMusicNow();
    const old = graph;
    graph = null;
    ambientMode = "off";
    if (old) {
      old.ctx.onstatechange = null;
      void Promise.resolve(old.ctx.close()).catch(() => {});
    }
  }

  function clearRecovery(): void {
    if (recoveryTimer !== null) clearTimeout(recoveryTimer);
    recoveryTimer = null;
  }

  /**
   * Bring a context back to `running`. iOS can leave one `interrupted`, or
   * report `running` with a frozen clock; both are handled by rebuilding it —
   * cheap, because everything is synthesised.
   */
  function recover(): void {
    if (disposed || heldSuspended || !graph) return;
    if (graph.ctx.state === "closed") {
      teardown();
      graph = build();
      void tryResume();
      return;
    }
    const g = graph;
    const frozenAt = g.ctx.currentTime;
    if (g.ctx.state !== "running") void tryResume();
    clearRecovery();
    recoveryTimer = setTimeout(() => {
      recoveryTimer = null;
      if (disposed || graph !== g || heldSuspended) return;
      const stuck = g.ctx.state !== "running" || g.ctx.currentTime === frozenAt;
      if (!stuck) return;
      teardown();
      graph = build();
      void tryResume();
    }, RECOVERY_CHECK_MS);
  }

  async function tryResume(): Promise<void> {
    const g = graph;
    if (!g) return;
    try {
      await g.ctx.resume();
    } catch {
      return; // not inside a gesture: the next one will do it
    }
    if (graph === g && g.ctx.state === "running") startWanted();
  }

  /* ------------------------------------------------------------ public --- */

  const audio: GameAudio = {
    unlock() {
      if (disposed) return;
      if (!graph) {
        graph = build();
        if (graph && !heldSuspended) void tryResume();
        return;
      }
      if (heldSuspended || graph.ctx.state === "running") return;
      recover();
    },

    get unlocked() {
      return running();
    },

    handleEvents(events) {
      if (!running() || !graph) return;
      const g = graph;
      const now = g.ctx.currentTime;
      for (const cue of cuesFor(events)) playRecipe(g, recipeFor(cue), g.sfxBus, now);
    },

    ui(sound) {
      if (!running() || !graph) return;
      playRecipe(graph, uiRecipe(sound), graph.sfxBus, graph.ctx.currentTime);
    },

    music(track) {
      if (disposed) return;
      wanted = track;
      if (!running()) {
        // Locked: remember the request; it starts on unlock.
        if (track === null) stopMusicNow();
        return;
      }
      startWanted();
    },

    ambience(state) {
      if (!running() || !graph || heldSuspended) return;
      const g = graph;
      const now = g.ctx.currentTime;
      const mode: AmbientMode = !state.playing
        ? "off"
        : state.dazed
          ? state.dazeEnding
            ? "throbFast"
            : "throb"
          : "sonar";
      if (mode === "off") {
        ambientMode = "off";
        return;
      }
      if (mode !== ambientMode) {
        const wasOff = ambientMode === "off";
        ambientMode = mode;
        // Entering play waits a beat; a switch between loops sounds at once.
        nextAmbient = now + (wasOff ? 0.3 : 0);
      }
      const intervalS =
        (mode === "sonar" ? sonarIntervalMs(state.crumbsLeft) : throbIntervalMs(mode === "throbFast")) / 1000;
      if (nextAmbient < now - intervalS) nextAmbient = now; // after a stall, do not burst
      while (nextAmbient < now + AMBIENT_AHEAD_S) {
        const recipe = mode === "sonar" ? sonarPing() : throbPulse(mode === "throbFast");
        playRecipe(g, recipe, g.sfxBus, Math.max(nextAmbient, now));
        nextAmbient += intervalS;
      }
    },

    setVolumes(next) {
      volumes = { sfx: clamp01(next.sfx, volumes.sfx), music: clamp01(next.music, volumes.music) };
      if (graph) applyVolumes(graph);
    },

    suspend() {
      if (disposed) return;
      heldSuspended = true;
      clearRecovery();
      scheduler.pause();
      if (graph && graph.ctx.state === "running") void Promise.resolve(graph.ctx.suspend()).catch(() => {});
    },

    resume() {
      if (disposed) return;
      heldSuspended = false;
      if (!graph) return; // never unlocked: the first gesture does it
      if (graph.ctx.state === "running") startWanted();
      recover();
    },

    dispose() {
      if (disposed) return;
      clearRecovery();
      teardown();
      disposed = true;
      wanted = null;
    },
  };
  return audio;
}
