import { TUNING as T } from "./tuning.ts";
import type { RunState } from "./types.ts";

interface Landing { x: number; impact: number; slope: number }
interface Flight { x: number; y: number; vx: number; vy: number }

/** Where and how a flight from `from` would come down if the button were held (or not) all the way. */
function forecast(s: RunState, from: Flight, hold: boolean): Landing {
  let { x, y, vx, vy } = from; const dt = 1 / 60; const g = hold ? T.gravityCurl : T.gravityFloat;
  for (let i = 0; i < 240; i++) {
    const drag = Math.exp(-T.dragAir * Math.hypot(vx, vy) * dt);
    vx *= drag; vy = vy * drag + g * dt; x += vx * dt; y += vy * dt;
    if (y >= s.terrain.height(x)) break;
  }
  // The cliff behind a ramp is steep and falls the right way, but nobody wants to land on it, or in the water.
  const kind = s.terrain.kindAt(x);
  if (kind === "cliff" || kind === "water") return { x, impact: Math.PI, slope: 0 };
  const slope = s.terrain.slope(x);
  return { x, impact: Math.abs(Math.atan2(vy, vx) - Math.atan(slope)), slope };
}

/** Floating on would end in the water, and diving now still reaches the slide with room to use the ramp. */
function mustDive(s: RunState, dive: Landing, float: Landing): boolean {
  const { slideX, lipX } = s.terrain.landAt(float.x);
  return float.x > lipX && dive.x > slideX - 300 && dive.x < lipX - ROOM_FOR_RAMP;
}
const ROOM_FOR_RAMP = 330;

/** Ground worth curling on. The cliff behind a ramp falls away too, but the ramp is where to let go. */
function downhill(s: RunState, x: number): boolean {
  const kind = s.terrain.kindAt(x);
  return kind !== "cliff" && kind !== "water" && s.terrain.slope(x) > 0.02;
}

/** The coach keeps to its last word at least this long. Seconds. */
const COACH_KEEPS = 0.25;
/** How far ahead of the moment a spoken word must come, for someone who then has to react to it. */
export const SPOKEN_LEAD = 0.1;

/** Where the body will be in `lead` seconds if the button stays as it is. */
function ahead(s: RunState, lead: number): Flight & { grounded: boolean } {
  let { x, y, vy, grounded } = s; const { vx } = s; const dt = s.tempo / 60; const g = s.holding ? T.gravityCurl : T.gravityFloat;
  for (let i = Math.round(lead * 60); i > 0; i--) {
    x += vx * dt;
    if (!grounded) { vy += g * dt; y += vy * dt; grounded = y >= s.terrain.height(x); }
  }
  return { x, y, vx, vy, grounded };
}

/**
 * What a person should do, as opposed to what a machine can: curl on ground that falls away,
 * dive only when that ends on a downslope, commit to a dive once begun, and never change
 * faster than someone can follow. With no lead it plays the demos; with `SPOKEN_LEAD` it
 * speaks the coach's words, early enough that a reader who takes a fifth of a second to
 * respond lands about seventeen smooth ones a minute.
 */
export function createCoach(lead = 0): (s: RunState) => boolean {
  const angle = lead > 0 ? 0.6 : 0.4;
  let hold = false; let changed = -Infinity;
  return (s) => {
    const p = ahead(s, lead); let next: boolean;
    if (p.grounded) next = downhill(s, p.x);
    else {
      const dive = forecast(s, p, true), float = forecast(s, p, false);
      next = mustDive(s, dive, float) || (hold && !s.grounded ? dive.slope > 0 || dive.impact < angle
        : dive.slope > 0.12 && dive.impact < angle && dive.impact < float.impact + 0.15);
    }
    if (next !== hold && (s.tick - changed) * T.dt >= COACH_KEEPS) { hold = next; changed = s.tick; }
    return hold;
  };
}

/** Plays the way a good player does: curl going down, let go going up, dive only onto a downslope. */
export function autopilot(s: RunState): boolean {
  if (s.grounded) return downhill(s, s.x + s.vx * 0.04 * s.tempo);
  const dive = forecast(s, s, true);
  const drift = forecast(s, s, false);
  if (mustDive(s, dive, drift)) return true;
  if (dive.slope <= 0.05) return false;
  return dive.impact < T.smoothAngle * 0.8 || (dive.impact <= drift.impact && dive.impact < T.thudAngle * 0.8);
}
