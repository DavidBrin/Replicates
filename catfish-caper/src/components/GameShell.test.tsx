/**
 * The React shell (SPEC §8.1, §9): integer scaling, the touch deck wiring and
 * the DOM it promises the e2e suite and assistive tech. The game itself is
 * replaced by a stub runner — this is about the shell, not the rules.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_SETTINGS } from "@/ports/settings";
import { installMemoryStorage } from "@/test-support/memoryStorage";

import { fitScreen, toLogical } from "./screenFit";

const runner = {
  playing: false,
  tap: vi.fn(),
  setContext: vi.fn(),
};
const dispose = vi.fn();
const bootGame = vi.fn<(options: unknown) => { runner: typeof runner; dispose: typeof dispose }>(() => ({
  runner,
  dispose,
}));

vi.mock("@/game/boot", () => ({ bootGame: (options: unknown) => bootGame(options) }));

describe("integer device-pixel scaling (SPEC §8.1)", () => {
  it("picks the largest whole scale that fits, in device pixels", () => {
    expect(fitScreen(1280, 800, 1)).toEqual({ scale: 2, backingW: 432, backingH: 544, cssW: 432, cssH: 544 });
    expect(fitScreen(412, 600, 2.625)).toMatchObject({ scale: 5, backingW: 1080, backingH: 1360 });
    expect(fitScreen(412, 600, 2.625).cssW).toBeCloseTo(1080 / 2.625);
    expect(fitScreen(390, 844, 3)).toMatchObject({ scale: 5 });
  });

  it("never goes below 1× and survives a bad DPR", () => {
    expect(fitScreen(10, 10, 1).scale).toBe(1);
    expect(fitScreen(500, 600, 0).scale).toBe(2);
    expect(fitScreen(500, 600, Number.NaN).scale).toBe(2);
  });

  it("maps a client point to a logical one", () => {
    expect(toLogical(100 + 216, 50 + 272, { left: 100, top: 50, width: 432, height: 544 })).toEqual({ x: 108, y: 136 });
  });
});

describe("GameShell", () => {
  beforeEach(() => {
    installMemoryStorage();
    bootGame.mockClear();
    dispose.mockClear();
    runner.tap.mockClear();
  });
  afterEach(() => vi.restoreAllMocks());

  async function mount() {
    const { default: GameShell } = await import("./GameShell");
    return render(<GameShell />);
  }

  it("boots the game once mounted and tears it down on unmount", async () => {
    const view = await mount();
    expect(bootGame).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("game-shell")).toHaveAttribute("data-ready", "true");
    view.unmount();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("renders the canvas, a polite live region and the deck", async () => {
    await mount();
    expect(screen.getByRole("img", { name: /Catfish Caper/ })).toBe(screen.getByTestId("screen"));
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByTestId("dpad")).toBeInTheDocument();
    for (const b of ["a", "b", "start"]) expect(screen.getByTestId(`btn-${b}`)).toBeInTheDocument();
  });

  it("hides the D-pad in SWIPE mode", async () => {
    window.localStorage.setItem("catfish-caper:settings:v1", JSON.stringify({ ...DEFAULT_SETTINGS, touch: "swipe" }));
    await mount();
    expect(screen.queryByTestId("dpad")).toBeNull();
    expect(screen.getByTestId("swipe-hint")).toBeInTheDocument();
  });

  it("turns a click on the canvas into a logical tap", async () => {
    await mount();
    const canvas = screen.getByTestId("screen");
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 432,
      height: 544,
      right: 432,
      bottom: 544,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 216, clientY: 272 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 216, clientY: 272 });
    expect(runner.tap).toHaveBeenCalledWith(108, 136);
  });

  it("taps only for a primary click released inside the canvas", async () => {
    await mount();
    const canvas = screen.getByTestId("screen");
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      left: 0, top: 0, width: 432, height: 544, right: 432, bottom: 544, x: 0, y: 0, toJSON: () => ({}),
    });
    runner.tap.mockClear();
    fireEvent.pointerUp(canvas, { pointerId: 1, pointerType: "mouse", button: 2, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 1, pointerType: "mouse", button: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 900, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 100, clientY: -5 });
    expect(runner.tap).not.toHaveBeenCalled();
    fireEvent.pointerUp(canvas, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 100, clientY: 100 });
    expect(runner.tap).toHaveBeenCalledTimes(1);
  });

  it("feeds the touch source from the D-pad and the buttons", async () => {
    await mount();
    const options = bootGame.mock.calls[0]?.[0] as { touch: { drain(): { dir: string | null; pressed: { a: boolean } } } };
    const pad = screen.getByTestId("dpad");
    vi.spyOn(pad, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 144,
      height: 144,
      right: 144,
      bottom: 144,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.pointerDown(pad, { pointerId: 2, clientX: 72, clientY: 10 });
    fireEvent.pointerDown(screen.getByTestId("btn-a"), { pointerId: 3 });
    const frame = options.touch.drain();
    expect(frame.dir).toBe("up");
    expect(frame.pressed.a).toBe(true);
    expect(pad).toHaveAttribute("data-dir", "up");
    fireEvent.pointerUp(pad, { pointerId: 2 });
    expect(options.touch.drain().dir).toBeNull();
  });
});
