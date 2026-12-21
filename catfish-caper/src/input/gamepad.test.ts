import { afterEach, describe, expect, it, vi } from "vitest";

import { createGamepad, stickDir } from "./gamepad";

interface FakePadInit {
  readonly index?: number;
  readonly mapping?: GamepadMappingType;
  readonly connected?: boolean;
  readonly axes?: readonly number[];
  readonly buttons?: readonly number[];
}

/** A minimal `Gamepad` with the listed button indices pressed. */
function pad({ index = 0, mapping = "standard", connected = true, axes = [0, 0], buttons = [] }: FakePadInit): Gamepad {
  const list = Array.from({ length: 17 }, (_, i) => {
    const down = buttons.includes(i);
    return { pressed: down, touched: down, value: down ? 1 : 0 };
  });
  return { index, mapping, connected, axes, buttons: list, id: "fake", timestamp: 0 } as unknown as Gamepad;
}

/** A gamepad source fed from a mutable list of pads. */
function rig(initial: Gamepad[] = []) {
  let pads: (Gamepad | null)[] = initial;
  const source = createGamepad(() => pads);
  source.drain(); // prime: nothing held at start
  return {
    source,
    set(next: (Gamepad | null)[]) {
      pads = next;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SPEC §9 gamepad: stickDir deadzone", () => {
  it("reports nothing just inside the 0.5 deadzone", () => {
    expect(stickDir(0.49, 0, null)).toBeNull();
  });

  it("engages at exactly 0.5", () => {
    expect(stickDir(0.5, 0, null)).toBe("right");
    expect(stickDir(0, -0.5, null)).toBe("up");
  });

  it("measures the deadzone radially so a diagonal push engages at the same distance", () => {
    expect(stickDir(0.36, 0.36, null)).not.toBeNull(); // length ≈ 0.509
    expect(stickDir(0.34, 0.34, null)).toBeNull(); // length ≈ 0.481
  });

  it("treats positive y as down", () => {
    expect(stickDir(0, 0.9, null)).toBe("down");
  });
});

describe("SPEC §9 gamepad: stickDir hysteresis", () => {
  it("stays engaged down to 0.4 once engaged", () => {
    expect(stickDir(0.45, 0, "right")).toBe("right");
    expect(stickDir(0.4, 0, "right")).toBe("right");
    expect(stickDir(0.39, 0, "right")).toBeNull();
  });

  it("does not engage at 0.45 from neutral", () => {
    expect(stickDir(0.45, 0, null)).toBeNull();
  });

  it("keeps a horizontal direction on a diagonal until the vertical axis is 1.25 times larger", () => {
    expect(stickDir(0.6, 0.7, "right")).toBe("right");
    expect(stickDir(0.6, 0.74, "right")).toBe("right");
    expect(stickDir(0.6, 0.76, "right")).toBe("down");
  });

  it("keeps a vertical direction on a diagonal until the horizontal axis is 1.25 times larger", () => {
    expect(stickDir(-0.7, -0.6, "up")).toBe("up");
    expect(stickDir(-0.76, -0.6, "up")).toBe("left");
  });

  it("picks the larger axis from neutral", () => {
    expect(stickDir(0.6, 0.7, null)).toBe("down");
    expect(stickDir(-0.7, 0.6, null)).toBe("left");
  });
});

describe("SPEC §9 gamepad: the source", () => {
  it("reads the left stick as a direction and reports the change once as dirPressed", () => {
    const { source, set } = rig([pad({})]);
    set([pad({ axes: [-1, 0] })]);
    expect(source.drain()).toMatchObject({ dir: "left", dirPressed: "left" });
    expect(source.drain()).toMatchObject({ dir: "left", dirPressed: null });
  });

  it("applies the stick's hysteresis across polls", () => {
    const { source, set } = rig([pad({})]);
    set([pad({ axes: [0.6, 0] })]);
    source.drain();
    set([pad({ axes: [0.42, 0] })]);
    expect(source.drain().dir).toBe("right");
  });

  it("lets the D-pad override the stick", () => {
    const { source, set } = rig([pad({})]);
    set([pad({ axes: [1, 0], buttons: [12] })]);
    expect(source.drain().dir).toBe("up");
  });

  it("maps D-pad buttons 12 to 15 to up, down, left and right", () => {
    const { source, set } = rig([pad({})]);
    const seen = [12, 13, 14, 15].map((b) => {
      set([pad({ buttons: [b] })]);
      const dir = source.drain().dir;
      set([pad({})]);
      source.drain();
      return dir;
    });
    expect(seen).toEqual(["up", "down", "left", "right"]);
  });

  it("lets the newest D-pad direction win when two are held", () => {
    const { source, set } = rig([pad({})]);
    set([pad({ buttons: [14] })]);
    expect(source.drain().dir).toBe("left");
    set([pad({ buttons: [14, 12] })]);
    expect(source.drain()).toMatchObject({ dir: "up", dirPressed: "up" });
    expect(source.drain().dir).toBe("up");
  });

  it("reports each button press as one edge", () => {
    const { source, set } = rig([pad({})]);
    set([pad({ buttons: [0, 9] })]);
    expect(source.drain().pressed).toEqual({ a: true, b: false, start: true });
    expect(source.drain().pressed).toEqual({ a: false, b: false, start: false });
    set([pad({})]);
    source.drain();
    set([pad({ buttons: [1] })]);
    expect(source.drain().pressed.b).toBe(true);
  });

  it("merges several pads so a press on any of them counts", () => {
    const { source, set } = rig([pad({ index: 0 }), pad({ index: 1 })]);
    set([pad({ index: 0 }), pad({ index: 1, buttons: [0], axes: [0, 1] })]);
    expect(source.drain()).toMatchObject({ dir: "down", pressed: { a: true } });
  });

  it("prefers a standard-mapped pad's direction when two pads disagree", () => {
    const { source, set } = rig();
    set([pad({ index: 0, mapping: "", axes: [-1, 0] }), pad({ index: 1, axes: [1, 0] })]);
    expect(source.drain().dir).toBe("right");
  });

  it("skips null slots and disconnected pads", () => {
    const { source, set } = rig();
    set([null, pad({ connected: false, buttons: [0] })]);
    expect(source.drain()).toMatchObject({ dir: null, pressed: { a: false } });
  });

  it("does not fire a fresh edge for a button still held after reset", () => {
    const { source, set } = rig([pad({})]);
    set([pad({ buttons: [9], axes: [1, 0] })]);
    expect(source.drain().pressed.start).toBe(true);
    source.reset();
    const after = source.drain();
    expect(after.pressed.start).toBe(false);
    expect(after).toMatchObject({ dir: "right", dirPressed: null });
    set([pad({})]);
    source.drain();
    set([pad({ buttons: [9] })]);
    expect(source.drain().pressed.start).toBe(true);
  });

  it("is safe when navigator.getGamepads is absent", () => {
    vi.stubGlobal("navigator", {});
    const source = createGamepad();
    expect(source.drain()).toMatchObject({ dir: null, dirPressed: null });
  });

  it("is safe when navigator.getGamepads throws", () => {
    vi.stubGlobal("navigator", {
      getGamepads: () => {
        throw new Error("blocked by permissions policy");
      },
    });
    expect(createGamepad().drain().dir).toBeNull();
  });
});
