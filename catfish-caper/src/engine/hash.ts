/**
 * hashState — 32-bit FNV-1a over every field, in a fixed order (SPEC §4.2).
 *
 * Three rules, as in super-smash: it is total (every field that can differ
 * between two states is mixed in), order-stable (fields are visited in the
 * order written below, never by iterating object keys), and cheap. Integers
 * are mixed byte by byte with `Math.imul`: a plain `*` produces a double and
 * silently loses the low bits.
 */
import type { ActorMotion, GameState, Tile } from "./types";

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

class Hasher {
  h = FNV_OFFSET;

  byte(b: number): void {
    this.h = Math.imul(this.h ^ (b & 0xff), FNV_PRIME) >>> 0;
  }

  int(n: number): void {
    // Every engine number is an integer; anything else is a bug the hash should not hide.
    const v = Number.isInteger(n) ? n | 0 : 0x7fc00000;
    this.byte(v);
    this.byte(v >>> 8);
    this.byte(v >>> 16);
    this.byte(v >>> 24);
  }

  bool(b: boolean): void {
    this.byte(b ? 1 : 0);
  }

  str(s: string | null): void {
    if (s === null) {
      this.int(-1);
      return;
    }
    this.int(s.length);
    for (let i = 0; i < s.length; i++) this.int(s.charCodeAt(i));
  }

  tile(t: Tile): void {
    this.int(t.x);
    this.int(t.y);
  }

  motion(m: ActorMotion): void {
    this.int(m.pos.x);
    this.int(m.pos.y);
    this.str(m.dir);
    this.int(m.carry);
  }
}

export function hashState(state: GameState): number {
  const h = new Hasher();
  h.int(state.version);
  h.int(state.seed);
  h.int(state.rng);
  h.int(state.level);
  h.str(state.mazeId);
  h.str(state.phase);
  h.int(state.phaseTicks);
  h.int(state.levelTicks);
  h.int(state.score);
  h.int(state.lives);
  h.int(state.extraLivesAwarded);
  h.int(state.food.length);
  for (const f of state.food) h.int(f);
  h.int(state.crumbsLeft);
  h.int(state.catnipLeft);
  h.int(state.crumbsTotal);

  const cat = state.cat;
  h.motion(cat);
  h.bool(cat.moving);
  h.str(cat.wantDir);
  h.int(cat.wantTicks);
  h.int(cat.eatPause);
  h.int(cat.ink);

  h.int(state.sharks.length);
  for (const s of state.sharks) {
    h.str(s.kind);
    h.str(s.status);
    h.motion(s);
    h.bool(s.dazed);
    h.str(s.planned);
    h.bool(s.reverse);
    h.int(s.flick);
    h.int(s.grace);
    h.int(s.dotCounter);
    h.int(s.revive);
    h.bool(s.blind);
  }

  h.str(state.wave.mode);
  h.int(state.wave.index);
  h.int(state.wave.ticksLeft);
  h.int(state.daze.ticksLeft);
  h.int(state.daze.chain);
  h.int(state.frenzy);
  h.bool(state.release.useGlobal);
  h.int(state.release.globalCount);
  h.int(state.release.idleTicks);
  h.int(state.release.holdTicks);

  h.bool(state.ink !== null);
  if (state.ink !== null) {
    h.tile(state.ink.tile);
    h.int(state.ink.ticksLeft);
  }
  h.bool(state.bonus !== null);
  if (state.bonus !== null) {
    h.motion(state.bonus);
    h.str(state.bonus.kind);
    h.int(state.bonus.points);
    h.int(state.bonus.ticksLeft);
  }
  h.int(state.bonusesSpawned);
  h.str(state.caughtBy);
  return h.h;
}
