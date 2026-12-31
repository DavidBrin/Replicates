import { TUNING } from "../../engine/tuning.ts";
import { rngAt } from "../carve.ts";
import { LENS, lerp, ribbon, type Point, type Profile } from "./knife.ts";

export const CLOUD_SLOT = 640;
export interface Cloud { body: Path2D; cuts: Path2D }

const ROUND: Profile = (t) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.45);

/** One bank of the cloud line: long bars laid over each other, each with its light cut along the top. */
export function bakeCloud(slot: number): Cloud {
  const rng = rngAt(slot, 140); const body = new Path2D(), cuts = new Path2D();
  const w = rng.range(280, 450), x = slot * CLOUD_SLOT + rng.range(0, CLOUD_SLOT - w), y = TUNING.cloudLine + rng.range(-14, 14);
  const bar = (from: number, to: number, dy: number, thick: number, light: boolean) => {
    const a = x + w * from, b = x + w * to; const line = (lift: number, inset: number): Point[] => {
      const pts: Point[] = []; for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push([lerp(a + inset * 1.6, b - inset, u), y + dy + lift + Math.sin(u * 5 + slot) * 1.4]); } return pts;
    };
    ribbon(body, line(0, 0), thick, ROUND, rng, 0.08);
    if (light) ribbon(cuts, line(-thick * 0.2, thick * 0.8), thick * 0.3, LENS, rng);
  };
  const flip = rng.chance(0.5); const at = (a: number, b: number): [number, number] => (flip ? [1 - b, 1 - a] : [a, b]);
  bar(...at(0.3, 0.72), -23, 21, true); bar(...at(0.1, 0.9), -5, 26, true); bar(...at(0, 0.56), 15, 15, false); bar(...at(0.66, 1), 19, 9, false);
  return { body, cuts };
}
