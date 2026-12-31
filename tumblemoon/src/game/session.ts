import type { GameAudio } from "../audio/types.ts";
import { autopilot, createCoach, SPOKEN_LEAD } from "../engine/autopilot.ts";
import { hashString } from "../engine/prng.ts";
import { createRun, dawnCloseness, scoreOf, step } from "../engine/step.ts";
import { TUNING } from "../engine/tuning.ts";
import type { GameEvent, Mode, RunState } from "../engine/types.ts";
import type { HoldButton } from "../input/button.ts";
import { progress as rules } from "../progress/index.ts";
import type { Progress, RunSummary } from "../progress/types.ts";
import { drawPeltSwatch } from "../render/cast/index.ts";
import { createRenderer } from "../render/index.ts";
import { inksFor, PELTS } from "../render/inks.ts";
import type { Box } from "../render/keepout.ts";
import type { Renderer } from "../render/types.ts";
import { DEFAULT_SETTINGS, parseSettings } from "../storage/settings.ts";
import { KEYS, type Store } from "../storage/store.ts";
import type { CreateUi, Settings, Ui, UiActions, UiModel } from "../ui/types.ts";
import { createPlayback, createRecorder, type InputRecorder } from "./inputLog.ts";
import { localDate, moonPhase, moonPhaseName } from "./moon.ts";

const MAX_CATCH_UP = 0.1;
/** How long the sleeping pangolin is left alone before the result appears. */
const SLEEP_SECONDS = 1.2;

export interface SessionParts {
  canvas: HTMLCanvasElement; uiRoot: HTMLElement; store: Store; audio: GameAudio;
  createUi: CreateUi; createButton: (active: () => boolean) => HoldButton;
  now?: () => Date; random?: () => number; win?: Window;
}
export interface Session {
  readonly ui: Ui;
  readonly run: RunState; readonly ghost: RunState | null;
  readonly progress: Progress; readonly settings: Settings;
  /** Where the pangolin was last drawn on the stage. */
  readonly body: Box;
  /** Test hooks: stop the clock, crank it by hand, let the bot play. */
  freeze(on: boolean): void; advance(ticks: number): void; setBot(on: boolean): void;
  dispose(): void;
}

export function createSession(parts: SessionParts): Session {
  const { canvas, store, audio } = parts;
  const win = parts.win ?? window; const now = parts.now ?? (() => new Date()); const random = parts.random ?? Math.random;
  const renderer: Renderer = createRenderer(canvas);
  const reducedQuery = win.matchMedia?.("(prefers-reduced-motion: reduce)");
  const reduced = () => settings.motion === "less" || (settings.motion === "auto" && !!reducedQuery?.matches);

  let settings = parseSettings(store.read(KEYS.settings));
  let progress = rules.parse(store.read(KEYS.progress));
  let summary: RunSummary | null = null;

  let run: RunState; let ghost: RunState | null = null;
  let ghostInput: ((tick: number) => boolean) | null = null;
  let recorder: InputRecorder = createRecorder();
  let scene: "title" | "play" | "over" = "title";
  let paused = false, frozen = false, bot = false, settled = false;
  let endingText = "";
  let nextGoalCheck = 0;
  let runDate = localDate(now());
  let ratio = win.devicePixelRatio;
  let acc = 0, time = 0, last: number | null = null, frameId = 0;
  let hint: "hold" | "release" | null = null;
  let coach = createCoach();
  let announced = new Set<string>();
  /** The last land whose water was pointed out, to someone who has yet to leap one. */
  let warned = -1;
  const events: GameEvent[] = [];

  /** Rounded, so that the art baked for a phase lasts the whole session. */
  const moonNow = () => Math.round(moonPhase(now()) * 500) / 500;
  const freshSeed = () => Math.floor(random() * 0xffffffff) >>> 0;
  const button = parts.createButton(() => scene === "play" && !paused);

  function begin(kind: "title" | Mode): void {
    acc = 0; settled = false; nextGoalCheck = 0; paused = false; hint = null; ghost = null; ghostInput = null; summary = null;
    announced = new Set(); warned = -1; coach = createCoach(kind === "title" ? 0 : SPOKEN_LEAD); recorder = createRecorder(); button.release();
    if (kind === "title") {
      scene = "title"; run = createRun({ mode: "stroll", seed: freshSeed() });
    } else {
      scene = "play"; runDate = localDate(now());
      const tonight = kind === "tonight";
      const seed = tonight ? hashString(`tumblemoon ${runDate}`) : freshSeed();
      run = createRun({ mode: kind, seed, multiplier: kind === "roll" ? rules.multiplier(progress) : 1 });
      const saved = progress.tonight;
      if (tonight && saved?.date === runDate) {
        ghost = createRun({ mode: "tonight", seed }); ghostInput = createPlayback(saved.ghost);
      }
    }
    renderer.reset(run);
  }

  function tick(): void {
    // Taken every tick, held or not: a press left waiting would stretch the hold past its release.
    const pressed = button.takePress();
    const advice = coach(run);
    const hold = scene === "title" ? advice : bot ? autopilot(run) : pressed || button.held;
    if (scene === "play" && run.mode === "tonight") recorder.note(run.tick, hold);
    step(run, hold, events);
    hint = teaching() ? (advice ? "hold" : "release") : null;
    if (ghost && ghostInput) step(ghost, ghostInput(ghost.tick), []);
    if (events.length === 0) return;
    if (scene !== "title") audio.notify(events);
    renderer.notify(events, run);
    for (const e of events) {
      if (scene === "play" && e.type === "newLand") ui.announce(inksFor(e.index).name, "land");
      if (e.type === "asleep") endingText = describeEnding();
      if (e.type === "land" && scene === "play") buzz(e.grade === "smooth" ? 12 : e.grade === "thud" ? 28 : 0);
    }
    events.length = 0;
  }
  function buzz(ms: number): void {
    if (ms > 0 && settings.haptics && !settings.muted) { try { win.navigator.vibrate?.(ms); } catch { /* not allowed */ } }
  }

  const leapt = () => (progress.totals.leaps ?? 0) + run.stats.leaps > 0;
  const onApproach = () => { const { slideX, waterX0 } = run.terrain.landAt(run.x); return run.x >= slideX && run.x < waterX0; };
  const teaching = () => scene === "play" && run.phase === "rolling"
    && (settings.coach === "on" || (settings.coach === "auto" && ((!progress.taught && run.stats.smooth < 3) || (!leapt() && onApproach()))));

  /** Until the first leap, words go up a little before each long slide. */
  function warnOfWater(): void {
    if (settings.coach === "off" || run.landIndex <= warned || leapt() || run.phase !== "rolling") return;
    if (run.x < run.terrain.land(run.landIndex).slideX - 700) return;
    warned = run.landIndex; ui.announce("Water ahead. Hold down the long slope, let go on the ramp.", "water");
  }

  const describeEnding = (): string => {
    if (run.ending === "water") return "Too slow off the ramp. The water got you.";
    if (run.inWater) return "Dawn caught you in the water.";
    return "Dawn caught you on the hills.";
  };

  /** Counts the run toward scores, totals and goals. Also when it is left early: a goal announced is a goal kept. */
  function bank(early: boolean): ReturnType<typeof rules.finishRun> | null {
    if (settled || scene !== "play" || run.mode === "stroll") return null;
    settled = true;
    const result = rules.finishRun(progress, { mode: run.mode, score: scoreOf(run), stats: run.stats, multiplier: run.multiplier, date: runDate, inputLog: recorder.log });
    // A trail left early sets no daily best: its ghost would have no ending to replay.
    progress = early ? { ...result.progress, tonight: progress.tonight } : result.progress;
    store.write(KEYS.progress, progress);
    return result;
  }

  function finish(): void {
    const result = bank(false);
    if (!result) return;
    summary = result.summary;
    scene = "over"; button.release(); ui.show("over");
    if (result.summary.unlocked) audio.ui("unlock"); else if (result.summary.finished.length > 0) audio.ui("goal");
  }

  /** Three smooth landings in any mode, Stroll included, and the Auto coach has only the water left to teach. */
  function noteTaught(): void {
    if (progress.taught || run.stats.smooth < 3) return;
    progress = { ...progress, taught: true }; store.write(KEYS.progress, progress);
  }

  function announceGoals(): void {
    if (run.mode === "stroll" || run.tick < nextGoalCheck) return;
    nextGoalCheck = run.tick + 30;
    for (const page of rules.pages(progress)) if (page.state === "open") for (const g of page.goals) {
      if (g.done || announced.has(g.id)) continue;
      const have = run.stats[g.stat] + (g.scope === "total" ? progress.totals[g.stat] ?? 0 : 0);
      if (have >= g.target) { announced.add(g.id); ui.announce(g.text, "goal"); audio.ui("goal"); }
    }
  }

  function advance(seconds: number): void {
    acc = Math.min(acc + seconds, MAX_CATCH_UP);
    while (acc >= TUNING.dt) { acc -= TUNING.dt; tick(); }
  }

  function paint(dt: number): void {
    const playing = scene === "play" && !paused;
    if (!paused) time += dt;
    renderer.draw({
      run, ghost, alpha: acc / TUNING.dt, time, dt: paused ? 0 : dt, scene, pelt: progress.pelt,
      moonPhase: moonNow(), reducedMotion: reduced(), hint,
    });
    audio.frame({
      playing: playing && run.phase === "rolling", speed: Math.min(1, Math.hypot(run.vx, run.vy) / TUNING.maxSpeed), grounded: run.grounded,
      curled: run.holding, inWater: run.inWater, moonstruck: run.moonstruck > 0, asleep: scene !== "title" && run.phase === "asleep", dawn: dawnCloseness(run), landIndex: run.landIndex, tempo: run.tempo,
    });
    if (scene === "play") {
      noteTaught(); announceGoals(); warnOfWater();
      ui.hud({
        mode: run.mode, score: scoreOf(run), metres: Math.floor(run.stats.metres), multiplier: run.multiplier,
        streak: Math.min(3, run.streak), moonstruck: run.moonstruck > 0, moon: run.moonstruck / TUNING.moonstruckSeconds,
        landName: inksFor(run.landIndex).name, ghostLead: ghost ? Math.round((run.x - ghost.x) / TUNING.unitsPerMetre) : null,
      });
    }
    if (scene === "play" && !paused && run.phase === "asleep" && !settled && run.phaseTicks * TUNING.dt >= SLEEP_SECONDS) finish();
  }

  function loop(stamp: number): void {
    frameId = win.requestAnimationFrame(loop);
    const dt = last === null ? 0 : Math.min(0.25, (stamp - last) / 1000);
    last = stamp;
    // Moving to a screen of another density does not always fire a resize.
    if (ratio !== win.devicePixelRatio) onResize();
    if (frozen) return;
    button.pollGamepad();
    if (!paused) advance(dt);
    paint(dt);
  }

  function applyVolumes(): void {
    const k = settings.muted ? 0 : 0.1;
    audio.setVolumes({ sound: settings.sound * k, music: settings.music * k });
  }
  function pause(): void {
    if (scene !== "play" || paused) return;
    paused = true; button.release(); ui.show("paused");
  }

  const actions: UiActions = {
    start(mode) { audio.unlock(); begin(mode); ui.show("play"); ui.announce(inksFor(0).name, "land"); },
    pause,
    resume() { if (scene === "play") { paused = false; last = null; button.release(); ui.show("play"); } },
    restart() { bank(true); const mode = run.mode; begin(mode); ui.show("play"); ui.announce(inksFor(0).name, "land"); },
    quit() { bank(true); begin("title"); ui.show("title"); },
    changeSettings(patch) { settings = parseSettings({ ...settings, ...patch }); store.write(KEYS.settings, settings); applyVolumes(); },
    choosePelt(id) { if (rules.isUnlocked(progress, id)) { progress = { ...progress, pelt: id }; store.write(KEYS.progress, progress); } },
    eraseProgress() {
      progress = rules.fresh(); store.remove(KEYS.progress); summary = null;
      // A run in play was earned before the erase, so it is dropped unbanked and a new one waits, paused.
      if (scene === "play") { begin(run.mode); paused = true; }
    },
    async copyResult() {
      const text = shareText();
      try { await win.navigator.clipboard.writeText(text); return { ok: true, text }; } catch { return { ok: false, text }; }
    },
    sound(name) { audio.unlock(); audio.ui(name); },
    drawPelt(target, id, curl) {
      const c = target.getContext("2d"); if (!c) return;
      const ratio = Math.min(2, win.devicePixelRatio || 1); const w = target.clientWidth || 96, h = target.clientHeight || 96;
      target.width = w * ratio; target.height = h * ratio; c.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawPeltSwatch(c, w, h, PELTS.find((x) => x.id === id) ?? PELTS[0]!, curl);
    },
    demo,
  };

  function shareText(): string {
    if (!summary) return "";
    const metres = Math.floor(summary.stats.metres).toLocaleString("en-US");
    const what = summary.mode === "tonight" ? `Tonight's trail, ${summary.date}` : "Tumblemoon";
    return `${what}: ${summary.score.toLocaleString("en-US")} points. Rolled ${metres} m through ${summary.stats.lands} land${summary.stats.lands === 1 ? "" : "s"} ${run.ending === "water" ? "to the water's edge" : "before dawn"}, with ${summary.stats.smooth} smooth landings.`;
  }

  /** The How to play page's little self-playing window. */
  function demo(target: HTMLCanvasElement, onHold: (holding: boolean) => void): () => void {
    const mini = createRenderer(target); let r = createRun({ mode: "stroll", seed: 7 }); let advise = createCoach(); const out: GameEvent[] = [];
    let id = 0, before: number | null = null, left = 0, held: boolean | null = null, t = 0;
    const size = () => mini.resize(target.clientWidth || 320, target.clientHeight || 180, win.devicePixelRatio || 1);
    size(); mini.reset(r);
    const frame = (stamp: number) => {
      id = win.requestAnimationFrame(frame);
      const dt = before === null ? 0 : Math.min(MAX_CATCH_UP, (stamp - before) / 1000); before = stamp; t += dt; left += dt;
      while (left >= TUNING.dt) { left -= TUNING.dt; step(r, advise(r), out); }
      mini.notify(out, r); out.length = 0;
      if (r.landIndex > 2) { r = createRun({ mode: "stroll", seed: 7 }); advise = createCoach(); mini.reset(r); }
      if (r.holding !== held) { held = r.holding; onHold(held); }
      mini.draw({ run: r, ghost: null, alpha: left / TUNING.dt, time: t, dt, scene: "demo", pelt: progress.pelt, moonPhase: moonNow(), reducedMotion: reduced(), hint: null });
    };
    id = win.requestAnimationFrame(frame); win.addEventListener("resize", size);
    return () => { win.cancelAnimationFrame(id); win.removeEventListener("resize", size); };
  }

  const model = (): UiModel => {
    const today = localDate(now());
    return {
      settings, best: progress.best, bestMetres: progress.bestMetres, multiplier: rules.multiplier(progress),
      tonight: progress.tonight?.date === today ? { date: today, best: progress.tonight.best } : null,
      moonPhaseName: moonPhaseName(moonPhase(now())), pages: rules.pages(progress),
      inks: PELTS.map((x) => ({ id: x.id, name: x.name, unlocked: rules.isUnlocked(progress, x.id), unlockPage: rules.unlockPage(x.id), selected: progress.pelt === x.id })),
      summary, ending: endingText, canHaptics: typeof win.navigator.vibrate === "function",
    };
  };

  const onResize = () => { ratio = win.devicePixelRatio; renderer.resize(canvas.clientWidth || win.innerWidth, canvas.clientHeight || win.innerHeight, win.devicePixelRatio || 1); };
  const onHidden = () => { if (win.document.hidden) { pause(); audio.suspend(); } else { last = null; audio.resume(); } };
  const onBlur = () => pause();
  const onGesture = () => audio.unlock();

  begin("title");
  const ui = parts.createUi(parts.uiRoot, model, actions);
  onResize(); applyVolumes(); ui.show("title");
  win.addEventListener("resize", onResize); win.addEventListener("blur", onBlur);
  win.document.addEventListener("visibilitychange", onHidden);
  for (const type of ["pointerup", "keydown", "touchend"]) win.addEventListener(type, onGesture);
  frameId = win.requestAnimationFrame(loop);

  return {
    ui,
    get body() { return renderer.body; },
    get run() { return run; }, get ghost() { return ghost; }, get progress() { return progress; }, get settings() { return settings; },
    freeze(on) { frozen = on; last = null; },
    advance(ticks) { for (let i = 0; i < ticks; i++) tick(); acc = 0; paint(ticks * TUNING.dt); },
    setBot(on) { bot = on; },
    dispose() {
      win.cancelAnimationFrame(frameId); button.dispose(); audio.dispose();
      win.removeEventListener("resize", onResize); win.removeEventListener("blur", onBlur);
      win.document.removeEventListener("visibilitychange", onHidden);
      for (const type of ["pointerup", "keydown", "touchend"]) win.removeEventListener(type, onGesture);
    },
  };
}
export { DEFAULT_SETTINGS };
