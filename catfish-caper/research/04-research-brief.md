# 04 — Research brief: Catfish Caper

The consolidated brief the spec is built from. Four lanes ran in parallel on
2026-12-18; each section below names the lane file that holds the evidence and
the citations. Where two lanes disagreed, the resolution is stated here and the
reasoning is in `DECISIONS.md`.

| Lane | File | Scope |
|---|---|---|
| 00 | `00-repo-conventions.md` | How the sibling replicas are built, tested, documented and deployed |
| 01 | `01-maze-chase-mechanics.md` | Movement, chaser AI, waves, scoring, maze rules, our tuning, the IP line |
| 02 | `02-visual-style.md` | Handheld-era look, palette, cast design, font, crisp scaling, naming check |
| 03 | `03-audio-and-tech.md` | Synthesised chiptune, game loop, input, rendering, Vercel, testing, accessibility |

---

## 1. What we are building, and the line we hold

The request was "Pac-Man but ocean themed — sharks chase a cat with a fish
tail, in a retro cartoon style like old Pokémon". Every other folder in this
repository is a rebuild of a named product. **This one is deliberately not**:
it is an original game in the maze-chase genre that the 1980 arcade game
defined.

Lane 01 §0 read the one on-point case, *Atari v. North American Philips* (7th
Cir. 1982). The court treated the maze, the scoring table, the wrap-around
tunnels and the dots as standard game devices. It held that the characters,
the audio and "the concrete details of the visual presentation" are protected
expression, and it counted the way the role reversal and the regeneration are
*shown* among the copied expression. So:

- **We use** the genre's mechanics: a one-tile-wide maze of food dots, chasers
  that cannot reverse and steer at a target tile, alternating scatter and chase
  waves, a power item that turns the chasers edible, a den they return to,
  bonus items, chain scoring and wrap-around tunnels.
- **We do not use** any arcade or Ms. Pac-Man maze layout; the ghost names,
  colours or personalities in that order; the sheet-ghost silhouette; the
  blue-and-flashing-white frightened look; floating eyes; any arcade sound; the
  intermissions; the fruit table; the arcade's exact targeting offsets; or its
  timing tables.

The art direction gets the same treatment (lane 02 §2). We borrow the period
conventions of early-2000s handheld RPGs — four-colour palettes, one-pixel ink
outlines, a typewriter text box, palette-step fades, animated water tiles — and
copy no sprite, font, palette or character from any of them. The two named
palettes lane 02 found online ("Pokemon (SGB)" and those extracted from
commercial cartridges) are excluded. Every hex in our palette is our own.

## 2. Name and cast (lane 02 §7)

- **Title: Catfish Caper.** No game, app or trademark with that exact name was
  found in the indexes lane 02 could search. The minor risks are the
  "catfishing" connotation and the registered *Catfish* TV marks, in a
  different class. The fallback is *Tabby Tide*, which returned no hits.
- **Hero: Tidbit**, an orange tabby with a teal fish tail.
- **Sharks** (one per archetype, lane 01 §2.2; species and silhouettes from lane 02 §4.2):

  | Archetype | Name | Species | Silhouette cue | Colour |
  |---|---|---|---|---|
  | Hunter | Gnash | great white | tallest triangular dorsal fin, white belly, tooth line | slate `#8c9cc6` |
  | Ambusher | Mallet | hammerhead | T-shaped head, an eye at each tip | violet `#a56bde` |
  | Pincer | Jag | tiger shark | zigzag ink stripes | rust `#c66339` |
  | Shy | Nub | nurse shark | smallest, round head, two round fins, barbels | green `#84c673` |

  Lane 02 gave Jag green and Nub rust. We swapped them: an orange shark that
  retreats when you get close is the arcade's fourth ghost, exactly the
  colour-to-personality mapping lane 01 §0 lists as one not to copy.

## 3. Mechanics (lane 01)

- **Grid and units.** Logic runs on 8-pixel tiles at a fixed 60 Hz. Positions are
  integer sub-tile units (we chose 480 per tile so that every fraction we need
  is exact). Speeds are percentages of a base of **8 tiles a second**, which is our
  own number; the arcade's is about 9.47.
- **Feel.** We use a one-slot turn buffer and allow turns inside a window around
  the junction centre ("cornering"). The cat corrects diagonally back onto the
  new lane. Reversal is instant. Eating a crumb costs one frame and eating
  catnip costs three, so a cat that is eating loses ground to a shark.
- **Collision.** We test centre distance every tick (caught within 0.55 of a tile,
  eat within 0.75). At our speeds no two actors close more than 0.3 of a tile in
  one tick, so a distance test cannot miss a head-on swap: the arcade's
  pass-through bug class is impossible.
- **Chasers.** Each shark decides one tile ahead. At each junction it takes the
  exit nearest its target tile, never reversing, with ties broken up, left,
  down, right. Personality comes only from the target:
  - Hunter: the cat's tile.
  - Ambusher: 3 tiles ahead of the cat.
  - Pincer: the Hunter's tile reflected through the cat, ×1.25.
  - Shy: the cat beyond 6 tiles, its own corner within 6.

  We use BFS only where a true route is needed: eaten sharks going home.
  Lane 01 §2.8 shows why four BFS chasers would be worse. On a maze full of
  cycles a single optimal pursuer cannot force a catch, and four of them stack
  into a conga line.
- **Waves.** Patrol and hunt alternate. Every forced switch reverses the sharks
  after a 0.25 s fin-flick telegraph. Unlike the arcade there is no
  "hunt forever": the schedule loops with a short patrol, so relief always
  comes back.
- **Daze (the power item).** Sharks turn and flee at random from a seeded
  sequence, so the same play gives the same moves. Unlike the arcade, the daze
  never vanishes at high levels. It shrinks from 7 s to a floor of 1 s, and it
  flashes for its last 1.5 s.
- **Den release.** Each shark has its own crumb counter. After a death a global
  counter takes over as a mercy rule, and an idle timer releases the next shark
  if the cat stops eating. Respawn safety: sharks are held for 1.5 s, and the
  cat restarts at least 12 tiles from the door.
- **Frenzy.** The Hunter speeds up in two stages as the last crumbs go. Both
  stages are telegraphed, and both reset on a death.
- **Ocean mechanics (v1 = lane 01 ideas 1–3).**
  - Currents speed actors up by 25% going with them and slow them by 25% going
    against them.
  - An ink cloud blinds and slows sharks for 3 s. The cat gets one per life,
    and catnip refills it.
  - A drifting bubble treasure is the bonus.

  Tides and the scent-trail shark are deferred: tides double the validator's
  work, and the scent shark needs a fifth AI.
- **Scoring (ours).** Crumb 10, catnip 50. A daze chain pays 100/200/400/800,
  plus 1,000 for eating all four. Treasures pay 100 to 5,000 by level. A level
  clear pays 500 plus 100 per life. You start with 3 lives and earn extras at
  10,000 and 40,000, capped at 5.
- **Mazes.** Lane 01 §4 gives the rules:
  - corridors one tile wide, with no open 2×2 water;
  - no dead ends and no bridges (every corridor is on a loop);
  - left–right symmetry;
  - one or two tunnel rows;
  - a centre den with one door;
  - four catnip sprigs, one per quadrant;
  - roughly 190–260 crumbs.

  All of these can be checked by machine. Lane 01 proposes a lattice
  generator. We hand-author four mazes against the validator instead (D14).

## 4. Look (lane 02)

- Period rules held as a test, not as a hardware emulator:
  - 3 visible colours plus transparent per sprite;
  - a shared dark-violet ink outline `#181039`, never pure black;
  - flat fills, no alpha, no rotation, 2-frame animation;
  - fades that step through palettes.
- **Palette.** Every hex is snapped to the 15-bit colour lattice: the water set,
  four wall sets (one per zone), the cast, UI paper and HUD. Lane 02 §3.2 has
  the tables and §3.3–3.5 the contrast and colour-blind checks. The closest
  actor pair is 14.3 ΔE00 apart in normal vision and 9.1–10.9 under simulation,
  so the sharks also differ by silhouette.
- **Cast states.**
  - Dazed sharks keep their silhouette and take a pale seafoam palette with
    spiral eyes. In the last stretch they flash back to their own colour,
    "coming to". This replaces lane 02's periwinkle-to-white flash, which is
    too close to the arcade's blue-to-white.
  - An eaten shark becomes a small cluster of bubbles carrying its coloured fin
    home, with no eyes. This replaces lane 02's "fin with periscope eyes", which
    is too close to the arcade's floating eyes.
- **The power item is catnip** (lane 02 §4.4): "a mercat on catnip is fast and
  fearless". It blinks green and white.
- **Text box.** This is lane 02 §2 row 5: a paper fill, a three-step border and
  a typewriter. A bobbing bubble stands in for the advance arrow.
- **Transitions.** These are lane 02 §2 row 7: tile-grid wipes keyed to the event
  (a tide wipe for level start, a palette flash then shrink for level clear, a
  shark-bite close for game over).
- **Font.** Our own 5×7 glyphs in 8×8 cells, drawn from data in code
  (lane 02 §5.3).
- **Crisp scaling.** Draw at the logical resolution, then scale by an integer
  factor of *device* pixels, with `imageSmoothingEnabled = false` and
  `image-rendering: pixelated` (lane 02 §6, lane 03 §4.1).

**Resolution conflict, resolved.** Lane 02 proposed a Game Boy–sized 160×200
canvas with a 19×21 maze. Lane 01 proposed a 27-column maze, because a
pitch-3 corridor lattice needs a width of the form 6m + 3 to have a centre
column, and 21 columns leaves too few junctions for four chasers to pincer. We
take lane 01's maze: 27×30 tiles at 8 px is 216×240, plus a 16 px HUD band top
and bottom, for a **216×272** screen. We keep lane 02's sprite rule: 16×16
sprites with a 12×12 body, centred on 8 px tiles. Wall art is inset so lanes
*read* about 12 px wide. A 3× DPR phone still gets an integer scale of 5
(lane 02 §6.1's table, recomputed).

## 5. Sound (lane 03 §1)

Every sound is synthesised from four Game Boy–style voices built from Web
Audio nodes:

- pulse at 12.5/25/50/75% duty, using a `PeriodicWave` from the pulse's Fourier
  series;
- a 32-step wave table;
- LFSR noise.

There are about a dozen original effects, a pure step sequencer for original
music, and a two-clock lookahead scheduler. Audio is unlocked on the first
gesture; if the context is suspended or interrupted it is a no-op, and iOS gets
a recovery path. We respect the iOS silent switch (D16). Music and effects have
separate volume controls.

## 6. Tech (lanes 00 and 03)

- Next.js 16.3 and React 19.2.8, with the sibling configs copied (lane 00 §1).
  The tests use Vitest with fast-check and Playwright on desktop and Pixel 7.
  Dev runs on port 3500 and e2e on 3501.
- A pure engine — `step(state, maze, input) → { state, events }` — guarded by
  a layering test copied from island-empire. A seeded mulberry32 lives in the
  state. Determinism tests use an FNV-1a state hash.
- A fixed 60 Hz loop with an accumulator, catch-up clamped at 5 ticks and
  interpolated paint (super-smash's `matchRunner`, lane 00 §3.1). It pauses on
  `visibilitychange` or blur and does not auto-resume.
- Input:
  - Keyboard by `event.code`, latched so that a sub-frame tap is never lost.
  - Gamepad polled once per tick.
  - Touch: an on-screen D-pad by default, or a floating swipe.
  - The browser hygiene from lane 03 §3.5.
- Hosting: no server at all. High scores and settings live in `localStorage`,
  every route prerenders static, and there are zero function invocations on
  Vercel Hobby (lane 03 §5). We keep the default `next build`, not
  `output: "export"`, so the e2e suite can use the siblings' `next start` (D10).
- E2E is driven through a `window.__catfishDebug` handle with
  `pause / step(n) / resume`, gated by a build-time flag in Risk's strict form
  (lane 00 §2.7).
- Accessibility (lane 03 §7):
  - each actor differs by shape and luminance;
  - every audio cue has a visual twin;
  - pause is available everywhere;
  - 75% and 85% speed options;
  - a "reduce effects" setting that follows `prefers-reduced-motion`;
  - a labelled canvas with a polite `aria-live` region for milestones.

## 7. Efficiency note

- The maze layer is painted once per maze and zone into an offscreen canvas.
  Each frame blits it, the remaining food, and about 8 sprites from a lazily
  built atlas.
- The engine allocates a new state per tick, but the 810-entry food array is
  copied only on the ticks something is eaten.
- The static site costs nothing on Vercel's free tier beyond CDN requests: 1M
  a month, roughly 100k cold loads.

## 8. Deliberately out of scope

The following are left out of v1:

- tides and the scent-trail shark;
- a maze generator;
- online leaderboards;
- skins (lane 02's cream cat);
- a service worker;
- an orientation lock;
- an `audioSession` override.

Each is a small, separable addition later. None changes a contract.
