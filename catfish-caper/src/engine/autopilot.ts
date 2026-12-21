/**
 * autopilot — the deterministic policy that plays the cat (SPEC §3.12), for
 * the title screen's attract mode and the winnability tests.
 *
 * It is a breadth-first search over cat water that steers around dangerous
 * sharks. It need not be good; it must be a pure function of the state, so a
 * seed replays an attract-mode run exactly.
 */
import { DIRS, distanceSq, tileOf } from "./grid";
import { isCatWater, neighbour, tileIndex } from "./maze";
import { RULES } from "./tuning";
import type { Dir, GameState, Maze, SharkState, Tile } from "./types";

/** Active, clear-headed and past its grace: the sharks that can catch the cat. */
function isDangerous(s: SharkState): boolean {
  return s.status === "active" && !s.dazed && s.grace === 0;
}

/** Breadth-first over cat water from `from`, never entering `blocked` tiles; distance and first step per tile. */
function search(maze: Maze, from: Tile, blocked: Uint8Array): { dist: Int32Array; first: (Dir | null)[] } {
  const size = maze.width * maze.height;
  const dist = new Int32Array(size).fill(-1);
  const first: (Dir | null)[] = new Array<Dir | null>(size).fill(null);
  const queue: Tile[] = [from];
  dist[tileIndex(maze, from)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const tile = queue[head] as Tile;
    const i = tileIndex(maze, tile);
    for (const d of DIRS) {
      const next = neighbour(maze, tile, d);
      if (next === null || !isCatWater(maze, next)) continue;
      const j = tileIndex(maze, next);
      if (dist[j] !== -1 || blocked[j] === 1) continue;
      dist[j] = (dist[i] as number) + 1;
      first[j] = head === 0 ? d : (first[i] as Dir);
      queue.push(next);
    }
  }
  return { dist, first };
}

/** Plain BFS distances over cat water from several sources at once. */
function multiSourceDistances(maze: Maze, sources: readonly Tile[]): Int32Array {
  const dist = new Int32Array(maze.width * maze.height).fill(-1);
  const queue: Tile[] = [];
  for (const s of sources) {
    const i = tileIndex(maze, s);
    if (dist[i] === -1) {
      dist[i] = 0;
      queue.push(s);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const tile = queue[head] as Tile;
    const d = dist[tileIndex(maze, tile)] as number;
    for (const dir of DIRS) {
      const next = neighbour(maze, tile, dir);
      if (next === null || !isCatWater(maze, next)) continue;
      const j = tileIndex(maze, next);
      if (dist[j] !== -1) continue;
      dist[j] = d + 1;
      queue.push(next);
    }
  }
  return dist;
}

export function autopilot(state: GameState, maze: Maze): Dir | null {
  if (state.phase !== "playing") return null;
  const cat = tileOf(state.cat.pos);
  const dangerous = state.sharks.filter(isDangerous);
  const dangerTiles = dangerous.map((s) => tileOf(s.pos));

  // Blocked: within BFS distance 2 of a dangerous shark, and the tile right ahead of one.
  const blocked = new Uint8Array(maze.width * maze.height);
  if (dangerTiles.length > 0) {
    const near = multiSourceDistances(maze, dangerTiles);
    for (let i = 0; i < near.length; i++) {
      const d = near[i] as number;
      if (d !== -1 && d <= RULES.autopilotDangerReach) blocked[i] = 1;
    }
    for (const s of dangerous) {
      const ahead = neighbour(maze, tileOf(s.pos), s.dir);
      if (ahead !== null && isCatWater(maze, ahead)) blocked[tileIndex(maze, ahead)] = 1;
    }
  }

  const { dist, first } = search(maze, cat, blocked);
  const nearest = (tiles: readonly Tile[], within = Infinity): Dir | null => {
    let best: Dir | null = null;
    let bestDistance = Infinity;
    for (const t of tiles) {
      const i = tileIndex(maze, t);
      const d = dist[i] as number;
      if (d <= 0 || d > within || d >= bestDistance) continue;
      best = first[i] as Dir;
      bestDistance = d;
    }
    return best;
  };

  // The goal groups, in order; the first with a reachable member wins.
  if (state.daze.ticksLeft >= RULES.autopilotDazedMinTicks) {
    const dazed = state.sharks.filter((s) => s.status === "active" && s.dazed).map((s) => tileOf(s.pos));
    const go = nearest(dazed, RULES.autopilotDazedChase);
    if (go !== null) return go;
  }
  if (state.bonus !== null) {
    const go = nearest([tileOf(state.bonus.pos)]);
    if (go !== null) return go;
  }
  const r = RULES.autopilotCatnipPanic;
  if (dangerTiles.some((t) => distanceSq(t, cat) <= r * r)) {
    const catnip = maze.catnipTiles.filter((i) => state.food[i] === 1).map((i) => ({ x: i % maze.width, y: Math.floor(i / maze.width) }));
    const go = nearest(catnip);
    if (go !== null) return go;
  }
  const food: Tile[] = [];
  for (let i = 0; i < state.food.length; i++) {
    if (state.food[i] === 1) food.push({ x: i % maze.width, y: Math.floor(i / maze.width) });
  }
  const go = nearest(food);
  if (go !== null) return go;
  if (food.length === 0 || dangerTiles.length === 0) return null;

  // No safe path: the open direction that puts the most water between the cat and the nearest danger.
  const fear = multiSourceDistances(maze, dangerTiles);
  let best: Dir | null = null;
  let bestDistance = -Infinity;
  for (const d of DIRS) {
    const next = neighbour(maze, cat, d);
    if (next === null || !isCatWater(maze, next)) continue;
    const raw = fear[tileIndex(maze, next)] as number;
    const distance = raw < 0 ? Infinity : raw;
    if (distance > bestDistance) {
      best = d;
      bestDistance = distance;
    }
  }
  return best;
}
