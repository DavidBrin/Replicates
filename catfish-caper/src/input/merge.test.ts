import { describe, expect, it } from "vitest";

import type { Dir } from "@/engine";

import { createInputHub } from "./merge";
import { NO_BUTTONS, type Button, type InputSource, type SourceFrame } from "./types";

/**
 * A scripted source: `hold` sets its level, `tap` queues a fresh press for the
 * next drain, `press` queues a button edge. Mirrors the real sources' latching.
 */
function fake() {
  let held: Dir | null = null;
  let fresh: Dir | null = null;
  let buttons: Record<Button, boolean> = { ...NO_BUTTONS };
  let drains = 0;
  let resets = 0;
  const source: InputSource = {
    drain(): SourceFrame {
      drains += 1;
      const frame = { dir: fresh ?? held, dirPressed: fresh, pressed: buttons };
      fresh = null;
      buttons = { ...NO_BUTTONS };
      return frame;
    },
    reset() {
      resets += 1;
      held = null;
      fresh = null;
    },
  };
  return {
    source,
    hold(dir: Dir) {
      held = dir;
      fresh = dir;
    },
    release() {
      held = null;
    },
    /** Change the level without a fresh press (a held stack falling back). */
    level(dir: Dir | null) {
      held = dir;
    },
    press(button: Button) {
      buttons[button] = true;
    },
    get drains() {
      return drains;
    },
    get resets() {
      return resets;
    },
  };
}

describe("SPEC §9 input hub: most recent change wins", () => {
  it("drains every source exactly once per tick", () => {
    const [k, p] = [fake(), fake()];
    const hub = createInputHub([k.source, p.source]);
    hub.drain();
    hub.drain();
    expect([k.drains, p.drains]).toEqual([2, 2]);
  });

  it("follows whichever source pressed a direction most recently", () => {
    const [keys, pad] = [fake(), fake()];
    const hub = createInputHub([keys.source, pad.source]);
    keys.hold("left");
    expect(hub.drain().dir).toBe("left");
    pad.hold("up");
    expect(hub.drain().dir).toBe("up");
    keys.hold("right");
    expect(hub.drain().dir).toBe("right");
  });

  it("does not let a connected pad resting at neutral swallow the keyboard", () => {
    const [keys, pad] = [fake(), fake()];
    // The pad is later in the array and polls every tick, but reports null.
    const hub = createInputHub([keys.source, pad.source]);
    keys.hold("down");
    expect(hub.drain().dir).toBe("down");
    expect(hub.drain().dir).toBe("down");
  });

  it("falls back to another source still holding a direction when the active one lets go", () => {
    const [keys, pad] = [fake(), fake()];
    const hub = createInputHub([keys.source, pad.source]);
    keys.hold("left");
    hub.drain();
    pad.hold("up");
    hub.drain();
    pad.release();
    expect(hub.drain().dir).toBe("left");
  });

  it("lets the last source in the array win when two press in the same tick", () => {
    const [a, b] = [fake(), fake()];
    const hub = createInputHub([a.source, b.source]);
    a.hold("left");
    b.hold("right");
    expect(hub.drain().dir).toBe("right");
  });
});

describe("SPEC §9 input hub: buttons and any", () => {
  it("ORs button edges across sources", () => {
    const [a, b] = [fake(), fake()];
    const hub = createInputHub([a.source, b.source]);
    a.press("a");
    b.press("start");
    expect(hub.drain()).toMatchObject({ a: true, b: false, start: true, any: true });
    expect(hub.drain()).toMatchObject({ a: false, start: false, any: false });
  });

  it("counts a fresh direction press as any, but not a held direction", () => {
    const keys = fake();
    const hub = createInputHub([keys.source]);
    keys.hold("up");
    expect(hub.drain().any).toBe(true);
    expect(hub.drain().any).toBe(false);
  });
});

describe("SPEC §9 input hub: menu auto-repeat", () => {
  /** The tick indices (0 = the press) on which menuDir fired, over `ticks` drains. */
  function menuTicks(hub: ReturnType<typeof createInputHub>, ticks: number): number[] {
    const fired: number[] = [];
    for (let t = 0; t < ticks; t++) if (hub.drain().menuDir !== null) fired.push(t);
    return fired;
  }

  it("fires on the press, then after 18 ticks held, then every 6 ticks", () => {
    const keys = fake();
    const hub = createInputHub([keys.source]);
    keys.hold("down");
    expect(menuTicks(hub, 37)).toEqual([0, 18, 24, 30, 36]);
  });

  it("honours custom repeat timings", () => {
    const keys = fake();
    const hub = createInputHub([keys.source], { repeatDelay: 4, repeatEvery: 2 });
    keys.hold("left");
    expect(menuTicks(hub, 9)).toEqual([0, 4, 6, 8]);
  });

  it("resets the repeat timer when the direction changes without a fresh press", () => {
    const keys = fake();
    const hub = createInputHub([keys.source]);
    keys.hold("up");
    menuTicks(hub, 10);
    keys.level("left"); // e.g. the held stack fell back to an older key
    expect(menuTicks(hub, 19)).toEqual([18]);
  });

  it("resets the repeat timer when the direction is released", () => {
    const keys = fake();
    const hub = createInputHub([keys.source]);
    keys.hold("up");
    menuTicks(hub, 17);
    keys.release();
    expect(hub.drain().menuDir).toBeNull();
    keys.hold("up");
    expect(menuTicks(hub, 18)).toEqual([0]);
  });

  it("reports menuDir equal to the pressed direction on a fresh press", () => {
    const keys = fake();
    const hub = createInputHub([keys.source]);
    keys.hold("right");
    expect(hub.drain().menuDir).toBe("right");
  });
});

describe("SPEC §9 input hub: reset", () => {
  it("resets every source and the repeat state", () => {
    const [a, b] = [fake(), fake()];
    const hub = createInputHub([a.source, b.source]);
    a.hold("down");
    run(hub, 17);
    hub.reset();
    expect([a.resets, b.resets]).toEqual([1, 1]);
    // The source forgot its held key, so nothing repeats on the 18th tick.
    expect(hub.drain().menuDir).toBeNull();
  });

  function run(hub: ReturnType<typeof createInputHub>, ticks: number): void {
    for (let t = 0; t < ticks; t++) hub.drain();
  }
});
