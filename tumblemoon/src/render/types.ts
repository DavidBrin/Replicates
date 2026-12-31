import type { GameEvent, RunState } from "../engine/types.ts";
import type { Inks, Pelt, PeltId } from "./inks.ts";
import type { Box } from "./keepout.ts";

/** World to screen: screen = (world - camera) * zoom + (width / 2, height / 2), in CSS pixels. */
export interface Camera { x: number; y: number; zoom: number }

/** `demo` is the window on the How to play page: a title with no menu beside it. */
export type SceneKind = "title" | "play" | "over" | "demo";

/** What the session hands the renderer each frame. */
export interface FrameView {
  run: RunState;
  ghost: RunState | null;
  /** 0 to 1 between the last tick and the next. */
  alpha: number;
  /** Presentation seconds, monotonic; stops while paused. */
  time: number;
  dt: number;
  scene: SceneKind;
  pelt: PeltId;
  /** 0 new, 0.5 full, 1 new again. */
  moonPhase: number;
  reducedMotion: boolean;
  /** The coach's word, or null when it is not teaching. While set, slopes to hold on are marked. */
  hint: "hold" | "release" | null;
}

/** What every painter gets. The context is already scaled to CSS pixels. */
export interface Painting {
  ctx: CanvasRenderingContext2D;
  width: number; height: number; dpr: number;
  camera: Camera;
  /** Applies / undoes the world transform. */
  toWorld(): void;
  toScreen(): void;
  view: FrameView;
  /** Interpolated body position (contact point on the ground, y down). */
  bodyX: number; bodyY: number;
  /** Visible world rectangle. */
  left: number; right: number; top: number; bottom: number;
}

/**
 * Rules for both painters: `createWorld()` and `createCast()` make independent instances (the
 * How to play demo runs a second renderer), so no mutable module state. Draw methods may run
 * twice in one frame, so they never advance anything; only `update` does. Baked art is keyed
 * by the ink set it was baked with, never by land index. `ctx.globalAlpha` may arrive below 1 (a
 * cross-fade): multiply it, never assign it, and put it back.
 */

/**
 * The world slice: `world/index.ts` exports `createWorld(): WorldPainter`. Painters draw in the inks they are given, so the
 * compositor can draw the same world twice (positive and negative) through a clip.
 */
export interface WorldPainter {
  resize(width: number, height: number, dpr: number): void;
  /**
   * Screen space: sky, stars, moon, dawn, distant hills. `dawn` is dawnCloseness. During a leap
   * this is called once per visible land, each through a clip, so the moon, dawn and hill shapes
   * must sit in the same place whatever the inks.
   */
  drawBackdrop(p: Painting, inks: Inks, dawn: number): void;
  /**
   * World space: ground, water, plants, and a broken line of clouds at `TUNING.cloudLine` in
   * `skyCut` and `paper`. Sample `terrain.height`; do not assume segments cover the view. Uses each land's own inks, passed through `override` if given.
   */
  drawGround(p: Painting, override: ((inks: Inks) => Inks) | null): void;
  /** Screen space, last: paper grain and ink salt over everything. */
  drawGrain(p: Painting): void;
}

/**
 * The cast slice: everything that moves in front of the ground, in world space.
 * `cast/index.ts` exports `createCast(): CastPainter` and
 * `drawPeltSwatch(ctx, width, height, pelt, curl): void`.
 * Asleep with `run.inWater` needs a floating pose. No point lettering when `run.mode === "stroll"`.
 */
export interface CastPainter {
  /** How far the pangolin's pose stretches from where it meets the ground, in world units before `sizeFor`. */
  readonly reach: Box;
  reset(): void;
  notify(events: readonly GameEvent[], run: RunState): void;
  /** Advances the animals by view.dt. Called once per frame, before the camera, which makes room for the pose. */
  pose(view: FrameView, bodyX: number, ghostX: number): void;
  /** Advances particles and words by view.dt. Called once per frame, before any drawing. */
  update(p: Painting): void;
  /** Fireflies and dew. */
  drawPickups(p: Painting, inks: Inks): void;
  drawGhost(p: Painting, ghost: RunState, inks: Inks): void;
  drawPangolin(p: Painting, inks: Inks, pelt: Pelt): void;
  /** Lino shavings, splashes, score lettering, coach words. */
  drawEffects(p: Painting, inks: Inks): void;
}

export interface Renderer {
  /** Where the pangolin was last drawn, in CSS pixels of the canvas. */
  readonly body: Box;
  resize(cssWidth: number, cssHeight: number, dpr: number): void;
  reset(run: RunState): void;
  notify(events: readonly GameEvent[], run: RunState): void;
  draw(view: FrameView): void;
}
