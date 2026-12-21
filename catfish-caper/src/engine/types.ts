/**
 * The engine's published types (SPEC §4.1). This file and `index.ts` are the
 * contracts every build slice compiles against; they were written at their
 * final shape before a single rule was implemented. Where SPEC prose and this
 * file disagree, this file wins and the SPEC is the one to fix.
 *
 * Everything here is plain, JSON-serialisable data: no classes, no Maps or
 * Sets, no functions. `GameState` is never mutated — `step` returns a new one.
 */

/* ------------------------------------------------------------- units --- */

/**
 * Positions are integers in sub-tile units. 480 divides by 2, 3, 4, 5, 6, 8,
 * 10, 12, 15 and 16, so every fraction of a tile the rules talk about is exact
 * and no float ever decides whether an actor has reached a tile centre.
 */
export const UNITS_PER_TILE = 480;
export const HALF_TILE = UNITS_PER_TILE / 2;

/** The simulation runs at a fixed 60 steps per second (SPEC §3.1). */
export const TICKS_PER_SECOND = 60;

export type Dir = "up" | "down" | "left" | "right";

/** A tile coordinate: column `x`, row `y`, both from 0 at the top-left. */
export interface Tile {
  readonly x: number;
  readonly y: number;
}

/** A point in units: the CENTRE of an actor. Tile centre = tile * 480 + 240. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/* -------------------------------------------------------------- maze --- */

/** The four reef zones; each has its own palette (SPEC §8) and maze. */
export type ZoneId = "shallows" | "kelp" | "wreck" | "trench";

/**
 * A maze as authored: ASCII rows (SPEC §3.9 has the legend). Content lives
 * in `src/content/mazes/`; the engine only ever sees it through `parseMaze`.
 */
export interface MazeDef {
  readonly id: string;
  /** Display name, upper case, at most 14 characters ("CORAL SHALLOWS"). */
  readonly name: string;
  readonly zone: ZoneId;
  readonly rows: readonly string[];
}

/**
 * What a tile IS. Crumbs, catnip and currents are separate layers on top of
 * `path` (see `Maze`), so a tile's kind never changes during play.
 */
export type CellKind =
  | "wall"
  /** Open water the cat and the sharks may swim. */
  | "path"
  /** The den's gate: sharks pass, the cat never does. */
  | "door"
  /** Inside the den: sharks only. */
  | "den";

/** A parsed, validated-shape maze. Index a tile as `y * width + x`. */
export interface Maze {
  readonly id: string;
  readonly name: string;
  readonly zone: ZoneId;
  readonly width: number;
  readonly height: number;
  readonly cells: readonly CellKind[];
  /** Tile indices that start the level holding a crumb. */
  readonly crumbTiles: readonly number[];
  /** Tile indices that start the level holding a catnip sprig, the power item (exactly 4). */
  readonly catnipTiles: readonly number[];
  /** Per tile: the current's direction, or null for still water. */
  readonly currents: readonly (Dir | null)[];
  /** Per tile: true where sharks swim slowly (tunnel mouths, `t` in ASCII). */
  readonly slowTiles: readonly boolean[];
  /** Rows whose outer edge tiles are open: actors wrap left <-> right there. */
  readonly tunnelRows: readonly number[];
  readonly catStart: Tile;
  /** The Hunter starts outside the den, on the tile just above (or below) the door. */
  readonly hunterStart: Tile;
  /** The door tile. Sharks leave the den through it. */
  readonly door: Tile;
  /** The tile outside the door that a leaving shark steps onto (== hunterStart). */
  readonly doorstep: Tile;
  /** Den interior start tiles for the Ambusher, the Pincer and the Shy, in that order. */
  readonly denSlots: readonly [Tile, Tile, Tile];
  /** Where the bubble treasure appears. */
  readonly bonusSpawn: Tile;
  /** Each shark's patrol corner (a target, may be outside the maze), by kind. */
  readonly patrolCorners: Readonly<Record<SharkKind, Tile>>;
  /**
   * Per tile: BFS distance in tiles to the doorstep over shark-passable tiles
   * (path, door, den; tunnels wrap), or -1 where unreachable. A returning
   * shark follows it downhill (SPEC §3.6), so it is computed once, at parse.
   */
  readonly doorDistance: readonly number[];
}

/** One maze-rule violation (SPEC §3.9). An empty list means the maze is valid. */
export interface MazeIssue {
  readonly rule: MazeRule;
  readonly message: string;
  readonly at?: Tile;
}

export type MazeRule =
  | "shape"
  | "legend"
  | "connected"
  | "deadEnd"
  | "wideOpen"
  | "symmetry"
  | "tunnel"
  | "den"
  | "start"
  | "catnip"
  | "crumbCount"
  | "currents"
  | "bridge";

/* ------------------------------------------------------------ actors --- */

export type SharkKind = "hunter" | "ambusher" | "pincer" | "shy";

/** Release order out of the den; also the order of `GameState.sharks`. */
export const SHARK_ORDER: readonly SharkKind[] = ["hunter", "ambusher", "pincer", "shy"];

/**
 * - `den`: waiting inside, bobbing; never dangerous.
 * - `leaving`: swimming from its slot through the door to the doorstep.
 * - `active`: in the maze, steering by the wave mode (patrol or hunt), or
 *   fleeing at random while `dazed`.
 * - `returning`: eaten; a ring of bubbles racing back to the den (SPEC §3.6).
 *
 * Being dazed is a separate flag (`SharkState.dazed`) because a shark can be
 * dazed in any status but `returning`: one waiting in the den when catnip is
 * eaten comes out dazed, one eaten and revived during the same daze does not.
 */
export type SharkStatus = "den" | "leaving" | "active" | "returning";

/** The global wave mode the active sharks follow (SPEC §3.5). */
export type WaveMode = "patrol" | "hunt";

export interface ActorMotion {
  /** Centre in units. */
  readonly pos: Point;
  /** Current heading. An actor that is stopped against a wall keeps its heading. */
  readonly dir: Dir;
  /**
   * Sub-unit speed carry, in hundredths of a unit: speeds are a percentage of
   * BASE and the remainder of each step's integer division lands here.
   */
  readonly carry: number;
}

export interface CatState extends ActorMotion {
  /** False while blocked by a wall (the cat stops; sharks never do). */
  readonly moving: boolean;
  /** The buffered turn the player asked for, or null (SPEC §3.2). */
  readonly wantDir: Dir | null;
  /** Ticks until `wantDir` expires. */
  readonly wantTicks: number;
  /** Ticks the cat is frozen in place after eating (the eat pause, SPEC §3.2). */
  readonly eatPause: number;
  /** Ink clouds available (0 or 1, refilled by catnip). */
  readonly ink: number;
}

export interface SharkState extends ActorMotion {
  readonly kind: SharkKind;
  readonly status: SharkStatus;
  /** Spooked by a cat on catnip: slow, random turns, eatable (SPEC §3.6). */
  readonly dazed: boolean;
  /**
   * The heading the shark will take when it reaches the next tile centre —
   * decided one tile ahead (SPEC §3.4). Null while in the den.
   */
  readonly planned: Dir | null;
  /** Set by a forced reversal; consumed (and the turn made) at the next tick. */
  readonly reverse: boolean;
  /** Ticks left of the 0.25 s fin-flick that telegraphs a reversal. */
  readonly flick: number;
  /** Ticks left of harmlessness after leaving the den (SPEC §3.10 rule 5). */
  readonly grace: number;
  /** Crumbs eaten this life while this shark waited; drives its release. */
  readonly dotCounter: number;
  /**
   * Ticks until a shark that came home after being eaten leaves the den again
   * on its own (SPEC §3.6). 0 for a shark waiting on the release counters.
   */
  readonly revive: number;
  /** True while this shark is inside an ink cloud (blind: random turns, slow). */
  readonly blind: boolean;
}

/** The moving bonus: a bubble with a treasure inside (SPEC §3.7). */
export interface BonusState extends ActorMotion {
  readonly kind: BonusKind;
  readonly points: number;
  readonly ticksLeft: number;
}

/** One per level, in this order; level 10 and later keep the trident (SPEC §3.7). */
export type BonusKind =
  | "shell"
  | "starfish"
  | "sandDollar"
  | "seahorse"
  | "crab"
  | "puffer"
  | "anchor"
  | "goldfish"
  | "crown"
  | "trident";

export interface InkCloud {
  readonly tile: Tile;
  readonly ticksLeft: number;
}

/* ------------------------------------------------------------- state --- */

/**
 * - `ready`: the "SWIM!" pause before play; nothing moves.
 * - `playing`: the simulation runs.
 * - `caught`: a shark got the cat; a short freeze before the faint animation.
 * - `fainting`: the death animation runs; then a new life or game over.
 * - `cleared`: every crumb and catnip eaten; the maze flashes. The runner then
 *   calls `advanceLevel` with the next maze.
 * - `over`: no lives left. Terminal.
 */
export type Phase = "ready" | "playing" | "caught" | "fainting" | "cleared" | "over";

export interface WaveState {
  readonly mode: WaveMode;
  /** Index into the level's wave schedule (SPEC §3.5). */
  readonly index: number;
  /** Ticks left in the current wave entry. Paused while any shark is dazed. */
  readonly ticksLeft: number;
}

export interface DazeState {
  /** Ticks of daze left; 0 when no catnip is active. */
  readonly ticksLeft: number;
  /** Sharks eaten during this daze (0..4) — the chain index. */
  readonly chain: number;
}

export interface ReleaseState {
  /** After a death the global counter replaces each shark's own (SPEC §3.8). */
  readonly useGlobal: boolean;
  readonly globalCount: number;
  /** Ticks since the cat last ate a crumb; forces a release when it runs long. */
  readonly idleTicks: number;
  /** Ticks every shark is held in the den after a respawn. */
  readonly holdTicks: number;
}

export interface GameState {
  /** Bump on any shape change; `deserialize` refuses other versions. */
  readonly version: 1;
  /** The seed the game was created with. */
  readonly seed: number;
  /** The PRNG's current word (mulberry32). Only the engine advances it. */
  readonly rng: number;
  /** 1-based. */
  readonly level: number;
  /** Which maze this level is on; `step` asserts it matches the maze passed in. */
  readonly mazeId: string;
  readonly phase: Phase;
  /** Ticks spent in the current phase. */
  readonly phaseTicks: number;
  /** Ticks of `playing` this level (the clock waves and bonuses run on). */
  readonly levelTicks: number;
  readonly score: number;
  readonly lives: number;
  /** How many extra-life thresholds have been paid out. */
  readonly extraLivesAwarded: number;
  /** Per tile: 1 while a crumb or catnip is still there, else 0. */
  readonly food: readonly number[];
  readonly crumbsLeft: number;
  readonly catnipLeft: number;
  /** Crumbs at level start (for frenzy and bonus thresholds). */
  readonly crumbsTotal: number;
  readonly cat: CatState;
  /** Always four, in `SHARK_ORDER`. */
  readonly sharks: readonly SharkState[];
  readonly wave: WaveState;
  readonly daze: DazeState;
  /** 0 = calm, 1 and 2 = the Hunter's two speed-up stages (SPEC §3.5). */
  readonly frenzy: 0 | 1 | 2;
  readonly release: ReleaseState;
  readonly ink: InkCloud | null;
  readonly bonus: BonusState | null;
  /** How many bubble treasures have appeared this level (0..2). */
  readonly bonusesSpawned: number;
  /** Which shark caught the cat, while `caught`/`fainting`. */
  readonly caughtBy: SharkKind | null;
}

/* ------------------------------------------------------------- input --- */

/**
 * One tick's worth of player intent, already merged from keyboard, gamepad and
 * touch by the runner (SPEC §9).
 */
export interface StepInput {
  /**
   * The direction the player is asking for this tick: a held key, a stick past
   * its threshold, or a swipe/D-pad press. Null asks for nothing — the cat
   * keeps swimming and any buffered turn keeps counting down.
   */
  readonly dir: Dir | null;
  /** True on the tick the ink button went down (an edge, not a level). */
  readonly ink: boolean;
}

export const NO_INPUT: StepInput = { dir: null, ink: false };

/* ------------------------------------------------------------ events --- */

/**
 * What happened during a step. Audio, effects, haptics and the aria-live
 * announcer react to events — never by diffing state (SPEC §4.2).
 */
export type GameEvent =
  | { readonly type: "levelStarted"; readonly level: number }
  | { readonly type: "play" }
  | { readonly type: "crumbEaten"; readonly tile: Tile; readonly eatenThisLevel: number }
  | { readonly type: "catnipEaten"; readonly tile: Tile }
  | { readonly type: "dazeWarning" }
  | { readonly type: "dazeEnded" }
  | {
      readonly type: "sharkEaten";
      readonly kind: SharkKind;
      readonly chain: number;
      readonly points: number;
      readonly at: Tile;
    }
  | { readonly type: "sweep"; readonly points: number }
  | { readonly type: "sharkReleased"; readonly kind: SharkKind }
  | { readonly type: "sharkHome"; readonly kind: SharkKind }
  | { readonly type: "waveChanged"; readonly mode: WaveMode }
  | { readonly type: "frenzy"; readonly stage: 1 | 2 }
  | { readonly type: "bonusAppeared"; readonly kind: BonusKind }
  | { readonly type: "bonusEaten"; readonly kind: BonusKind; readonly points: number; readonly at: Tile }
  | { readonly type: "bonusPopped" }
  | { readonly type: "inkReleased"; readonly tile: Tile }
  | { readonly type: "inkFaded" }
  | { readonly type: "catCaught"; readonly by: SharkKind }
  | { readonly type: "faint" }
  | { readonly type: "lifeLost"; readonly livesLeft: number }
  | { readonly type: "extraLife"; readonly lives: number }
  | { readonly type: "levelCleared"; readonly level: number; readonly bonus: number }
  | { readonly type: "gameOver"; readonly score: number };

export type GameEventType = GameEvent["type"];

export interface StepResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

/* ------------------------------------------------------------ tuning --- */

/** Every number a level's difficulty depends on (SPEC §3.11). */
export interface LevelTuning {
  readonly level: number;
  /** Percent of BASE (8 tiles/s). */
  readonly catSpeed: number;
  readonly catDazeSpeed: number;
  readonly sharkSpeed: number;
  readonly sharkDazedSpeed: number;
  readonly sharkSlowSpeed: number;
  readonly sharkReturnSpeed: number;
  readonly frenzy1Speed: number;
  readonly frenzy2Speed: number;
  /** Frenzy stage 1 triggers when crumbs left <= ceil(total * this). */
  readonly frenzyFraction: number;
  readonly dazeTicks: number;
  readonly dazeWarnTicks: number;
  /** Alternating patrol/hunt entries in ticks; the last two loop forever. */
  readonly waves: readonly number[];
  /** Personal dot limits for ambusher, pincer, shy. */
  readonly releaseDots: readonly [number, number, number];
  readonly idleReleaseTicks: number;
  readonly bonusKind: BonusKind;
  readonly bonusPoints: number;
}

/* ------------------------------------------------------------- views --- */

/** A read-only summary the HUD and the announcer use (SPEC §7). */
export interface Hud {
  readonly score: number;
  readonly lives: number;
  readonly level: number;
  readonly ink: number;
  readonly crumbsLeft: number;
  readonly dazed: boolean;
  readonly dazeFlashing: boolean;
}
