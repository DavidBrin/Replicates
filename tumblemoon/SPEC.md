# Tumblemoon: spec

**A pangolin rolls home over moonlit hills before dawn catches up. One button.**

Hold to curl into a ball: heavy, fast, hugging the slope. Let go to uncurl: light,
floating off the crest. Dawn follows from the left. When it arrives, the pangolin
yawns, lies down and sleeps, and the run is over.

## 1. Rules

All numbers live in `src/engine/tuning.ts`. `src/engine/` is written and tuned; the
other slices consume it and do not change it.

- Land on a downslope at a matching angle: **smooth** landing, speed boost, streak +1.
  Between: **soft**. Steep mismatch: **thud**, streak lost, at least half the speed kept.
- Three smooth landings: **moonstruck** for 7 s, renewed by each smooth one. Points double.
- **Fireflies** hang in strings; a chain raises the note. **Dew** in a trough gives a push.
- Each land ends the same way: a signpost, one long slide, a ramp, then water. Hold down
  the slide and let go on the ramp to clear it: **leap** bonus. The slide is high enough
  that a pangolin starting it from a standstill can still get across.
- **Falling short.** With speed from the ramp (`water.skipSpeed`) the pangolin skips, keeps
  two fifths of that speed and paddles out slowly. Without it the pangolin goes under and
  the run ends. Speed picked up falling down the cliff does not count.
- **Dawn** gains speed every second and never levels off, so no run outlasts it. It does not
  wait for a swimmer. It never ends a run in the air: it waits underneath, and a landing
  faster than dawn still gets away.
- Rise above the clouds: **cloud** bonus, once per flight, and dawn falls back. It loses
  ground at once, some of the speed it had gained, and most of its pace while the flight
  stays up there.
- **Tempo.** From the eighth second the whole world, music included, quickens by 0.7% a
  second, up to 1.6 times. The hills and flights are the same shapes, only faster.
- Score = (metres + points) x multiplier.

**Modes.** *Roll* (random hills, multiplier applies). *Tonight's trail* (seed from the
local date, x1, races the ghost of today's best). *Stroll* (no dawn, no score, no end: water only slows it).

**Goals.** Four pages of three. A finished page raises the multiplier by one and some
unlock a new ink for the pangolin.

**Coach.** Until a player has made three smooth landings in one run, the words "Hold"
and "Let go" appear beside the pangolin, and the slopes to hold on are marked ahead of
it. `createCoach()` drives it: it looks a third of a second ahead and never changes its
mind within a quarter second. The same policy plays the title and How to play demos. The
first four hills of every run are the same gentle ones. Coach can be On / Auto / Off.

It also speaks on every slide until the player has cleared a first leap, and a slip of
paper says "Water ahead" a little before.

## 2. Screens and every control

| Screen | Controls |
|---|---|
| Title (live demo behind it) | Roll, Tonight's trail, Stroll, How to play, Goals, Settings, mute |
| Play | whole screen / Space / Up / Down / Enter = hold; pause button, `Esc` or `P`; `M` mutes |
| Paused | Resume, Start over, Settings, Back to title |
| Asleep (result, 1.2 s after the run ends; ignores input for 0.5 s and until the button is released, then any press outside a control rolls again) | One line saying how the run ended. Roll again, Copy result, Goals, Back to title |
| How to play | Close (page has a live demo that shows when the bot is holding) |
| Goals | one button per ink (locked ones say which page unlocks them), Close |
| Settings | Sound, Music (0 to 10 sliders), Coach, Motion (Auto / Full / Less), Haptics, Erase progress (asks twice, inline), Close |

Every visible control works. Nothing is shown that does nothing. `Esc` closes any
panel. Losing focus pauses the game; it never resumes by itself.

## 3. Look

Linocut. Rules, all binding:

1. Flat inks only. No gradients, blur, glow, `shadowBlur`, `ctx.filter`, or alpha used
   as shading. Alpha is allowed for ink salt and for fades of whole layers.
2. Tone comes from **gouges**: tapered lens shapes that follow form (along hill
   contours, concentric around the moon, radiating from the sun). `render/carve.ts`.
3. Edges wobble slightly, as cut by hand. Misregistration is one constant offset.
4. The pangolin, fireflies, dew and coach words carry a **double outline**: paper inside,
   key outside. Drawn sizes have a floor on small screens (visual only): pangolin 34 px
   across, firefly 9 px, outlines 2 px.
5. Six lands, each a print in its own inks (`render/inks.ts`).
6. Moonstruck swaps to the **negative**: pale ground under a key-ink sky, wiped outward
   from the pangolin. The sky never turns pale, so it never glares. Each state shows for
   at least a second. Reduced motion cross-fades instead.
7. Dawn is a sunburst in persimmon and pink that enters from the left edge as
   `dawnCloseness` goes from 0.3 to 1; at 1 it fills the sky. It stays behind the far
   hills and never tints ground, pickups or pangolin. At most 14 rays, each at least 24 px
   wide at the screen edge.
8. The moon shows tonight's real phase.
9. Only grass, plants and dawn's rays boil, at 8 frames a second. Hill edges and the
   pangolin's outline never do.
10. Each land's sky begins at the land's own edge, so the next print slides in beside the last.
11. **Against mud.** Gouges cover at most 8% of the sky, none of the far hills, 5% of the
    near hills, 20% of the ground. The top 26 units of ground stay clean except for one
    contour line. No plant over 40 units on a downslope. A gouge under 1.5 px wide or
    10 px long on screen is left out, not shrunk. One gouge direction per layer. Salt on
    at most 0.5% of pixels. Misregistration at most 2 px, never on pangolin or pickups.
    Test: at quarter size in grey, the hill edge and the pangolin are seen first.
12. The HUD sits on one paper label with key lettering, so dawn cannot wash it out. No word,
    label, notice or panel covers the pangolin in play, paused or asleep (D14).
13. On a phone the stage is always wide. Held upright, it lies on its side (D14).

Type: Londrina Solid for lettering and numerals, Alegreya Sans for reading text.
Sentence case. No emoji. No tracked capitals.

Reduced motion: no zoom punch, no shake, parallax halved, no boil, negative cross-fades.

## 4. Sound

Kalimba: fundamental plus one overtone near 5.6x. Scale: A minor pentatonic with the
root moved per land. Layers enter with speed, on bar lines. Fireflies climb the scale
with the chain. Rolling is low-passed noise, wind is band-passed noise, both from speed.
Music halves its density as dawn nears; sleep ends on a slow falling phrase.

## 5. Architecture

```
src/engine    pure: terrain, step, tuning, autopilot      (done)
src/progress  pure: goals, multiplier, ink unlocks, records
src/storage   localStorage behind try/catch
src/render    inks, carve, camera, keepout, compose; world/ and cast/ draw
src/audio     kalimba, noise beds, sequencer
src/ui        HTML screens and HUD, the logo, styles
src/input     one button from keyboard, pointer and gamepad
src/game      session: fixed-step loop, modes, ghost, wiring
```

`engine` imports nothing outside itself; `progress` may import types only. Neither touches
a clock, `Math.random` or a browser global. The published contracts are in code:
`src/engine/types.ts`, `src/render/types.ts`, `src/audio/types.ts`, `src/ui/types.ts`,
`src/progress/types.ts`.

120 Hz fixed step, interpolated drawing, catch-up capped at 0.1 s. Events, not state,
drive sound, particles and haptics.

Budget: under 6 ms of script per frame at 1440x900 @2x on a laptop, DPR capped at 2.

## 6. Slices

| Slice | Files | Model |
|---|---|---|
| World art | `src/render/world/` | opus: the look depends on judgment |
| Cast art | `src/render/cast/` | opus: same |
| Sound | `src/audio/` | sonnet |
| Interface | `src/ui/` | opus: visual design |
| Engine and progress tests | `src/engine/*.test.ts`, `src/progress/` | sonnet |
| Contracts, camera, session, input, e2e, integration | the rest | main session |

Slices work in the same tree on disjoint folders. Nothing is committed until David asks.

## 7. Tests

Unit: rules, determinism, layering, terrain continuity, goals, storage failure, audio
graph on a fake context, UI behaviour in jsdom. End to end (Playwright on the build,
desktop, phone upright and phone turned): every control in section 2, a full run to sleep, a run ended by water, pause on blur,
persistence, the ghost, no console errors.

`README.md` and `docs/screenshots/` are written last, from the finished game.
