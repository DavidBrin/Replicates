import { TUNING } from "../engine/tuning.ts";
import type { RunState } from "../engine/types.ts";
import { bedside, ceiling, sizeFor } from "./keepout.ts";
import type { Camera, SceneKind } from "./types.ts";

export interface CameraRig {
  camera: Camera;
  /** On the title the pangolin stands clear of the menu: right of it, or above it on a tall screen. */
  reset(run: RunState, width: number, height: number, scene: SceneKind): void;
  /** `bodyX` and `bodyY` are interpolated, so the pangolin itself never judders. `up` is how tall its pose stands. */
  update(run: RunState, bodyX: number, bodyY: number, width: number, height: number, dt: number, reduced: boolean, scene: SceneKind, up: number): void;
}

/** The pangolin's height on the screen when the view is wide. */
const FIGURE_PX = 48;
/** How far across the title the pangolin stands, clear of a menu that is about 400 pixels wide on a small screen. */
const titlePlace = (width: number): number => Math.min(0.86, Math.max(0.62, 480 / width));

/** Eases toward a target at a rate that does not depend on frame time. */
const ease = (from: number, to: number, rate: number, dt: number): number => to + (from - to) * Math.exp(-rate * dt);

export function createCameraRig(): CameraRig {
  const camera: Camera = { x: 0, y: 0, zoom: 1 };
  let lead = 0; let focusY = 0; let view = 700;

  const aim = (run: RunState, bodyX: number, bodyY: number, width: number, height: number, reduced: boolean, scene: SceneKind) => {
    const title = scene === "title", playing = scene === "play";
    const speed = Math.min(1, Math.hypot(run.vx, run.vy) / TUNING.maxSpeed);
    const ground = run.terrain.height(bodyX + 120);
    const rise = Math.max(0, ground - bodyY);
    // Enough height for the pangolin and the ground under it, more when fast.
    let wanted = Math.max(600 + speed * (reduced ? 140 : 330), rise + 430);
    // In play the top of the screen belongs to the words, so a high flight needs the room below them.
    if (playing) wanted = Math.max(wanted, (rise + 110) / (1 - Math.min(0.6, (ceiling(width, height) + FIGURE_PX) / height)));
    // Never narrower than what gives a fair look ahead.
    const viewHeight = Math.min(2300, Math.max(wanted, ((560 + speed * 430) * height) / width));
    // On tall screens the hills sit a little below the middle instead of at the bottom.
    const floor = ground + (title && height > width ? 0.42 : 0.27) * viewHeight;
    const y = Math.min(floor - viewHeight / 2, bodyY - 90 + viewHeight * 0.3);
    const viewWidth = (viewHeight * width) / height;
    const wide = width > height;
    // Asleep, it moves over before the result comes, so the panel never opens on top of it.
    const place = wide && title ? titlePlace(width) : wide && run.phase === "asleep" ? bedside(width, height) / width : 0.33 - speed * 0.1;
    return { viewHeight, y, lead: viewWidth * (0.5 - place) };
  };
  const place = (bodyX: number, height: number) => {
    camera.zoom = height / view; camera.x = bodyX + lead; camera.y = focusY;
  };
  return {
    camera,
    reset(run, width, height, scene) {
      const t = aim(run, run.x, run.y, width, height, false, scene);
      view = t.viewHeight; focusY = t.y; lead = t.lead; place(run.x, height);
    },
    update(run, bodyX, bodyY, width, height, dt, reduced, scene, up) {
      const t = aim(run, bodyX, bodyY, width, height, reduced, scene);
      view = ease(view, t.viewHeight, t.viewHeight > view ? 3.2 : 1.1, dt);
      focusY = ease(focusY, t.y, 4.2, dt);
      lead = ease(lead, t.lead, 1.6, dt);
      // Whatever the easing does, the pangolin stays on the screen.
      const half = view / 2;
      focusY = Math.min(focusY, bodyY + half - 90); focusY = Math.max(focusY, bodyY - half + 70);
      // In play it also stays below the words, however fast it climbs.
      if (scene === "play") focusY = Math.min(focusY, bodyY + half - Math.min(view * 0.7, (ceiling(width, height) * view) / height + up * sizeFor(height / view)));
      place(bodyX, height);
    },
  };
}
