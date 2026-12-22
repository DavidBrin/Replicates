"use client";

/**
 * The React shell (SPEC §4, §5, §8.1, §9): a canvas, a touch deck, and a
 * hidden `aria-live` region — and as little React as possible.
 *
 * Game state never enters React. This component creates the runner in an
 * effect (`bootGame`), sizes the canvas to an integer device-pixel scale,
 * forwards canvas pointers as taps and swipes, and tears everything down in
 * the cleanup. The only React state is the touch scheme, read from the
 * settings port, because it decides whether the D-pad exists at all.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { createLocalSettings } from "@/adapters/localStorage/settings";
import { bootGame } from "@/game/boot";
import type { Runner } from "@/game/runner";
import { createTouch } from "@/input";
import type { TouchScheme } from "@/ports/settings";

import { fitScreen, toLogical } from "./screenFit";
import { DeckButtons, DeckPad, DeckStart } from "./TouchDeck";

export default function GameShell() {
  const shellRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLDivElement>(null);
  const runnerRef = useRef<Runner | null>(null);
  const [touch] = useState(createTouch);
  const [settings] = useState(createLocalSettings);

  const scheme = useSyncExternalStore<TouchScheme>(
    settings.subscribe,
    () => settings.read().touch,
    () => "dpad",
  );

  useEffect(() => {
    const shell = shellRef.current;
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!shell || !box || !canvas) return;

    const game = bootGame({ window, touch, settings, liveRegion: () => liveRef.current });
    runnerRef.current = game.runner;

    // SPEC §8.1: the largest integer scale that fits, in device pixels.
    let dprQuery: MediaQueryList | null = null;
    const fit = () => {
      const rect = box.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      // The box's top padding (a small margin over the screen on a phone) is not room to scale into.
      const padTop = Number.parseFloat(window.getComputedStyle(box).paddingTop) || 0;
      const f = fitScreen(rect.width, rect.height - padTop, dpr);
      // The room left under the screen: the portrait deck centres itself in it (globals.css).
      shell.style.setProperty("--cc-spare", `${Math.max(0, Math.floor(rect.height - padTop - f.cssH))}px`);
      if (canvas.width !== f.backingW || canvas.height !== f.backingH) {
        canvas.width = f.backingW;
        canvas.height = f.backingH;
      }
      canvas.style.width = `${f.cssW}px`;
      canvas.style.height = `${f.cssH}px`;
      const ctx = canvas.getContext("2d", { alpha: false });
      if (ctx) {
        ctx.setTransform(f.scale, 0, 0, f.scale, 0, 0);
        ctx.imageSmoothingEnabled = false;
      }
      game.runner.setContext(ctx);
      // A DPR change (browser zoom, a window dragged to another screen) fires
      // no resize on the box, so listen for this exact DPR to stop matching.
      dprQuery?.removeEventListener("change", fit);
      dprQuery = window.matchMedia?.(`(resolution: ${dpr}dppx)`) ?? null;
      dprQuery?.addEventListener?.("change", fit);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    fit();

    // SPEC §9 browser hygiene: a non-passive touchmove guard on the game
    // surface stops iOS rubber-banding and pull-to-refresh mid-swipe.
    const guard = (event: TouchEvent) => event.preventDefault();
    shell.addEventListener("touchmove", guard, { passive: false });

    shell.dataset.ready = "true";
    return () => {
      shell.dataset.ready = "false";
      shell.removeEventListener("touchmove", guard);
      observer.disconnect();
      dprQuery?.removeEventListener?.("change", fit);
      runnerRef.current = null;
      game.dispose();
    };
  }, [touch, settings]);

  const logical = (event: React.PointerEvent<HTMLCanvasElement>) =>
    toLogical(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());

  return (
    <main ref={shellRef} className="cc-shell" data-testid="game-shell" data-ready="false" data-touch={scheme}>
      <div ref={boxRef} className="cc-screen-box">
        <canvas
          ref={canvasRef}
          className="cc-screen"
          data-testid="screen"
          role="img"
          aria-label="Catfish Caper. Arrow keys or WASD swim; Space is ink; Enter pauses."
          width={216}
          height={272}
          onPointerDown={(event) => {
            const runner = runnerRef.current;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            // Swipes steer only in SWIPE mode, only with a finger, and only in play.
            if (runner?.playing && scheme === "swipe" && event.pointerType !== "mouse") {
              touch.swipeDown(event.pointerId, event.clientX, event.clientY);
            }
          }}
          onPointerMove={(event) => touch.swipeMove(event.pointerId, event.clientX, event.clientY)}
          onPointerUp={(event) => {
            const end = touch.swipeUp(event.pointerId);
            if (end.tracked && end.fired) return;
            // Only a primary click (or a touch/pen contact) is a tap.
            if (event.pointerType === "mouse" && event.button !== 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const inside =
              event.clientX >= rect.left && event.clientX <= rect.right &&
              event.clientY >= rect.top && event.clientY <= rect.bottom;
            if (!inside) return;
            const { x, y } = logical(event);
            runnerRef.current?.tap(x, y);
          }}
          onPointerCancel={(event) => touch.swipeCancel(event.pointerId)}
          onContextMenu={(event) => event.preventDefault()}
        />
      </div>
      <DeckPad touch={touch} scheme={scheme} />
      <DeckStart touch={touch} />
      <DeckButtons touch={touch} />
      <div ref={liveRef} className="cc-sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="announcer" />
    </main>
  );
}
