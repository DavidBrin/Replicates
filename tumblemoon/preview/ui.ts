// The interface on its own, over a still print. Pick a state with ?screen= and ?state=.
//   screen: title play paused over howto goals settings
//   state:  fresh (default is a returning player) best page unlock tonight struck stroll refused muted buzz erase slips long
//   land:   0 to 5, the inks behind it; focus=1 shows the keyboard ring
import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource/alegreya-sans/latin-500.css";
import "@fontsource/alegreya-sans/latin-700.css";
import { createRng } from "../src/engine/prng.ts";
import type { RunStats } from "../src/engine/types.ts";
import { progress as rules } from "../src/progress/index.ts";
import { PAGES } from "../src/progress/goals.ts";
import type { Progress, RunSummary } from "../src/progress/types.ts";
import { cutDisc, gouge } from "../src/render/carve.ts";
import { DAWN, inksFor, PELTS, type PeltId } from "../src/render/inks.ts";
import { DEFAULT_SETTINGS } from "../src/storage/settings.ts";
import { createUi } from "../src/ui/index.ts";
import type { Settings, ScreenName, UiActions, UiModel } from "../src/ui/types.ts";

const query = new URLSearchParams(location.search);
const screen = (query.get("screen") ?? "title") as ScreenName;
const states = new Set((query.get("state") ?? "").split(","));
const land = Number(query.get("land") ?? 0);

/** A still hill with a pangolin where the game's camera puts it. */
function paintStill(canvas: HTMLCanvasElement, at: number, dawn: boolean, holding = false, shift = 0): void {
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio);
  canvas.width = w * dpr; canvas.height = h * dpr;
  const c = canvas.getContext("2d")!; const k = inksFor(land); const rng = createRng(5); c.scale(dpr, dpr);
  c.fillStyle = dawn ? DAWN.burst : k.sky; c.fillRect(0, 0, w, h);
  const fill = (color: string, draw: (p: Path2D) => void) => { const p = new Path2D(); draw(p); c.fillStyle = color; c.fill(p); };
  if (dawn) fill(DAWN.ray, (p) => { for (let i = 0; i < 12; i++) { const a = -1.5 + i * 0.27; gouge(p, 0, h * 0.7, Math.cos(a) * w * 1.6, h * 0.7 + Math.sin(a) * w * 1.6, 60); } });
  else fill(k.skyCut, (p) => { for (let i = 0; i < 26; i++) { const x = rng.range(0, w), y = rng.range(0, h * 0.5); gouge(p, x, y, x + rng.range(20, 60), y + 3, 2.4); } });
  const r = Math.min(w, h) * 0.09;
  fill(k.paper, (p) => cutDisc(p, w * 0.8, h * 0.2, r, 1, rng));
  const hill = (color: string, y: number, amp: number, len: number, phase: number) => fill(color, (p) => {
    p.moveTo(0, h); for (let x = 0; x <= w; x += 8) p.lineTo(x, h * y + Math.sin(x / len + phase + shift) * amp); p.lineTo(w, h); p.closePath();
  });
  const len = Math.max(110, w / 9);
  hill(k.far, 0.55, h * 0.05, len * 1.4, 1); hill(k.near, 0.64, h * 0.05, len * 1.1, 3); hill(k.hill, 0.72, h * 0.08, len, 0.4);
  const px = w * at, py = h * 0.72 + Math.sin(px / len + 0.4 + shift) * h * 0.08 - 17;
  for (const [size, color] of [[25, k.key], [22, k.paper], [18, PELTS[0]!.scale]] as const) fill(color, (p) => cutDisc(p, px, py - (holding ? 0 : 10), size, 0.6, rng));
}

/** A stand-in for the cast slice's swatch: a ball that opens into a longer body. */
function pelt(canvas: HTMLCanvasElement, id: PeltId, curl: number): void {
  const w = canvas.clientWidth || 96, h = canvas.clientHeight || 96, dpr = Math.min(2, devicePixelRatio);
  canvas.width = w * dpr; canvas.height = h * dpr; const c = canvas.getContext("2d")!; c.scale(dpr, dpr);
  const p = PELTS.find((x) => x.id === id)!; const r = h * 0.36, long = (1 - curl) * w * 0.2;
  for (const [grow, color] of [[5, p.key], [2.5, p.belly], [0, p.scale]] as const) { c.fillStyle = color; c.beginPath(); c.ellipse(w / 2, h / 2, r + long + grow, r - long * 0.4 + grow, 0, 0, 7); c.fill(); }
  c.fillStyle = p.scaleCut; const cuts = new Path2D(); for (let i = -2; i < 3; i++) gouge(cuts, w / 2 + i * 9 - 4, h / 2 - 8, w / 2 + i * 9, h / 2 + 8, 3, 4); c.fill(cuts);
}

let progress: Progress = rules.fresh();
if (!states.has("fresh")) {
  progress = { ...progress, done: [...PAGES[0]!.goals, PAGES[1]!.goals[0]!].map((g) => g.id), best: 12480, bestMetres: 3105, runs: 31, taught: true, totals: { metres: 21400, clouds: 1 }, tonight: { date: "2026-12-30", best: 4310, ghost: [] } };
} else progress.totals = { metres: 1840 };
const stats: RunStats = { metres: 2310.6, fireflies: 74, smooth: 18, bestStreak: 6, moonstruck: 2, clouds: 1, leaps: 3, splashes: 1, lands: 4, topSpeed: 900, longestAir: 2.4, dew: 5, thuds: 3, seconds: 118 };
const mode = states.has("stroll") ? "stroll" : states.has("tonight") ? "tonight" : "roll";
const times = states.has("fresh") || mode !== "roll" ? 1 : 2;
const pageDone = states.has("page") || states.has("unlock");
const summary: RunSummary = {
  mode, stats, multiplier: times, score: 4020 * times, best: states.has("best") ? 4020 * times : mode === "tonight" ? 4310 : 12480, isBest: states.has("best"), date: "2026-12-30",
  finished: pageDone ? [PAGES[1]!.goals[1]!, PAGES[1]!.goals[2]!] : states.has("best") ? [PAGES[1]!.goals[1]!] : [], pageFinished: pageDone, unlocked: states.has("unlock") ? "rainwater" : null,
};
if (pageDone) progress.done = [...PAGES[0]!.goals, ...PAGES[1]!.goals].map((g) => g.id);

let settings: Settings = { ...DEFAULT_SETTINGS, muted: states.has("muted"), motion: states.has("calm") ? ("less" as const) : ("auto" as const) };
const model = (): UiModel => ({
  settings, best: progress.best, bestMetres: progress.bestMetres, multiplier: rules.multiplier(progress),
  tonight: progress.tonight, moonPhaseName: "Waning gibbous", pages: rules.pages(progress),
  inks: PELTS.map((x) => ({ id: x.id, name: x.name, unlocked: rules.isUnlocked(progress, x.id), unlockPage: rules.unlockPage(x.id), selected: progress.pelt === x.id })),
  summary, ending: "Dawn caught you on the hills.", canHaptics: states.has("buzz"),
});
const log = (...what: unknown[]) => console.info("action", ...what);
const world = document.querySelector<HTMLCanvasElement>("#world")!;
const actions: UiActions = {
  start(m) { log("start", m); go("play"); }, pause() { log("pause"); go("paused"); }, resume() { log("resume"); go("play"); }, restart() { log("restart"); go("play"); }, quit() { log("quit"); go("title"); },
  changeSettings(patch) { log("settings", patch); settings = { ...settings, ...patch }; },
  choosePelt(id) { progress = { ...progress, pelt: id }; }, eraseProgress() { log("erase"); progress = rules.fresh(); },
  async copyResult() { return { ok: !states.has("refused"), text: "Tumblemoon: 8,040 points. Rolled 2,310 m through 4 lands before dawn, with 18 smooth landings." }; },
  sound() { /* silent here */ },
  drawPelt: pelt,
  demo(canvas, onHold) {
    let t = 0; const beat = () => { t++; paintStill(canvas, 0.36, false, t % 2 === 1, t * 0.8); onHold(t % 2 === 1); };
    beat(); const id = setInterval(beat, 1100); return () => clearInterval(id);
  },
};
const ui = createUi(document.querySelector("#ui")!, model, actions);
const back = () => paintStill(world, ui.screen === "title" && innerWidth > 800 ? 0.62 : 0.28, ui.screen === "over");
function go(next: ScreenName): void {
  ui.show(next); back();
  if (next !== "play") return;
  const struck = states.has("struck");
  ui.hud({ mode, score: states.has("long") ? 128640 : 12860, metres: states.has("long") ? 12400 : 1240, multiplier: states.has("long") ? 5 : times, streak: 2, moonstruck: struck, moon: 0.62, landName: "Aloe Valley", ghostLead: mode === "tonight" ? 42 : null });
  if (states.has("slips")) { ui.announce(inksFor(land).name, "land"); ui.announce("Make 3 smooth landings in one run", "goal"); }
}
if (query.has("focus")) go("title");
go(screen === "howto" || screen === "goals" || screen === "settings" ? "title" : screen);
if (screen !== ui.screen) ui.show(screen);
const press = (name: RegExp) => [...document.querySelectorAll("button")].find((b) => name.test(b.textContent ?? "") && !b.closest("[hidden]"))?.click();
if (states.has("refused")) setTimeout(() => press(/Copy result/), 700);
if (states.has("erase")) press(/Erase progress/);
addEventListener("resize", back);
Object.assign(window, { ui, go });
