/**
 * Den releases (SPEC §3.8): personal crumb counters, the global counter after
 * a death, the hold after a respawn, the idle timer, and revival of sharks
 * that came home after being eaten.
 */
import { SHARK_ORDER, type SharkKind } from "./types";
import { startLeaving } from "./sharks";
import { RULES } from "./tuning";
import type { Ctx, MutableShark, World } from "./world";

/** The next waiting shark: the first in `SHARK_ORDER` in the den that is not reviving. */
export function nextWaiting(world: World): MutableShark | undefined {
  return world.sharks.find((s) => s.status === "den" && s.revive === 0);
}

/** A shark's personal crumb limit this level; the Hunter (never normally waiting) goes at once. */
function personalLimit(ctx: Ctx, kind: SharkKind): number {
  const i = SHARK_ORDER.indexOf(kind) - 1;
  return i < 0 ? 0 : (ctx.tuning.releaseDots[i] ?? 0);
}

/** Step 3 of a playing tick (SPEC §3.3). Releases at most one waiting shark per tick. */
export function stepDen(world: World, ctx: Ctx): void {
  const release = world.release;

  // Sharks that came home leave again on their own, outside the counters.
  for (const shark of world.sharks) {
    if (shark.status !== "den" || shark.revive === 0) continue;
    shark.revive -= 1;
    if (shark.revive === 0) startLeaving(shark);
  }

  // Count this tick's crumb (or the lack of one).
  const waiting = nextWaiting(world);
  if (ctx.crumbEaten) {
    release.idleTicks = 0;
    if (release.useGlobal) release.globalCount += 1;
    else if (waiting !== undefined) waiting.dotCounter += 1;
  } else {
    release.idleTicks += 1;
  }

  if (release.holdTicks > 0) {
    release.holdTicks -= 1;
    return;
  }

  if (waiting !== undefined) {
    const due = release.useGlobal
      ? release.globalCount >= RULES.globalRelease[waiting.kind]
      : waiting.dotCounter >= personalLimit(ctx, waiting.kind);
    if (due) {
      startLeaving(waiting);
    } else if (release.idleTicks >= ctx.tuning.idleReleaseTicks) {
      startLeaving(waiting);
      release.idleTicks = 0;
    }
  } else if (release.idleTicks >= ctx.tuning.idleReleaseTicks) {
    release.idleTicks = 0;
  }

  if (release.useGlobal && nextWaiting(world) === undefined) release.useGlobal = false;
}
