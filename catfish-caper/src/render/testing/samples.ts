/**
 * Hand-built frames for the render tests and the dev gallery. They do not
 * use `createGame` or `step` — the renderer is tested against the published
 * types alone, on the engine's shared fixture maze.
 */
import {
  HALF_TILE,
  SHARK_ORDER,
  UNITS_PER_TILE,
  parseMaze,
  type GameState,
  type Maze,
  type SharkKind,
  type SharkState,
  type Tile,
  type ZoneId,
} from "@/engine";
import { FIXTURE_MAZE } from "@/engine/testing/fixtures";

import type { Effect, FrameView, MenuView, PlayView, Scene } from "../scene";

export function sampleMaze(zone: ZoneId = "shallows"): Maze {
  return parseMaze({ ...FIXTURE_MAZE, id: `sample-${zone}`, zone, name: "SAMPLE REEF" });
}

const centre = (t: Tile) => ({ x: t.x * UNITS_PER_TILE + HALF_TILE, y: t.y * UNITS_PER_TILE + HALF_TILE });

function shark(kind: SharkKind, at: Tile, extra: Partial<SharkState> = {}): SharkState {
  return {
    kind,
    pos: centre(at),
    dir: "left",
    carry: 0,
    status: "active",
    dazed: false,
    planned: "left",
    reverse: false,
    flick: 0,
    grace: 0,
    dotCounter: 0,
    revive: 0,
    blind: false,
    ...extra,
  };
}

/** A state at the start of a level, with optional overrides. */
export function sampleState(maze: Maze, overrides: Partial<GameState> = {}): GameState {
  const food = new Array<number>(maze.width * maze.height).fill(0);
  for (const i of maze.crumbTiles) food[i] = 1;
  for (const i of maze.catnipTiles) food[i] = 1;
  const slots = maze.denSlots;
  const sharks: SharkState[] = SHARK_ORDER.map((kind, i) =>
    i === 0
      ? shark(kind, maze.hunterStart)
      : shark(kind, slots[i - 1] as Tile, { status: "den", dir: i % 2 ? "up" : "down", planned: null }),
  );
  return {
    version: 1,
    seed: 1,
    rng: 1,
    level: 1,
    mazeId: maze.id,
    phase: "ready",
    phaseTicks: 0,
    levelTicks: 0,
    score: 0,
    lives: 3,
    extraLivesAwarded: 0,
    food,
    crumbsLeft: maze.crumbTiles.length,
    catnipLeft: maze.catnipTiles.length,
    crumbsTotal: maze.crumbTiles.length,
    cat: { pos: centre(maze.catStart), dir: "left", carry: 0, moving: true, wantDir: null, wantTicks: 0, eatPause: 0, ink: 1 },
    sharks,
    wave: { mode: "patrol", index: 0, ticksLeft: 360 },
    daze: { ticksLeft: 0, chain: 0 },
    frenzy: 0,
    release: { useGlobal: false, globalCount: 0, idleTicks: 0, holdTicks: 0 },
    ink: null,
    bonus: null,
    bonusesSpawned: 0,
    caughtBy: null,
    ...overrides,
  };
}

/** A busy mid-level moment: a daze running, one shark going home, ink, a treasure. */
export function busyState(maze: Maze): GameState {
  const base = sampleState(maze);
  const food = base.food.map((f, i) => (i % 3 === 0 || i < 80 ? 0 : f));
  return {
    ...base,
    phase: "playing",
    level: 7,
    score: 18450,
    lives: 2,
    food,
    crumbsLeft: food.filter(Boolean).length,
    cat: { ...base.cat, pos: centre({ x: 6, y: 17 }), dir: "right", ink: 0 },
    sharks: [
      shark("hunter", { x: 9, y: 20 }, { dazed: true, dir: "down" }),
      shark("ambusher", { x: 3, y: 23 }, { dazed: true, dir: "right" }),
      shark("pincer", { x: 16, y: 5 }, { status: "returning", dir: "left" }),
      shark("shy", { x: 22, y: 8 }, { blind: true, dir: "up" }),
    ],
    daze: { ticksLeft: 50, chain: 1 },
    ink: { tile: { x: 21, y: 8 }, ticksLeft: 120 },
    bonus: { pos: centre({ x: 13, y: 15 }), dir: "left", carry: 0, kind: "seahorse", points: 1600, ticksLeft: 400 },
  };
}

export function samplePlayView(maze: Maze, state: GameState, frame = 40, effects: readonly Effect[] = []): PlayView {
  return { state, prev: state, alpha: 0.5, maze, hiScore: 24300, frame, effects, reduceEffects: false };
}

export const SAMPLE_EFFECTS: readonly Effect[] = [
  { kind: "points", at: { x: 5, y: 20 }, points: 400, age: 6 },
  { kind: "bubbles", at: centre({ x: 16, y: 5 }), age: 10, seed: 7 },
  { kind: "splash", at: centre({ x: 1, y: 19 }), age: 6 },
  { kind: "inkPuff", at: { x: 21, y: 8 }, age: 8 },
  { kind: "emote", actor: "shy", glyph: "!", age: 4 },
  { kind: "emote", actor: "cat", glyph: "♥", age: 4 },
];

export const MAIN_MENU: MenuView = {
  items: [
    { id: "new", label: "NEW GAME" },
    { id: "guide", label: "FIELD GUIDE" },
    { id: "scores", label: "HIGH SCORES" },
    { id: "options", label: "OPTIONS" },
  ],
  index: 0,
};

export const PAUSE_MENU_VIEW: MenuView = {
  title: "PAUSED",
  items: [
    { id: "resume", label: "RESUME" },
    { id: "options", label: "OPTIONS" },
    { id: "quit", label: "QUIT" },
  ],
  index: 1,
};

export const OPTIONS_MENU_VIEW: MenuView = {
  items: [
    { id: "sfx", label: "SFX", value: "7", adjustable: true },
    { id: "music", label: "MUSIC", value: "5", adjustable: true },
    { id: "touch", label: "TOUCH", value: "DPAD", adjustable: true },
    { id: "effects", label: "EFFECTS", value: "AUTO", adjustable: true },
    { id: "speed", label: "SPEED", value: "100%", adjustable: true },
    { id: "vibrate", label: "VIBRATE", value: "ON", adjustable: true },
    { id: "reset", label: "RESET SCORES" },
    { id: "back", label: "BACK" },
  ],
  index: 3,
};

const HIGH_SCORES = [
  { name: "TIDBIT", score: 42150, level: 9 },
  { name: "MARLO", score: 30200, level: 7 },
  { name: "PEARL", score: 21880, level: 5 },
  { name: "KIPPER", score: 15000, level: 4 },
  { name: "SKIP", score: 9800, level: 3 },
  { name: "NORI", score: 6400, level: 2 },
  { name: "BUBS", score: 3000, level: 2 },
];

/** One sample frame per scene kind, plus the play variants worth looking at. */
export function sampleScenes(): { name: string; frame: FrameView }[] {
  const maze = sampleMaze("shallows");
  const ready = sampleState(maze);
  const busy = busyState(maze);
  const scenes: { name: string; scene: Scene }[] = [
    { name: "title", scene: { kind: "title", frame: 50, menu: null, attract: null } },
    { name: "title-menu", scene: { kind: "title", frame: 70, menu: MAIN_MENU, attract: null } },
    {
      name: "title-attract",
      scene: { kind: "title", frame: 20, menu: null, attract: samplePlayView(maze, { ...busy, daze: { ticksLeft: 0, chain: 0 }, sharks: ready.sharks }) },
    },
    {
      name: "story",
      scene: {
        kind: "story",
        frame: 30,
        page: 2,
        dialog: { lines: ["FOUR SHARKS PATROL THE", "REEF. THEY LOVE A SNACK."], shown: 40, more: true },
      },
    },
    { name: "zoneCard", scene: { kind: "zoneCard", frame: 40, zone: "kelp", mazeName: "SWAYING HALLS", level: 3 } },
    { name: "play-ready", scene: { kind: "play", view: samplePlayView(maze, ready), overlay: null } },
    { name: "play-busy", scene: { kind: "play", view: samplePlayView(maze, busy, 47, SAMPLE_EFFECTS), overlay: null } },
    { name: "play-pause", scene: { kind: "play", view: samplePlayView(maze, busy), overlay: { kind: "pause", menu: PAUSE_MENU_VIEW } } },
    {
      name: "play-cleared",
      scene: {
        kind: "play",
        view: samplePlayView(maze, { ...ready, phase: "cleared", phaseTicks: 130, food: ready.food.map(() => 0) }),
        overlay: { kind: "dialog", dialog: { lines: ["SPOTLESS! THE KRILL ARE", "ALL GONE."], shown: 99, more: true, portrait: "cat" } },
      },
    },
    {
      name: "play-over",
      scene: {
        kind: "play",
        view: samplePlayView(maze, { ...busy, phase: "over", lives: 0 }),
        overlay: { kind: "dialog", dialog: { lines: ["GAME OVER"], shown: 9, more: false } },
      },
    },
    {
      name: "guide",
      scene: {
        kind: "guide",
        frame: 12,
        page: 6,
        pages: 10,
        subject: "ambusher",
        dialog: { lines: ["MALLET CUTS YOU OFF. HE", "AIMS AHEAD OF YOUR NOSE."], shown: 99, more: false },
      },
    },
    { name: "options", scene: { kind: "options", frame: 10, menu: OPTIONS_MENU_VIEW } },
    { name: "nameEntry", scene: { kind: "nameEntry", frame: 10, score: 31250, name: "MOCH", cursor: { col: 4, row: 1 } } },
    { name: "highScores", scene: { kind: "highScores", frame: 10, rows: HIGH_SCORES, highlight: 1 } },
  ];
  for (const zone of ["kelp", "wreck", "trench"] as const) {
    const m = sampleMaze(zone);
    scenes.push({ name: `play-${zone}`, scene: { kind: "play", view: samplePlayView(m, busyState(m), 47), overlay: null } });
  }
  return scenes.map(({ name, scene }) => ({ name, frame: { scene, transition: null } }));
}

/** The same frame `tick` ticks later: every animation clock advanced (the gallery animates with it). */
export function withTick(frame: FrameView, tick: number): FrameView {
  const scene = frame.scene;
  const view = (v: PlayView): PlayView => ({ ...v, frame: v.frame + tick });
  switch (scene.kind) {
    case "play":
      return { ...frame, scene: { ...scene, view: view(scene.view) } };
    case "title":
      return { ...frame, scene: { ...scene, frame: scene.frame + tick, attract: scene.attract ? view(scene.attract) : null } };
    default:
      return { ...frame, scene: { ...scene, frame: scene.frame + tick } };
  }
}
