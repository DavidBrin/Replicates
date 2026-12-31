import { createTerrain, WATER_Y } from "./terrain.ts";
import { TUNING as T } from "./tuning.ts";
import type { Ending, GameEvent, Mode, RunState } from "./types.ts";

export function createRun(options: { mode: Mode; seed: number; multiplier?: number }): RunState {
  const terrain = createTerrain(options.seed);
  const y = terrain.height(0);
  return {
    mode: options.mode, seed: options.seed, multiplier: options.multiplier ?? 1, terrain,
    tick: 0, phase: "rolling", phaseTicks: 0, ending: null,
    x: 0, y, prevX: 0, prevY: y, vx: 260, vy: 0,
    grounded: true, inWater: false, holding: false, curl: 0,
    airTime: 0, airTop: y, cloudTouched: false, leapFrom: -1, tempo: 1,
    streak: 0, moonstruck: 0, landIndex: 0, dawnX: -T.dawn.startLead, dawnClock: 0,
    taken: new Set(), chain: 0, chainTicks: 0, points: 0,
    stats: { metres: 0, fireflies: 0, smooth: 0, bestStreak: 0, moonstruck: 0, clouds: 0, leaps: 0, splashes: 0, lands: 1, topSpeed: 0, longestAir: 0, dew: 0, thuds: 0, seconds: 0 },
  };
}

/** Final score: metres and points together, times the multiplier earned from goals. */
export function scoreOf(s: RunState): number {
  return Math.round((s.stats.metres * T.score.perMetre + s.points) * s.multiplier);
}

export function dawnSpeed(clock: number): number {
  return T.dawn.baseSpeed + clock * T.dawn.perSecond;
}

/** A stroll never hurries. */
export function tempoAt(seconds: number, mode: Mode): number {
  return mode === "stroll" ? 1 : Math.min(T.tempo.most, 1 + Math.max(0, seconds - T.tempo.steadySeconds) * T.tempo.perSecond);
}

/** 0 when dawn is as far behind as it can be, 1 when it has arrived. */
export function dawnCloseness(s: RunState): number {
  if (s.mode === "stroll") return 0;
  if (s.ending === "dawn") return 1;
  return Math.min(1, Math.max(0, 1 - (s.x - s.dawnX) / T.dawn.maxLead));
}

export function step(s: RunState, hold: boolean, out: GameEvent[]): void {
  s.tick++; s.phaseTicks++;
  if (s.phase === "rolling") s.tempo = tempoAt(s.tick * T.dt, s.mode);
  // The world moves by `dt`; clocks a player reads, such as the moonstruck one, keep real time.
  const dt = T.dt * s.tempo;
  s.prevX = s.x; s.prevY = s.y;
  if (s.phase === "asleep") hold = false;
  if (hold !== s.holding) { s.holding = hold; out.push({ type: hold ? "curl" : "uncurl" }); }
  s.curl += ((hold ? 1 : 0) - s.curl) * (hold ? 0.16 : 0.09);

  const award = (n: number): number => {
    const p = n * (s.moonstruck > 0 ? 2 : 1);
    if (s.phase === "rolling") s.points += p;
    return p;
  };

  if (s.grounded) roll(s, hold, dt, out); else fly(s, hold, dt, out, award);

  if (s.phase === "asleep") {
    const drag = Math.exp(-1.6 * dt);
    s.vx *= drag; if (s.grounded) s.vy *= drag;
    return;
  }

  const speed = Math.hypot(s.vx, s.vy);
  s.stats.topSpeed = Math.max(s.stats.topSpeed, speed);
  s.stats.metres = Math.max(s.stats.metres, s.x / T.unitsPerMetre);
  s.stats.seconds = s.tick * T.dt;

  collect(s, out, award);

  if (s.moonstruck > 0) {
    s.moonstruck -= T.dt;
    if (s.moonstruck <= 0) { s.moonstruck = 0; s.streak = 0; out.push({ type: "moonstruck", on: false }); }
  }

  const land = s.terrain.landAt(s.x);
  if (land.index > s.landIndex) {
    s.landIndex = land.index; s.stats.lands = land.index + 1;
    out.push({ type: "newLand", index: land.index, points: award(T.score.land * land.index) });
  }

  if (s.mode !== "stroll") {
    s.dawnClock += T.dt;
    const { seconds } = s.stats; const high = !s.grounded && s.y < T.cloudLine;
    if (seconds > T.dawn.graceSeconds) s.dawnX += dawnSpeed(s.dawnClock) * dt * (high ? T.dawn.aboveClouds : 1);
    s.dawnX = Math.max(s.dawnX, s.x - T.dawn.maxLead);
    // Nobody falls asleep in the air: dawn waits underneath, and a landing faster than it still gets away.
    if (s.dawnX >= s.x) { if (s.grounded) fallAsleep(s, "dawn", out); else s.dawnX = s.x; }
  }
}

/**
 * Meeting the water. Speed carried off the ramp skips and is mostly lost; without it the pangolin
 * goes under. A stroll has no end, so there it only gets wet.
 */
function meetWater(s: RunState, carried: number, out: GameEvent[]): void {
  s.inWater = true; s.leapFrom = -1; s.airTime = 0;
  if (s.phase === "rolling") s.stats.splashes++;
  out.push({ type: "splash", speed: Math.hypot(s.vx, s.vy), x: s.x, y: WATER_Y });
  s.vx = carried * T.water.keeps; s.vy = 0;
  if (carried < T.water.skipSpeed && s.phase === "rolling" && s.mode !== "stroll") fallAsleep(s, "water", out);
}

function fallAsleep(s: RunState, by: Ending, out: GameEvent[]): void {
  s.phase = "asleep"; s.phaseTicks = 0; s.ending = by;
  if (s.moonstruck > 0) { s.moonstruck = 0; out.push({ type: "moonstruck", on: false }); }
  out.push({ type: "asleep", by });
}

function roll(s: RunState, hold: boolean, dt: number, out: GameEvent[]): void {
  const h = s.terrain;
  const slope = h.slope(s.x);
  const c = 1 / Math.sqrt(1 + slope * slope);
  const water = h.kindAt(s.x) === "water";
  let v = Math.hypot(s.vx, s.vy);
  const g = hold ? T.gravityCurl : T.gravityGround;
  s.inWater = water;
  if (water) {
    v += ((s.phase === "asleep" ? 0 : T.water.paddle) - v) * (1 - Math.exp(-T.water.drag * dt));
  } else {
    v += g * slope * c * dt;
    v -= T.dragRoll * v * v * dt;
    if (!hold) v -= T.scurry * dt;
    if (s.phase === "rolling" && v < T.minSpeed) v = Math.min(T.minSpeed, Math.max(v, 0) + T.minSpeedPull * dt);
    v = Math.max(s.phase === "rolling" ? T.crawlSpeed : 0, Math.min(T.maxSpeed, v));
  }
  const nx = s.x + v * c * dt;
  const ballisticY = s.y + v * slope * c * dt + 0.5 * g * dt * dt;
  const ground = h.height(nx);
  // Crossing the lip is always a take-off, even when the tick ends before the cliff has begun to fall.
  const { index, lipX } = h.landAt(s.x);
  const overLip = s.x < lipX && nx >= lipX;
  s.x = nx;
  if (!water && (overLip || ballisticY < ground - 0.001)) {
    s.grounded = false; s.inWater = false; s.airTime = 0; s.airTop = s.y; s.cloudTouched = false;
    s.vx = v * c; s.vy = v * slope * c + g * dt; s.y = Math.min(ballisticY, ground);
    s.leapFrom = overLip ? index : -1;
    if (v > 320) out.push({ type: "launch", speed: v });
    return;
  }
  // Rolled in off the edge: whatever speed the drop gave, none of it came from the ramp.
  if (!water && h.kindAt(nx) === "water") { s.y = ground; s.vx = v; s.vy = 0; meetWater(s, 0, out); return; }
  const ns = h.slope(nx);
  const nc = 1 / Math.sqrt(1 + ns * ns);
  s.y = ground; s.vx = v * nc; s.vy = v * ns * nc;
}

function fly(s: RunState, hold: boolean, dt: number, out: GameEvent[], award: (n: number) => number): void {
  const g = hold ? T.gravityCurl : T.gravityFloat;
  const v0 = Math.hypot(s.vx, s.vy);
  const drag = Math.exp(-T.dragAir * v0 * dt);
  s.vy = s.vy * drag + g * dt; s.vx *= drag;
  s.x += s.vx * dt; s.y += s.vy * dt;
  s.airTime += dt; s.airTop = Math.min(s.airTop, s.y);
  if (!s.cloudTouched && s.y < T.cloudLine && s.phase === "rolling") {
    s.cloudTouched = true; s.stats.clouds++;
    out.push({ type: "cloud", points: award(T.score.cloud) });
    s.dawnX -= T.dawn.cloudPush; s.dawnClock = Math.max(0, s.dawnClock - T.dawn.cloudSeconds);
  }
  // However it took off, a flight that passes the lip in the air is a leap in progress.
  const over = s.terrain.landAt(s.x);
  if (s.x >= over.lipX && s.prevX < over.lipX) s.leapFrom = over.index;
  const ground = s.terrain.height(s.x);
  if (s.y < ground) return;

  // Down.
  s.y = ground; s.grounded = true;
  s.stats.longestAir = Math.max(s.stats.longestAir, s.airTime);
  const speed = Math.hypot(s.vx, s.vy);
  if (s.terrain.kindAt(s.x) === "water") {
    meetWater(s, s.leapFrom >= 0 ? s.vx : 0, out);
    return;
  }
  const slope = s.terrain.slope(s.x);
  const c = 1 / Math.sqrt(1 + slope * slope);
  const along = (s.vx + s.vy * slope) * c;
  const impact = Math.abs(Math.atan2(s.vy, s.vx) - Math.atan(slope));
  let kept: number = along;
  if (s.leapFrom >= 0) {
    if (s.phase === "rolling" && s.terrain.landAt(s.x).index > s.leapFrom) { s.stats.leaps++; out.push({ type: "leap", points: award(T.score.leap) }); }
    s.leapFrom = -1;
  }
  if (s.airTime >= T.gradedAirTime && s.phase === "rolling") {
    let grade: "smooth" | "soft" | "thud" = "soft"; let points = 0;
    if (impact <= T.smoothAngle && slope >= T.smoothSlope) {
      grade = "smooth"; kept = speed + T.smoothBoost; s.streak++; s.stats.smooth++;
      s.stats.bestStreak = Math.max(s.stats.bestStreak, s.streak);
      points = award(T.score.smooth * Math.min(s.streak, 8));
      if (s.moonstruck > 0) s.moonstruck = T.moonstruckSeconds;
      else if (s.streak >= T.streakForMoonstruck) { s.moonstruck = T.moonstruckSeconds; s.stats.moonstruck++; out.push({ type: "moonstruck", on: true }); }
    } else if (impact > T.thudAngle) {
      grade = "thud"; s.stats.thuds++; s.streak = 0;
      if (s.moonstruck > 0) { s.moonstruck = 0; out.push({ type: "moonstruck", on: false }); }
    }
    out.push({ type: "land", grade, speed, impact, streak: s.streak, points, x: s.x, y: s.y });
  }
  const v = Math.max(kept, speed * T.thudKeeps, T.minSpeed);
  s.vx = v * c; s.vy = v * slope * c; s.airTime = 0;
}

function collect(s: RunState, out: GameEvent[], award: (n: number) => number): void {
  if (s.chainTicks > 0 && --s.chainTicks === 0) s.chain = 0;
  const here = s.terrain.landAt(s.x);
  const cy = s.y - T.radius;
  for (const f of here.fireflies) {
    if (f.x < s.x - 90) continue;
    if (Math.abs(f.x - s.x) > 90 || s.taken.has(f.id)) continue;
    const dx = f.x - s.x, dy = f.y - cy;
    if (dx * dx + dy * dy <= T.fireflyReach * T.fireflyReach) {
      s.taken.add(f.id); s.chain++; s.chainTicks = 120; s.stats.fireflies++;
      out.push({ type: "firefly", id: f.id, x: f.x, y: f.y, chain: s.chain, points: award(T.score.firefly) });
    }
  }
  if (!s.grounded) return;
  for (const d of here.dew) {
    if (Math.abs(d.x - s.x) > d.width / 2 || s.taken.has(d.id)) continue;
    s.taken.add(d.id); s.stats.dew++;
    const v = Math.hypot(s.vx, s.vy) || 1; const k = Math.min(T.maxSpeed, v + T.dewBoost) / v;
    s.vx *= k; s.vy *= k;
    out.push({ type: "dew", id: d.id, x: d.x, y: d.y });
  }
}
