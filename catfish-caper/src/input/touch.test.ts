import { describe, expect, it } from "vitest";

import { SWIPE_THRESHOLD_PX, SwipeTracker, createTouch, dpadDirection } from "./touch";

describe("SPEC §9 touch: swipe classification", () => {
  it("uses a 10 px threshold", () => {
    expect(SWIPE_THRESHOLD_PX).toBe(10);
  });

  it("does not fire on a 9 px drag", () => {
    const swipe = new SwipeTracker();
    swipe.down(1, 100, 100);
    expect(swipe.move(1, 109, 100)).toBeNull();
    expect(swipe.held).toBeNull();
  });

  it("fires on a 10 px drag without waiting for the finger to lift", () => {
    const swipe = new SwipeTracker();
    swipe.down(1, 100, 100);
    expect(swipe.move(1, 110, 100)).toBe("right");
  });

  it("classifies by the dominant axis", () => {
    const swipe = new SwipeTracker();
    swipe.down(1, 0, 0);
    expect(swipe.move(1, 6, -12)).toBe("up");
    expect(swipe.move(1, -6, -13)).toBe("left");
    expect(swipe.move(1, -10, 0)).toBe("down");
  });

  it("re-anchors after firing so one drag can turn twice without lifting", () => {
    const swipe = new SwipeTracker();
    swipe.down(1, 0, 0);
    expect(swipe.move(1, 0, 12)).toBe("down");
    // 9 px further from the new anchor: not yet another fire.
    expect(swipe.move(1, 9, 12)).toBeNull();
    expect(swipe.move(1, 12, 12)).toBe("right");
  });

  it("holds the last fired direction while the finger stays down and clears it on lift", () => {
    const swipe = new SwipeTracker();
    swipe.down(1, 0, 0);
    swipe.move(1, -15, 0);
    swipe.move(1, -16, 1); // a tiny wobble does not change the held direction
    expect(swipe.held).toBe("left");
    expect(swipe.up(1)).toEqual({ fired: true, tracked: true });
    expect(swipe.held).toBeNull();
  });

  it("reports a gesture that never fired as a tap on lift", () => {
    const swipe = new SwipeTracker();
    swipe.down(1, 0, 0);
    swipe.move(1, 3, 3);
    expect(swipe.up(1)).toEqual({ fired: false, tracked: true });
  });

  it("ignores other pointer ids while one is tracked", () => {
    const swipe = new SwipeTracker();
    swipe.down(1, 0, 0);
    swipe.down(2, 50, 50);
    expect(swipe.move(2, 100, 50)).toBeNull();
    expect(swipe.up(2)).toEqual({ fired: false, tracked: false });
    expect(swipe.move(1, 0, -20)).toBe("up");
  });

  it("treats a cancel as a release that frees the tracker for the next finger", () => {
    const swipe = new SwipeTracker();
    swipe.down(1, 0, 0);
    swipe.move(1, 20, 0);
    swipe.cancel(1);
    expect(swipe.held).toBeNull();
    swipe.down(2, 0, 0);
    expect(swipe.move(2, 0, 20)).toBe("down");
  });
});

describe("SPEC §9 touch: dpadDirection", () => {
  it("returns null inside the dead radius", () => {
    expect(dpadDirection(3, -4, 6)).toBeNull();
  });

  it("returns the dominant axis outside the dead radius", () => {
    expect(dpadDirection(20, 5, 6)).toBe("right");
    expect(dpadDirection(-20, 5, 6)).toBe("left");
    expect(dpadDirection(5, -20, 6)).toBe("up");
    expect(dpadDirection(5, 20, 6)).toBe("down");
  });

  it("engages at exactly the dead radius", () => {
    expect(dpadDirection(0, 6, 6)).toBe("down");
  });
});

describe("SPEC §9 touch: the source", () => {
  it("latches a D-pad tap shorter than a tick so it is reported once", () => {
    const touch = createTouch();
    touch.setDpad("left");
    touch.setDpad(null);
    expect(touch.drain()).toMatchObject({ dir: "left", dirPressed: "left" });
    expect(touch.drain()).toMatchObject({ dir: null, dirPressed: null });
  });

  it("reports a held D-pad direction every tick and a slide to another arm as a fresh press", () => {
    const touch = createTouch();
    touch.setDpad("up");
    touch.drain();
    touch.setDpad("up"); // the same arm again is not a new press
    expect(touch.drain()).toMatchObject({ dir: "up", dirPressed: null });
    touch.setDpad("right");
    expect(touch.drain()).toMatchObject({ dir: "right", dirPressed: "right" });
  });

  it("reports a swipe fire as a press and holds it until the finger lifts", () => {
    const touch = createTouch();
    touch.swipeDown(7, 0, 0);
    touch.swipeMove(7, 0, -11);
    expect(touch.drain()).toMatchObject({ dir: "up", dirPressed: "up" });
    expect(touch.drain()).toMatchObject({ dir: "up", dirPressed: null });
    expect(touch.swipeUp(7)).toEqual({ fired: true, tracked: true });
    expect(touch.drain().dir).toBeNull();
  });

  it("latches deck button presses as edges", () => {
    const touch = createTouch();
    touch.press("start");
    expect(touch.drain().pressed.start).toBe(true);
    expect(touch.drain().pressed.start).toBe(false);
  });

  it("forgets the D-pad, the swipe and pending edges on reset", () => {
    const touch = createTouch();
    touch.setDpad("down");
    touch.swipeDown(1, 0, 0);
    touch.swipeMove(1, 30, 0);
    touch.press("a");
    touch.reset();
    expect(touch.drain()).toMatchObject({ dir: null, dirPressed: null, pressed: { a: false } });
    touch.swipeMove(1, 60, 0);
    expect(touch.drain().dir).toBeNull();
  });
});
