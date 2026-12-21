"use client";

/**
 * The touch deck (SPEC §9, D12): the lower half of a retro handheld, in DOM.
 *
 * A chunky four-way D-pad a thumb can slide across, round A and B buttons and
 * a pill START. It shows only on coarse pointers (CSS, `globals.css`), below
 * the screen in portrait and beside it in landscape. In SWIPE mode the D-pad
 * goes and swipes on the screen take over.
 *
 * It holds no game state: every press goes straight into the touch input
 * source, which the runner drains once a tick. Pressed looks are set on the
 * element's `data-*` attributes directly, not through React state, so a held
 * thumb never re-renders anything.
 */
import type { PointerEvent as ReactPointerEvent } from "react";

import { dpadDirection, type Button, type TouchSource } from "@/input";
import type { TouchScheme } from "@/ports/settings";

/** The D-pad's dead centre, as a fraction of its width. */
const DPAD_DEAD = 0.12;

function dpadPointer(touch: TouchSource, event: ReactPointerEvent<HTMLDivElement>, release: boolean): void {
  const el = event.currentTarget;
  if (release) {
    el.dataset.dir = "";
    touch.setDpad(null);
    return;
  }
  const rect = el.getBoundingClientRect();
  const dir = dpadDirection(
    event.clientX - (rect.left + rect.width / 2),
    event.clientY - (rect.top + rect.height / 2),
    rect.width * DPAD_DEAD,
  );
  el.dataset.dir = dir ?? "";
  touch.setDpad(dir);
}

function DeckButton({
  touch,
  button,
  label,
  className,
}: {
  touch: TouchSource;
  button: Button;
  label: string;
  className: string;
}) {
  const up = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.currentTarget.dataset.down = "";
  };
  return (
    <button
      type="button"
      className={className}
      data-testid={`btn-${button}`}
      aria-label={label}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.dataset.down = "1";
        touch.press(button);
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={up}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span aria-hidden="true">{button === "start" ? "START" : button.toUpperCase()}</span>
    </button>
  );
}

export function DeckPad({ touch, scheme }: { touch: TouchSource; scheme: TouchScheme }) {
  return (
    <div className="cc-deck cc-deck-pad" data-testid="deck-pad">
      {scheme === "dpad" ? (
        <div
          className="cc-dpad"
          data-testid="dpad"
          role="group"
          aria-label="Direction pad"
          data-dir=""
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture?.(event.pointerId);
            dpadPointer(touch, event, false);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture?.(event.pointerId)) dpadPointer(touch, event, false);
          }}
          onPointerUp={(event) => dpadPointer(touch, event, true)}
          onPointerCancel={(event) => dpadPointer(touch, event, true)}
          onContextMenu={(event) => event.preventDefault()}
        >
          <span className="cc-dpad-arm cc-dpad-up" />
          <span className="cc-dpad-arm cc-dpad-down" />
          <span className="cc-dpad-arm cc-dpad-left" />
          <span className="cc-dpad-arm cc-dpad-right" />
          <span className="cc-dpad-hub" />
        </div>
      ) : (
        <p className="cc-swipe-hint" data-testid="swipe-hint">
          SWIPE THE SCREEN
        </p>
      )}
    </div>
  );
}

export function DeckButtons({ touch }: { touch: TouchSource }) {
  return (
    <div className="cc-deck cc-deck-buttons" data-testid="deck-buttons">
      <div className="cc-ab">
        <DeckButton touch={touch} button="b" label="B: back" className="cc-btn-round cc-btn-b" />
        <DeckButton touch={touch} button="a" label="A: confirm, ink" className="cc-btn-round cc-btn-a" />
      </div>
    </div>
  );
}

export function DeckStart({ touch }: { touch: TouchSource }) {
  return (
    <div className="cc-deck cc-deck-start">
      <DeckButton touch={touch} button="start" label="Start: pause" className="cc-btn-pill" />
    </div>
  );
}
