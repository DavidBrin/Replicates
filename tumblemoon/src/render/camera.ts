import { TUNING } from "../engine/tuning.ts";
import type { RunState } from "../engine/types.ts";
import type { Camera } from "./types.ts";

export interface CameraRig {
  camera: Camera;
  /** `title` moves the pangolin out from behind the menu: right of it, or above it on a tall screen. */
  reset(run: RunState, width: number, height: number, title: boolean): void;
  /** `bodyX` and `bodyY` are interpolated, so the pangolin itself never judders. */
  update(run: RunState, bodyX: number, bodyY: number, width: number, height: number, dt: number, reduced: boolean, title: boolean): void;
}

/** Eases toward a target at a rate that does not depend on frame time. */
const ease = (from: number, to: number, rate: number, dt: number): number => to + (from - to) * Math.exp(-rate * dt);

export function createCameraRig(): CameraRig {
  const camera: Camera = { x: 0, y: 0, zoom: 1 };
  let lead = 0; let focusY = 0; let view = 700;

  const aim = (run: RunState, bodyX: number, bodyY: number, width: number, height: number, reduced: boolean, title: boolean) => {
    const speed = Math.min(1, Math.hypot(run.vx, run.vy) / TUNING.maxSpeed);
    const ground = run.terrain.height(bodyX + 120);
    const rise = Math.max(0, ground - bodyY);
    // Enough height for the pangolin and the ground under it, more when fast.
    const wanted = Math.max(600 + speed * (reduced ? 140 : 330), rise + 430);
    // Never narrower than what gives a fair look ahead.
    const viewHeight = Math.min(2300, Math.max(wanted, ((560 + speed * 430) * height) / width));
    // On tall screens the hills sit a little below the middle instead of at the bottom.
    const floor = ground + (title && height > width ? 0.42 : 0.27) * viewHeight;
    const y = Math.min(floor - viewHeight / 2, bodyY - 90 + viewHeight * 0.3);
    const viewWidth = (viewHeight * width) / height;
    return { viewHeight, y, lead: viewWidth * (title && width > 800 ? -0.12 : 0.17 + speed * 0.1) };
  };
  const place = (bodyX: number, height: number) => {
    camera.zoom = height / view; camera.x = bodyX + lead; camera.y = focusY;
  };
  return {
    camera,
    reset(run, width, height, title) {
      const t = aim(run, run.x, run.y, width, height, false, title);
      view = t.viewHeight; focusY = t.y; lead = t.lead; place(run.x, height);
    },
    update(run, bodyX, bodyY, width, height, dt, reduced, title) {
      const t = aim(run, bodyX, bodyY, width, height, reduced, title);
      view = ease(view, t.viewHeight, t.viewHeight > view ? 3.2 : 1.1, dt);
      focusY = ease(focusY, t.y, 4.2, dt);
      lead = ease(lead, t.lead, 1.6, dt);
      // Whatever the easing does, the pangolin stays on the screen.
      const half = view / 2;
      focusY = Math.min(focusY, bodyY + half - 90); focusY = Math.max(focusY, bodyY - half + 70);
      place(bodyX, height);
    },
  };
}
