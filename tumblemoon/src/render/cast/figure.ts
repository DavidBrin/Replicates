import { TUNING } from "../../engine/tuning.ts";
import type { RunState } from "../../engine/types.ts";

export type Eye = "open" | "blink" | "happy" | "wince" | "asleep";

/** Everything the drawing needs to know about one animal at one instant. Plain numbers, so a pose can also be typed in by hand. */
export interface Figure {
  /** Lean of the ground (or of the flight) under it, radians. */
  tilt: number;
  /** Turn of the body relative to `tilt`: the roll of the ball, or pitch in the air. */
  turn: number;
  /** 0 stretched out, 1 a ball. */
  curl: number;
  /** Pose weights, 0 to 1. */
  air: number; swim: number; sleep: number; yawn: number;
  /** 1 upright, -1 on its back. */
  side: 1 | -1;
  step: number; stride: number;
  squash: number;
  /** Stretch along `heading` (relative to `tilt`). */
  stretch: number; heading: number;
  /** How far the ground curves up in front and behind, so a long animal lies along it. */
  bendFront: number; bendBack: number;
  /** Tail and paws trail behind turns. */
  wag: number;
  breath: number;
  /** Depth in the water, units. */
  sink: number;
  eye: Eye;
  /** Rolling speed 0 to 1, for the cuts that smear round the ball. */
  whirl: number;
}

export const restingFigure = (): Figure => ({
  tilt: 0, turn: 0, curl: 0, air: 0, swim: 0, sleep: 0, yawn: 0, side: 1, step: 0.6, stride: 0, squash: 0, stretch: 0, heading: 0,
  bendFront: 0, bendBack: 0, wag: 0, breath: 0, sink: 0, eye: "open", whirl: 0,
});

export interface Rig {
  readonly figure: Figure;
  reset(): void;
  /** Knocks the squash spring: positive flattens, negative stretches. */
  kick(amount: number): void;
  face(eye: Eye, seconds: number): void;
  advance(run: RunState, x: number, dt: number, time: number): void;
}

const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (from: number, to: number, rate: number, dt: number): number => to + (from - to) * Math.exp(-rate * dt);

/** True rolling up to a point; past it the scales would strobe backwards at 60 frames a second. */
const spinOf = (speed: number): number => { const w = speed / TUNING.radius; return w < 18 ? w : 18 + 16 * (1 - Math.exp(-(w - 18) / 30)); };

/** Turns the run into motion: springs, gait, roll, blinks. One per animal. */
export function createRig(): Rig {
  const f = restingFigure();
  let roll = 0, spin = 0, settleTo: number | null = null;
  let pitch = 0, squashV = 0, wagV = 0, tuck = 0, asleepFor = 0, landedFor = 0;
  let grounded = true, first = true;
  let faceEye: Eye = "open", faceFor = 0, blinkIn = 2.2;

  return {
    figure: f,
    reset() {
      Object.assign(f, restingFigure());
      roll = spin = pitch = squashV = wagV = tuck = asleepFor = landedFor = 0; settleTo = null; grounded = true; first = true;
      faceEye = "open"; faceFor = 0; blinkIn = 2.2;
    },
    kick(amount) { squashV += amount; },
    face(eye, seconds) { faceEye = eye; faceFor = seconds; },
    advance(run, x, dt, time) {
      const speed = Math.hypot(run.vx, run.vy);
      const { terrain } = run;
      const slope = run.grounded && !run.inWater ? terrain.slope(x) : 0;
      const ground = Math.atan(slope);
      const flight = clamp(Math.atan2(run.vy, Math.max(60, run.vx)) * 0.85, -1.0, 1.05);
      if (first) { f.tilt = ground; pitch = run.grounded ? ground : flight; f.curl = run.curl; first = false; }

      if (run.grounded && !grounded && !run.inWater) squashV += 2.5;
      landedFor = run.grounded ? landedFor + dt : 0;
      grounded = run.grounded;

      f.tilt = ease(f.tilt, ground, run.grounded ? 30 : 7, dt);
      const before = pitch;
      pitch = ease(pitch, run.grounded ? ground : flight, run.grounded ? 24 : 11, dt);
      f.air = ease(f.air, run.grounded ? 0 : 1, run.grounded ? 16 : 9, dt);
      f.swim = ease(f.swim, run.inWater ? 1 : 0, 9, dt);

      const asleep = run.phase === "asleep";
      asleepFor = asleep && run.grounded ? asleepFor + dt : asleep ? asleepFor : 0;
      f.yawn = smooth(0.12, 0.4, asleepFor) * (1 - smooth(0.75, 1.05, asleepFor));
      f.sleep = run.inWater ? 0 : smooth(0.85, 1.6, asleepFor);
      f.breath = asleepFor > 0 ? Math.sin((asleepFor - 0.8) * 2.1) * smooth(0.8, 1.6, asleepFor) : 0;

      // Turning onto its back (and off it) happens inside the ball, where nobody can see the seam.
      const wantedSide = run.inWater ? -1 : 1;
      if (f.side !== wantedSide) { tuck = ease(tuck, 1.08, 24, dt); if (Math.max(tuck, run.curl) > 0.95) f.side = wantedSide; }
      else tuck = ease(tuck, 0, 8, dt);
      f.curl = clamp(Math.max(run.curl, tuck), 0, 1);

      // Rolling follows distance on the ground, carries on in the air, and finishes its turn as the ball opens.
      const rolling = run.holding && !asleep;
      if (rolling) {
        settleTo = null;
        const wanted = run.inWater ? 2.4 : spinOf(speed);
        spin = run.grounded ? ease(spin, wanted, 22, dt) : ease(spin, Math.max(spin, wanted * 0.75), 6, dt);
        roll += spin * dt * smooth(0.15, 0.7, f.curl);
      } else {
        settleTo ??= Math.max(0, Math.round((roll + spin * 0.07) / TAU)) * TAU;
        roll = ease(roll, settleTo, 13, dt);
        spin = ease(spin, 0, 12, dt);
        if (Math.abs(roll - settleTo) < 0.002) { roll = 0; settleTo = 0; }
      }
      f.whirl = smooth(13, 27, spin) * smooth(0.8, 1, f.curl);
      // Asleep on a slope it lies half way back to level, as if it had dug itself in.
      f.turn = roll + (pitch - f.tilt - f.tilt * 0.55 * f.sleep) * (1 - f.curl);

      // Feet: quick little steps, never so quick that they strobe.
      const pace = run.inWater ? 7.5 : clamp(speed / 15, 0, 27);
      f.step = (f.step + pace * dt) % TAU;
      f.stride = run.inWater ? (asleep ? 0.15 : 1) : smooth(8, 140, speed) * (1 - f.sleep);

      squashV += (-820 * f.squash - 21 * squashV) * dt; f.squash = clamp(f.squash + squashV * dt, -0.24, 0.34);
      const rush = smooth(500, 1650, speed);
      f.stretch = ease(f.stretch, (run.grounded ? 0.05 : 0.15) * rush, 8, dt);
      f.heading = (run.grounded ? ground : Math.atan2(run.vy, run.vx)) - f.tilt;

      const swing = dt > 0 ? clamp((pitch - before) / dt, -6, 6) : 0;
      wagV += (-150 * (f.wag - swing * 0.1) - 13 * wagV) * dt; f.wag = clamp(f.wag + wagV * dt, -0.7, 0.7);

      // Height of the ground ahead and behind, against the line through the feet.
      if (run.grounded && !run.inWater) {
        const y0 = terrain.height(x), reach = 46, c = Math.cos(ground);
        const lift = (d: number) => (terrain.height(x + d * c) - y0 - slope * d * c) * c;
        f.bendFront = ease(f.bendFront, clamp(lift(reach) / (reach * reach), -0.006, 0.006), 25, dt);
        f.bendBack = ease(f.bendBack, clamp(lift(-reach) / (reach * reach), -0.006, 0.006), 25, dt);
      } else { f.bendFront = ease(f.bendFront, 0, 14, dt); f.bendBack = ease(f.bendBack, 0, 14, dt); }

      // Too slow for the water: right under first, then up again to float.
      const under = run.ending === "water" && asleepFor < 0.6 ? 74 : 0;
      f.sink = ease(f.sink, under > 0 ? under : run.inWater ? 21 - 8 * f.curl + Math.sin(time * 2.6) * 2 : 0, under > 0 ? 9 : run.ending === "water" ? 4 : run.inWater ? 12 : 20, dt);

      blinkIn -= dt; faceFor -= dt;
      if (blinkIn < -0.13) blinkIn = 1.6 + ((time * 7.31) % 1) * 2.8;
      f.eye = asleep && asleepFor > 0.5 ? "asleep" : faceFor > 0 ? faceEye : blinkIn < 0 ? "blink" : "open";
    },
  };
}
