# Catfish Caper — Specification

An original ocean maze-chase for the browser. **Tidbit**, an orange tabby with
a teal fish tail, swims a coral maze eating krill while four sharks hunt her.
Catnip turns the tables. It is drawn and scored like an early-2000s handheld
game: four-colour palettes, ink outlines, a typewriter text box and
synthesised chiptune. Not one file in the repository is an image, font or
sound asset.

This document is the contract the code was built against. It derives from
`research/04-research-brief.md`, and every choice it makes is argued in
`DECISIONS.md` (Dn). The published contracts listed in §4.1 are code. Where
this prose and those files disagree, the files win, and this prose is the
thing to fix.

---

## 1. Vocabulary

| Term | Meaning |
|---|---|
| **tile** | One 8×8-pixel cell of the maze. The maze is 27×30 tiles. |
| **unit** | 1/480 of a tile. Every position is an integer count of units. |
| **tick** | One fixed simulation step, 1/60 s at 100% game speed. |
| **BASE** | 100% speed = 8 tiles/s = 64 units/tick. Speeds are percentages of BASE. |
| **crumb** | A krill dot (10 points). |
| **catnip** | The power item: four per maze. Eating one *dazes* the sharks. |
| **daze** | The sharks' frightened state: slow, fleeing at random, edible. |
| **den** | The sharks' home in the maze centre, behind a one-way **door**. |
| **doorstep** | The tile just outside the door, where sharks enter the maze. |
| **wave** | The global shark mode, **patrol** (each heads for its corner) or **hunt**. |
| **target tile** | The tile a shark steers toward at each junction. |
| **frenzy** | The Hunter's speed-up as the last crumbs go. |
| **ink** | A cloud the cat can release once per life; sharks inside it swim blind. |
| **current** | A corridor whose water flows: faster with it, slower against it. |
| **bubble treasure** | The drifting bonus item. |
| **zone** | One of four palettes and mazes: Shallows, Kelp Forest, Shipwreck, Trench. |
| **scene** | One screen of the game: title, play, zone card, options… (§7). |
| **runner** | The client module that owns the loop and feeds the engine (§5). |

The cast:

| Name | Role | Species | Colour |
|---|---|---|---|
| **Tidbit** | the player | mercat (orange tabby, teal tail) | `#ff9c31` / `#39c6b5` |
| **Gnash** | Hunter | great white | slate `#8c9cc6` |
| **Mallet** | Ambusher | hammerhead | violet `#a56bde` |
| **Jag** | Pincer | tiger shark | rust `#c66339` |
| **Nub** | Shy | nurse shark | green `#84c673` |

## 2. Scope

### In

- An endless run of levels on four hand-made mazes, two levels per zone,
  cycling. Difficulty comes from the tuning table (§3.11), not from new rules.
- The full maze-chase loop:
  - crumbs and catnip;
  - four sharks with distinct targeting;
  - patrol and hunt waves;
  - daze and chain scoring;
  - the den with its release rules;
  - frenzy, tunnels and extra lives.
- Three ocean mechanics: currents, the ink cloud, and the drifting bubble
  treasure.
- Screens:
  - the title screen, with an attract mode the autopilot plays;
  - the main menu;
  - the opening story;
  - the Field Guide (how to play);
  - options;
  - the zone card;
  - pause;
  - name entry;
  - a local high-score table.
- Keyboard, gamepad and touch (D-pad or swipe). It plays on desktop and on a
  phone in portrait.
- Synthesised sound effects and three short original tunes, with separate
  effect and music volumes.
- Accessibility: speed options, reduced effects, shape-distinct actors, pause
  everywhere, and an `aria-live` announcer.
- Static hosting on Vercel Hobby with zero server functions.

### Out (deliberately)

- Online leaderboards, accounts and any server (D9).
- Tides, the scent-trail shark, a maze generator and a maze editor (D8, D14).
- Skins, a service worker, an orientation lock, and forcing audio past the iOS
  silent switch (D16).
- Anything recognisably from the 1980 arcade game or its sequels: maze
  layouts, names, colours-to-personalities, sprites, sounds, cutscenes, tables
  (D1).

---

## 3. Rules

All numbers here are ours (D5). They live in one place, `src/engine/tuning.ts`,
so a playtest can retune them without touching a rule.

### 3.1 Units and the clock

- A tile is 480 units. The centre of tile `(x, y)` is `(480x + 240, 480y + 240)`.
  An actor's position is its centre. Its tile is `floor(pos / 480)` on each axis.
- One tick moves an actor at `p`% speed by `64·p/100` units, in integers: each
  tick `carry += 64·p`, `move = floor(carry / 100)`, `carry -= 100·move`.
- **Effective percentage** = the base percentage for the actor's state (§3.11)
  × the current factor, rounded to an integer. The current factor is 1.25 moving
  with the tile's current, 0.75 against it, and 1 across it or in still water.
  Returning sharks ignore currents and slow tiles.
- **Tunnels.** On a tunnel row, an actor whose `x` leaves `[0, 27·480)` wraps to
  the other side. Sharks use `sharkSlowSpeed` on `t` tiles.

### 3.2 The cat

Each `playing` tick, in this order:

1. **Buffer.** If `input.dir` is not null, set `wantDir = input.dir` and
   `wantTicks = 24` (0.4 s). Otherwise decrement `wantTicks`; at 0, clear
   `wantDir`.
2. **Eat pause.** If `eatPause > 0`, decrement it and skip movement.
3. **Reverse.** If `wantDir` is the opposite of `dir`, turn at once and clear
   `wantDir`.
4. **Turn (cornering).** If `wantDir` is perpendicular to `dir`, the tile beyond
   the cat's current tile in `wantDir` is open water, and the cat is within
   **96 units (0.2 tile)** of its tile's centre along its axis of travel (before
   or after it), turn and clear `wantDir`. A cat stopped at a wall turns into any
   open `wantDir`.
5. **Move** `m` units along `dir`. The cat may not pass the centre of a tile
   whose next tile in `dir` is a wall: it stops there and `moving = false`. While
   off-centre on the perpendicular axis (after a cornering turn), it also moves
   up to `m` units toward the lane's centreline on that axis, so the corner cuts
   diagonally.
6. **Eat.** If the cat's tile holds food:
   - a crumb gives +10 and `eatPause = 1`;
   - catnip gives +50, `eatPause = 3`, starts a daze (§3.6) and refills ink to 1.

The cat swims only on `path` tiles, never into `door` or `den`.

### 3.3 Order of a tick and collision

`step` runs a `playing` tick in this order:

1. the cat (§3.2);
2. ink release (§3.7);
3. den releases (§3.8);
4. shark movement and steering (§3.4);
5. the bubble treasure (§3.7);
6. collisions;
7. timers (daze, wave, frenzy, extra life);
8. the level-clear check.

**Collision** uses centre distance, computed with wrap on tunnel rows. For each
shark in `SHARK_ORDER` whose status is `active`:

- dazed, and within **0.75 tile** (360 units): it is **eaten** (§3.6);
- not dazed, `grace == 0`, and within **0.55 tile** (264 units): the cat is
  **caught**.

All eats on a tick resolve before any catch. With every speed at or below 1.25
× 1.5 × BASE, no two actors close more than about 0.3 tile in a tick, so a head-on
pass-through cannot slip between ticks. A property test proves it at every phase
offset.

### 3.4 Shark steering

Sharks never stop, and they decide one tile ahead.

- When a shark's centre reaches or passes the centre of tile `T`, it takes
  `dir = planned`. Any leftover movement carries on in the new direction. It
  then plans its exit from the next tile `N = T + dir`.
- **Plan.** The candidates are `N`'s open neighbours for this shark's status,
  excluding the reverse of `dir`. If there are none, it reverses, though a valid
  maze never needs that.
  - A shark that is `active`, not dazed and not blind picks the candidate tile
    with the smallest squared distance to its **target**. Ties go up, then left,
    down, right.
  - A dazed or blind shark picks uniformly from the candidates with the PRNG.
  - A `returning` shark picks the candidate with the smallest `doorDistance`.
- **Open for a shark.** `active`: `path` only. `leaving` and `returning`: `path`,
  `door` and `den`.
- **Targets while hunting.** `C` is the cat's tile and `d` her heading:

  | Shark | Target |
  |---|---|
  | Hunter (Gnash) | `C` |
  | Ambusher (Mallet) | `C + 3·d`, clamped into the maze. If that is a wall, step back toward `C` until it is not. |
  | Pincer (Jag) | `C + round(1.25 · (C − H))`, where `H` is the Hunter's tile, clamped into the maze |
  | Shy (Nub) | `C` when farther than 6 tiles (Euclidean) from the cat, otherwise its own patrol corner |

- **Targets while patrolling.** Each shark heads for its corner, a tile just
  outside the maze: Gnash top-left `(1, −2)`, Mallet top-right `(25, −2)`,
  Jag bottom-left `(0, 31)` and Nub bottom-right `(26, 31)`.
- **Forced reversal.**
  - A wave change sets `reverse` on every `active` shark with `flick = 15`. The
    fin-flick plays for 0.25 s, then the shark reverses.
  - Catnip reverses every active shark on the same tick.
  - On reversal, `dir` flips and the shark replans from its current tile.

### 3.5 Waves and frenzy

- `tuning.waves` is a list of tick counts, alternating patrol, hunt, patrol, …
  and starting with patrol. On reaching the end, the last two entries (hunt,
  patrol) loop forever (D7).
- The wave clock counts down only in `playing` and only while no daze is running.
  Each change emits `waveChanged` and forces a reversal (§3.4).
- **Frenzy** applies only when the den is in personal-counter mode (not after a
  death until every shark is out, §3.8).
  - Stage 1 starts when `crumbsLeft <= ceil(crumbsTotal · frenzyFraction)`.
  - Stage 2 starts at half that, rounded up.
  - Gnash's non-dazed speed becomes `frenzy1Speed` or `frenzy2Speed`.
  - Each stage emits `frenzy` once.

  Frenzy never changes targeting.

### 3.6 Daze, eating sharks, going home

- **Catnip eaten.** `daze = { ticksLeft: dazeTicks, chain: 0 }`, restarting any
  daze already running (D18). Every shark whose status is `den`, `leaving` or
  `active` becomes `dazed`. Active ones reverse at once. The cat swims at
  `catDazeSpeed`.
- `ticksLeft` counts down every `playing` tick:
  - at `dazeWarnTicks` it emits `dazeWarning`;
  - at 0, every shark's `dazed` clears and it emits `dazeEnded`.
- **Eating a shark.**
  - The shark becomes `returning` and is no longer dazed.
  - `chain += 1` and the shark scores `[100, 200, 400, 800][chain − 1]`.
  - The fourth in one daze adds a **sweep** bonus of 1,000.
- **Going home.** A returning shark swims at `sharkReturnSpeed`, steering down
  `doorDistance`, through the door to the den's centre slot. There:
  - it becomes `den` with `revive = 60`;
  - it emits `sharkHome`;
  - when `revive` reaches 0 it starts `leaving` on its own, outside the release
    counters.

### 3.7 Ink, currents and the bubble treasure

- **Ink.** On a `playing` tick where `input.ink` is true and `cat.ink > 0`:
  - set `cat.ink -= 1`;
  - lay a cloud `{ tile: cat's tile, ticksLeft: 180 }`;
  - emit `inkReleased`.

  The cloud covers every path tile within Manhattan distance 2 of its tile. An
  `active` shark whose tile is covered is **blind**: random exits, at
  `sharkDazedSpeed`. A blind shark can still catch the cat. At 0 the cloud
  emits `inkFaded`. There is one cloud at a time; a new one replaces the old.
- **Currents.** Fixed per maze (§3.9), applying to every actor but returning
  sharks (§3.1).
- **Bubble treasure.**
  - It appears when crumbs eaten this level reaches `floor(0.3 · total)` and
    again at `floor(0.7 · total)`, at most twice a level.
  - It spawns on `bonusSpawn` heading left at 40% speed.
  - At each tile centre it takes a random exit that does not reverse, over cat
    water and tunnels.
  - It lasts 600 ticks and then **pops**.
  - The cat collects it within 0.75 tile for `bonusPoints`. The kind follows the
    level: shell, starfish, sand dollar, seahorse, crab, puffer, anchor,
    goldfish, crown, then trident from level 10.

### 3.8 The den and releases

- **Positions at the start of a level or a life.**
  - Gnash is `active` on `hunterStart`, heading left.
  - Mallet, Jag and Nub are `den` on `denSlots[0..2]`.
  - The cat is on `catStart`, heading left, moving.
- **Personal counters** (the default). The *next* waiting shark is the first in
  `SHARK_ORDER` that is `den` with `revive == 0`. Each crumb the cat eats
  increments only that shark's `dotCounter`. At `releaseDots[i]` the shark
  starts `leaving`. A limit of 0 releases it on the first `playing` tick.
- **After a death**, `useGlobal` is set and the personal counters are ignored.
  - `globalCount` counts crumbs instead, releasing Mallet at 5, Jag at 12 and
    Nub at 24.
  - Once no shark is waiting, `useGlobal` clears.
  - All releases are held for `holdTicks = 90` after the respawn.
- **Idle release.** `idleTicks` counts `playing` ticks since the last crumb. At
  `idleReleaseTicks` the next waiting shark is released and the counter resets.
- **Leaving.**
  - A leaving shark swims at 50% (or its dazed speed) from its slot to the door
    column, then up through the door to the doorstep.
  - There it becomes `active`, heading left, with `grace = 30`. While `grace > 0`
    it cannot catch the cat.
  - It emits `sharkReleased`.

### 3.9 Mazes

A maze is 27 columns × 30 rows of ASCII (`MazeDef.rows`):

| Char | Tile | Layer |
|---|---|---|
| `#` | wall | — |
| `.` | path | crumb |
| `o` | path | catnip |
| ` ` (space) | path | empty |
| `t` | path | empty; sharks slow (tunnel) |
| `<` `>` `^` `v` | path | crumb + current in that direction |
| `-` | door | — |
| `D` | den | — |
| `1` `2` `3` | den | Mallet's, Jag's and Nub's start slots |
| `H` | path | empty; Gnash's start and the doorstep |
| `C` | path | empty; the cat's start |
| `B` | path | empty; the bubble treasure's spawn |

**`parseMaze`** rejects these, throwing with the row and column:

- a wrong size;
- an unknown character;
- not exactly one each of `C`, `H`, `B`, `-`, `1`, `2` and `3`;
- `H` not directly above or below `-`.

It derives:

- `tunnelRows`, the rows whose column 0 and column 26 are both open;
- `patrolCorners` (§3.4);
- `doorDistance`, the BFS over shark-open tiles with wrap.

**`validateMaze`** returns every broken rule:

| Rule | Check |
|---|---|
| `connected` | Every path tile is reachable from `catStart` over path tiles (with wrap) |
| `deadEnd` | Every path tile has ≥ 2 open path neighbours (counting a wrap) |
| `wideOpen` | No 2×2 block of path tiles |
| `symmetry` | Column `x` mirrors column `26 − x` for walls, food, den and door. Currents mirror with `<` ↔ `>`. Den slots and `B` are exempt |
| `tunnel` | 1 or 2 tunnel rows. In each, the two edge tiles have no open neighbour above or below |
| `den` | The door's other side is den. The den is enclosed by walls except at the door |
| `start` | `catStart` is ≥ 12 BFS tiles (cat water) from the doorstep |
| `catnip` | Exactly 4, one in each quadrant (split at column 13 and row 15), none within 6 BFS tiles of `catStart` |
| `crumbCount` | 190–260 crumbs |
| `currents` | Each current tile's direction runs along its corridor (the tiles before and after it on that axis are open). Each run is ≥ 3 tiles. No current tile is adjacent to one pointing the opposite way |
| `bridge` | No path edge whose removal disconnects the path graph, so every corridor lies on a loop |

There are four mazes, one per zone (`src/content/mazes/`). Each has its own
layout: none may resemble the arcade's or Ms. Pac-Man's (D1). Each has at least
one current run.

### 3.10 Fairness

1. The cat restarts ≥ 12 tiles from the door (`start` rule), and the den holds
   everyone 1.5 s after a death.
2. Sharks only decide at tile centres, so a heading never flips mid-corridor
   except by a telegraphed reversal.
3. Every wave reversal is preceded by a 0.25 s fin-flick, and the first hunt
   wave shows a "!" over each shark (§8.6).
4. Daze flashes for its last `dazeWarnTicks`, and the flee music speeds up.
5. A shark just out of the den is harmless for 0.5 s (`grace`).
6. After a death the global counter and the frenzy reset give the player room.

### 3.11 Tuning (ours)

Speeds are % of BASE.

| Level | Cat | Cat dazing | Shark | Dazed / blind | Slow (tunnel) | Returning |
|---|---|---|---|---|---|---|
| 1 | 90 | 95 | 82 | 50 | 48 | 150 |
| 2–4 | 95 | 100 | 88 | 54 | 52 | 150 |
| 5–12 | 100 | 100 | 94 | 58 | 55 | 150 |
| 13+ | 100 | 100 | 97 | 58 | 55 | 150 |

- **Frenzy.**
  - `frenzy1Speed` = the level's cat speed.
  - `frenzy2Speed` = `round(1.05 ×` cat speed`)`.
  - `frenzyFraction` = `min(0.25, 0.10 + 0.02·(level − 1))`.
- **Daze length** in seconds:

  | Level | 1 | 2 | 3 | 4 | 5 | 6 | 7–8 | 9–10 | 11–12 | 13–16 | 17+ |
  |---|---|---|---|---|---|---|---|---|---|---|---|
  | Seconds | 7 | 6 | 5 | 4.5 | 4 | 3.5 | 3 | 2.5 | 2 | 1.5 | 1 |

  `dazeWarnTicks = min(90, floor(dazeTicks / 2))`.
- **Waves**, in seconds, alternating patrol and hunt:
  - Level 1: `6, 18, 6, 18, 4, 20, 3, 40, 2`
  - Levels 2–4: `5, 20, 5, 20, 3, 25, 2, 40, 2`
  - Level 5+: `4, 22, 4, 22, 3, 30, 2, 40, 2`

  The last two loop forever.
- **Release dots** (Mallet, Jag, Nub):
  - Level 1: `0, 15, 30`
  - Level 2: `0, 8, 18`
  - Level 3: `0, 0, 8`
  - Level 4+: `0, 0, 0`
- **Idle release**: 240 ticks (levels 1–4), 180 ticks (5+).
- **Bonus points** by level: `100, 200, 400, 600, 800, 1200, 1600, 2400, 3200`,
  then 5,000 from level 10.
- **Scores.**
  - Crumb 10, catnip 50.
  - Daze chain 100/200/400/800, sweep +1,000.
  - A level clear adds `500 + 100 × lives`.
- **Lives.** Start with 3. Extra lives come at 10,000, 40,000, then every
  further 40,000, to a cap of 5.

### 3.12 The autopilot

`autopilot(state, maze)` is a deterministic policy over the same rules. It is
used for the title screen's attract mode and for the winnability tests (§11).

- A *dangerous* shark is `active`, not dazed, with `grace == 0`.
- It plans a BFS over cat water from the cat's tile. It treats as blocked every
  tile within BFS distance 2 of a dangerous shark, and the tile directly ahead
  of one.
- Its goal is the nearest of the following, taking the first group that has
  any:
  1. a dazed shark within 8 tiles while ≥ 120 ticks of daze remain;
  2. the bubble treasure;
  3. catnip, if a dangerous shark is within 6 tiles;
  4. any food.
- It returns the direction of the first step. With no safe path, it returns the
  open direction that maximises the distance to the nearest dangerous shark.
  With nothing to do, it returns null.

It never uses ink. It need not be good. It must be deterministic and clear
level 1 of every maze for most seeds (§11).

### 3.13 Phases

| Phase | Lasts | Then |
|---|---|---|
| `ready` | 150 ticks at a level's start, 90 after a death | `playing`, emitting `play`. The first tick of a level emits `levelStarted` |
| `playing` | until the level is cleared or the cat is caught | — |
| `caught` | 45 ticks, everything frozen | `fainting`, emitting `faint` |
| `fainting` | 90 ticks (the faint animation; sharks hidden) | lives − 1. With lives left: positions reset, `useGlobal` set, `ready`, emitting `lifeLost`. Otherwise `over`, emitting `gameOver` |
| `cleared` | until the runner calls `advanceLevel` | Emits `levelCleared` (with its bonus) on entry. `phaseTicks` keeps counting |
| `over` | forever | `step` returns the state unchanged, with no events |

Level clear is when `crumbsLeft == 0 && catnipLeft == 0`. The cat's ink resets to
1 at every level start and every new life.

---

## 4. Architecture

```
src/engine      pure: types, maze, validate, prng, tuning, movement, sharks, step, autopilot, hash
   ↑ step(state, maze, input) → { state, events }
src/content     the four mazes (ASCII) and all text
src/render      palette, font, sprites, atlas, maze layer, scenes, effects, transitions → renderFrame / hitTest
src/audio       synth voices, sfx recipes, sequencer + songs, scheduler → createAudio
src/game        runner (fixed-step loop), scene machine, effects, announcer, debug handle
src/input       keyboard, gamepad, touch (D-pad + swipe) → one merged intent per tick
src/ports       Settings, HighScores (interfaces + defaults)
src/adapters    localStorage implementations of the ports
src/components  the React shell: canvas host, touch deck, announcer region
src/app         layout, the one page, icon and manifest (all static)
```

The dependencies point one way: `app → components → game → {render, audio,
input, content, adapters} → engine`. `render`, `audio` and `content` may import
engine **types** and `@/engine`'s pure helpers. Nothing imports `game` but
`components` and `app`.

### 4.1 Published contracts (already in the repository)

These files exist and typecheck before any slice starts. Bodies that a slice
implements throw `not implemented yet` until it does.

| File | Owner slice | Contents |
|---|---|---|
| `src/engine/types.ts` | — (frozen) | Every engine type, constant and event |
| `src/engine/index.ts` | — (frozen) | The engine API, wired to its modules |
| `src/engine/maze.ts` | S0 (done) | `parseMaze`, grid helpers |
| `src/engine/prng.ts` | S0 (done) | mulberry32, threaded through state |
| `src/render/scene.ts` | — (frozen) | Scenes, widgets, effects, transitions, hit targets, `SCREEN_W/H`, `NAME_GRID` |
| `src/render/index.ts` | S3 | `renderFrame`, `hitTest` |
| `src/audio/index.ts` | S4 | `createAudio` and its interface |
| `src/ports/*.ts` | — (frozen) | `Settings`, `HighScorePort` and their defaults |
| `src/content/index.ts`, `text.ts`, `mazes/index.ts` | S2 | Content exports and types |

A slice that needs a contract changed stops and reports it. It does not edit a
frozen file.

### 4.2 The engine contract

The rules are the same four island-empire and super-smash enforce, checked by
`src/engine/layering.test.ts`:

1. No `Math.random`. The only randomness is the mulberry32 word in
   `GameState.rng`.
2. No wall clock: no `Date.now`, `performance.now` or `new Date`.
3. No React, Next, DOM, browser globals or sibling-layer imports.
4. No mutation. `step` returns a new state and never mutates its input. A
   deep-freeze test proves it.

Effects ride on the returned `GameEvent[]` and never enter `GameState`. Same
seed + same input log ⇒ same `hashState` at every tick.

---

## 5. Data flow

```
keydown / pad / touch ──► input.collect() ──► StepInput (per tick) ──┐
                                                                     ▼
rAF ─► runner: accumulate time × speed% ─► for each due tick: engine.step(state, maze, input)
                                                         │                │
                                           events ──► audio, effects, announcer, haptics, scene machine
                                                         │
                                         prev/state + alpha ─► FrameView ─► renderFrame(ctx)
```

- **Runner** (`src/game/runner.ts`).
  - Fixed 60 Hz with an accumulator. Catch-up is clamped to 5 ticks; the excess
    is dropped. Painting interpolates by `alpha` (lane 00 §3.1).
  - Game speed scales the elapsed time fed to the accumulator (100%, 85% or
    70%).
  - It pauses on `visibilitychange` or `blur` and does not auto-resume (the
    pause menu shows).
- **Scene machine** (`src/game/scenes.ts`). A pure reducer, `(SceneState,
  Intent | Tick | EngineEvents) → SceneState`. It is the single place screen
  flow lives (§7). The runner owns the engine state only while a scene is
  `play`.
- **State never enters React.** React renders the canvas host, the touch deck
  and the announcer region, and nothing else.

## 6. Persistence

There is no server and no HTTP surface. Two `localStorage` keys, both guarded,
are versioned the house way (`:v1`; bump, never migrate):

| Key | Shape |
|---|---|
| `catfish-caper:settings:v1` | `Settings`, merged over `DEFAULT_SETTINGS` on read |
| `catfish-caper:scores:v1` | `HighScoreEntry[]`, validated on read. Malformed data falls back to `DEFAULT_HIGH_SCORES` |

If storage is unavailable, the game still runs; nothing persists.

---

## 7. Screens

Every screen is drawn on the canvas (D11). Menus move with up/down, change
values with left/right, confirm with A or START, and back out with B. On touch,
a tap uses `hitTest`.

1. **Title.**
   - The logo `CATFISH` over `CAPER` in 16 px chunky letters, coral and cream
     with an ink outline.
   - The Tidbit mascot (§8.3, D24) bobs under the logo and bubbles rise. Now
     and then Tidbit dashes across with all four sharks in a line behind her,
     and a school of krill drifts the other way above the seabed.
   - `PRESS START` blinks, and the bottom line reads `AN ORIGINAL GAME · 2026`.
   - START or A opens the main menu, drawn in a text box: `NEW GAME`,
     `FIELD GUIDE`, `HIGH SCORES` and `OPTIONS`.
   - After 20 s idle the **attract mode** plays with the autopilot under a
     `DEMO` banner, silently. Any input returns to the title. The first demo
     is level 1 on a fixed seed; each later one in the session starts the next
     zone's first maze on a new seed, chosen by the shell (D25).
2. **Story.** Shown on the first `NEW GAME` only (`seenStory`). It is 4–6
   text-box pages over a seabed scene, each staged to its words: the mascot,
   Tidbit after krill, the four sharks on patrol, Jag and Nub closing in, a
   catnip sprig and a woozy shark, and a cheer. A advances, START or B skips.
3. **Zone card.** About 1.5 s: the zone's palette, `ZONE n`, the zone name,
   the maze name and `LEVEL n`. It closes with a tide-wipe transition.
4. **Play.**
   - The HUD bands (§8.4), the maze, and the `ready` text box `SWIM!` centred
     below the den.
   - START opens **pause**: `RESUME`, `OPTIONS`, `QUIT`.
   - On `cleared`, the maze flashes, then a text box shows one line from
     `LEVEL_CLEAR_LINES`. A continues, or it continues on its own after 3 s.
   - On `over`, the shark-bite transition and a `GAME OVER` text box.
5. **Name entry.** Shown if the score qualifies.
   - `NEW HIGH SCORE!`, the score, the name so far (≤ 6 characters) and the
     `NAME_GRID` letter grid with the fish cursor.
   - A types, B deletes, and `END` or START confirms. An empty name becomes
     `TIDBIT`.
6. **High scores.** Ten rows: rank, name, score and level. The new row blinks.
   A or B returns to the title.
7. **Field Guide.** One page per `GUIDE_PAGES` entry: the subject's sprite
   (animated, large), its title and text-box pages. Left/right turns pages and
   B returns.
8. **Options.** Each row is adjustable with left/right:
   - `SFX` 0–10;
   - `MUSIC` 0–10;
   - `TOUCH` DPAD/SWIPE;
   - `EFFECTS` AUTO/FULL/LESS;
   - `SPEED` 100/85/70%;
   - `VIBRATE` ON/OFF;
   - `RESET SCORES`, which asks for confirmation with a second press;
   - `BACK`.

   Changes apply and save immediately.

---

## 8. Visual design

Lane 02 (`research/02-visual-style.md`) holds the evidence. This section is
the binding summary.

### 8.1 Screen and scaling

- The logical screen is **216 × 272**:
  - HUD band, y 0–15;
  - maze, y 16–255 (27×30 tiles at 8 px);
  - HUD band, y 256–271.
- The canvas backing store is `216·s × 272·s` **device** pixels, where `s` is the
  largest integer that fits the available box × `devicePixelRatio`. Its CSS size
  is that divided by DPR.
- The context is scaled by `s`, with `imageSmoothingEnabled = false`, and CSS
  `image-rendering: pixelated`.
- The page is letterboxed in the abyss colour `#081842`.
- Portrait-first. A portrait phone gets the screen at the top under an 8 px
  margin, with the touch deck centred in the room below it. A landscape phone
  gets the screen with the touch deck beside it.

### 8.2 Palette rules

- Every hex sits on the RGB555 lattice: each channel is a 5-bit value
  `c5` widened by bit replication, `(c5 << 3) | (c5 >> 2)`, the way the
  handheld's own colours convert. It is not `round(c5·255/31)`, which
  lands one step off for some values (`src/render/palette.ts`).
- Sprites use at most 3 visible colours plus transparent. The ink outline is
  `#181039`, never pure black. Tidbit is the exception the handheld allows:
  each part of her picks its own 3-colour palette sharing the ink — the tabby
  body, the fish tail and a blush (pink nose and inner ears, white eye shine)
  (D24).
- Flat fills only: no alpha, gradients or rotation.
- Fades step through 4 palette levels.
- `src/render/palette.ts` is the only file that spells a hex. A test checks the
  lattice and the per-sprite colour counts.
- Base palettes are lane 02 §3.2, with these changes:
  - **Zones.** The wall and water sets per zone:
    - **Shallows**: coral walls `#ffc6a5 #ef6b7b #ad3973 #4a1042` on water
      `#08215a #103984 #296bbd #081842`.
    - **Kelp Forest**: kelp walls `#c6ef94 #52c66b #21845a #083939` on the same
      water.
    - **Shipwreck**: sand and hull walls `#ffefbd #efc67b #b58c52 #5a3929` on
      water `#082152 #10397b #2963b5 #081839`.
    - **Trench**: teal walls `#5ad6c6 #29948c #105a5a #082929` on water
      `#081039 #102163 #21529c #080829`.
  - **Sharks.** Jag is rust `#c66339` with light `#ffdebd`. Nub is green
    `#84c673` with light `#e7ffce` (the brief §2 swap).
  - **Dazed.** Ink `#181039`, seafoam base `#9cdec6`, light `#f7fff7`, and spiral
    eyes. In the warning, alternate with the shark's own palette (D19). This is
    not periwinkle to white.
  - **Catnip.** `#4ade73` and `#d6ffce`, blinking every 12 frames.

### 8.3 Sprites (all code-drawn: rows of characters through a legend)

| Thing | Size | Frames |
|---|---|---|
| Tidbit | 16×16 with a 12×12 body, centred on her tile centre | right, up and down × 2 (swim: tail up or down, mouth open or shut). Left mirrors right. 6 faint frames (belly-up, spin, three bubbles pop). 2 cheer frames |
| Tidbit mascot | 50×44, title and story art (D24): front-facing, big eyes, pink nose, "w" mouth, a scaled tail curling to a forked fluke | 2 (fluke flick) |
| Each shark | 16×16, silhouettes per brief §2, **always in side profile** (D21) | right × 2, left mirrored. Swimming up or down keeps the profile, facing the cat's side (a dazed shark faces away), tilted nose-up or nose-down; level in the den. Fin-flick: a 1-frame fin tilt |
| Dazed | the shark's profile in the dazed palette with spiral eyes, tilted like the shark | 2 (wobble) |
| Returning | a 10×10 cluster of 4 bubbles carrying a small fin in the shark's colour (no eyes) | 2 |
| Crumb | 2×2 cream krill at the tile centre with a 1-px pink tail | 1 (a glint on every 4th row optional) |
| Catnip | 10×10 leafy sprig (three pointed leaves, lit veins), a pixel up and left of its tile | 2 (blink) |
| Bubble treasure | a 16×16 bubble with the 10-px treasure inside | 1 per kind, plus a 2-frame wobble |
| Ink cloud | checkerboard dither of ink over each covered tile (no alpha) | 2 (shimmer) |
| Current | 2-px chevrons in the lane, drifting 1 px every 8 frames in the flow direction | animated by offset |
| Walls | 8×8 tiles autotiled from the wall mask, inset 2 px from the lane so lanes read 12 px wide, with a 1-px ink outline and a highlight/shade edge. Inside, a mostly flat mid-tone with sparse, deliberate detail (D22): coral polyp beads and branching sprigs, broad kelp blades, long hull planks, trench cobbles | static, painted once per maze and zone |
| Water | calm lane water: about one tile in four carries one 2-px mid-blue tick (one in sixteen a caustic glint), shifted 1 px every 20 frames over an 8-step ping-pong (lane 02 §2 row 1, D22) | animated by offset |
| Den | a dark cave (D23): abyss fill, a 1-px lane-blue rim inside its walls, a low pebble bank along its floor | static |
| Den door | a 2-px horizontal bar in UI teal | 1 |
| Lives, ink, bonus icons | 8×8 | 1 |

### 8.4 HUD

- **Top band.** Row 0 has `SCORE` at the left and `HI` at the right, in label
  teal. Row 1 has the two values in score gold, right-aligned.
- **Bottom band.**
  - Lives as cat heads (at most 4 shown) at the left, then the ink icon (grey
    when spent).
  - In the centre, `L` and the level, or a `PWR` bar while a daze runs (green,
    then gold at 50%, then coral at 20%).
  - The last 6 bubble-treasure kinds collected, at the right.

### 8.5 Text, text boxes and menus

- **Font.** Our own 5×7 glyphs in 8×8 cells (lane 02 §5.3). It covers A–Z, 0–9,
  the punctuation `!?.,'-:/%×`, and `♥ ★ ▶ ▼ ◀`. A test checks that every
  character used in `content/`, menus and `NAME_GRID` has a glyph.
- **Text box** (lane 02 §2 row 5).
  - A paper fill `#fff7de`.
  - A three-step border: `#101039`, then `#5a73b5`, then `#b5c6ef`.
  - Two lines of up to 24 characters, with a blank row between them.
  - The typewriter shows 1 character every 2 ticks. A shows the rest at once,
    or advances.
  - A bobbing 3×3 bubble marks "more".
- **Menus.** A text box with one item per row. The fish cursor (7×5) bobs 1 px
  every 30 frames. Adjustable values show `◀ value ▶`.

### 8.6 Effects and transitions

- **Effects** (`Effect` in `scene.ts`), spawned by the runner from events and
  aged once per tick:
  - `points`: a popup that rises 1 px every 2 ticks for 45 ticks.
  - `bubbles`: a burst when a shark is eaten.
  - `splash`: on catnip.
  - `inkPuff`: on ink.
  - `emote` (lane 02 §2 row 8):
    - "!" over every active shark for 30 ticks when a hunt wave starts;
    - "?" when patrol starts;
    - "♥" over the cat on a treasure.
- **Transitions** (lane 02 §2 row 7):
  - `bubbles`: a rising curtain of bubbles from title to game;
  - `wipe`: the tide wipe into a level;
  - `flash`: palette steps at a level clear.

  Each runs 24–36 ticks over the tile grid, with no alpha.
- **Level clear.** The walls alternate between the zone palette and white 4
  times over 2 s.

### 8.7 Reduced effects

When `reduceEffects` is on (`AUTO` follows `prefers-reduced-motion`):

- there are no flashes;
- the level clear does a single palette step;
- daze warning swaps happen every 30 frames;
- there is no screen shake (there is none anyway);
- transitions become a 4-step palette fade: every colour on screen steps
  toward the abyss together, snapped to the lattice (no dither);
- the text box shows its text at once.

Normal blink rates stay ≤ 3 Hz (WCAG 2.3.1): catnip and daze-warning swaps are
every 12 frames.

### 8.8 Sound

Lane 03 §1 has the recipes.

- **Voices.** Two pulses (12.5/25/50/75% duty via `PeriodicWave`), a 32-step
  wave voice and LFSR noise (7- and 15-bit buffers).
- **Effects** (one per event kind per tick, loudest wins):

  | Effect | Plays on |
  |---|---|
  | munch A/B (alternating bloops) | `crumbEaten` |
  | catnip arpeggio | `catnipEaten` |
  | flee throb | while dazed |
  | flee throb at double rate | in the warning |
  | rising gulp by chain step | `sharkEaten` |
  | sweep fanfare | `sweep` |
  | faint glide | `faint` |
  | level start | `levelStarted` |
  | level clear run | `levelCleared` |
  | extra-life trill | `extraLife` |
  | treasure chime | `bonusEaten` |
  | ink whoosh (noise sweep) | `inkReleased` |
  | short sting | `frenzy` |
  | low "bloop" | `waveChanged` to hunt |

- **Ambience.** A sonar ping whose interval runs from 1,200 ms down to 450 ms as
  crumbs fall. The flee loop replaces it while dazed.
- **Music** (original, step-sequenced, lane 03 §1.4):
  - `title`: a 16-bar Dorian sea-shanty loop.
  - `reef`: a sparse bass-and-pad loop mixed low under play.
  - `gameOver`: a 3-second sting.
  - `highScore`: a short loop under name entry.
- **Unlock.** Audio unlocks on the first key or tap. If the context is not
  `running` (suspended, interrupted), nothing plays and there is a recovery
  path. The iOS silent switch is respected (D16).

---

## 9. Controls

| Action | Keyboard | Gamepad (standard) | Touch |
|---|---|---|---|
| Move / menu | Arrows, WASD | D-pad, left stick (0.5, with hysteresis) | D-pad on the deck, or a swipe on the screen |
| A (confirm, ink) | Space, X, J | A (0) | A button |
| B (back, skip) | Z, K, Backspace | B (1) | B button |
| START (pause, start) | Enter, Escape, P | Start (9) | START button |

- **Keys.** Bound by `KeyboardEvent.code`. Listeners are on `window`, and
  `preventDefault` is called on game keys. A sub-tick tap is latched, so it is
  never lost.
- **Held direction.** The most recently pressed direction that is still held
  wins. Releasing it falls back to the previously held one.
- **The touch deck.** It shows only on coarse pointers, below the screen in
  portrait and beside it in landscape:
  - a 4-way D-pad that a finger can slide across;
  - A, B and START.

  In SWIPE mode the D-pad hides. A swipe on the screen of 10 px or more fires on
  `pointermove`, without waiting for lift, then re-anchors. The finger held down
  holds the direction.
- **Browser hygiene.**
  - `touch-action: none` on the game surface only, and
    `overscroll-behavior: none`.
  - A non-passive `touchmove` guard on the game surface.
  - No double-tap zoom on the deck.
  - Haptics: `navigator.vibrate(30)` on a catch and 15 on a shark eaten, where
    supported and enabled.

## 10. Efficiency plan

- **Rendering.**
  - The maze layer (walls plus the static water base) is painted once per maze
    and zone into an offscreen canvas.
  - Each frame blits it, then the animated water ticks, the food, the effects,
    about 8 sprites and the HUD.
  - Sprites come from a lazily built atlas keyed by
    `kind|palette|dir|frame`.
- **The simulation.**
  - `step` copies `food` only on ticks that eat.
  - Everything else is small objects.
  - A tick is budgeted at < 0.05 ms, checked by a perf test over 3,600 ticks.
- **Audio.** Nodes are disconnected on `onended`. The sequencer schedules 100 ms
  ahead from a 25 ms timer, and it only runs while music plays.
- **Hosting.** Every route is static. The build output must list no dynamic
  route and no function, which the e2e preflight checks.

## 11. Testing

- **Engine (Vitest + fast-check).**
  - A fixture test per rule in §3, built on small ASCII fixtures through
    `parseMaze`.
  - Properties over random input logs on every content maze:
    - no actor centre is ever inside a wall;
    - food only decreases;
    - score only increases;
    - a shark never reverses except on a forced reversal;
    - a shark never turns mid-tile;
    - head-on catches are detected at every phase offset;
    - `step` never mutates its input.
  - Determinism: the same seed and inputs give the same hash. A golden replay
    pins one scripted level's final hash.
  - The perf budget.
  - **Winnability.** For each maze and each of 5 committed seeds, the autopilot
    clears level 1 in at least 3 of the 5 runs.
- **Content.** Every maze parses with no validator issues. Every text line fits
  its box. Every character has a glyph.
- **Render.**
  - The atlas has a painter for every sprite kind.
  - Every palette hex is on the lattice.
  - Per-sprite colour counts are ≤ 3.
  - `hitTest` agrees with the drawn layout for every menu.
  - `renderFrame` draws every scene kind against a recording fake context
    without throwing.
- **Audio.** On a mock context:
  - every event maps to the intended recipe;
  - nodes are disconnected on end;
  - nothing plays while locked;
  - volumes clamp;
  - `songEvents` expands patterns exactly.
- **Game and input.**
  - The scene machine walks every edge of §7.
  - The runner drives the engine, audio, effects and renderer every tick, and
    pauses on blur.
  - Keyboard latching and the held stack.
  - The gamepad deadzone and hysteresis.
  - Swipe classification.
  - The adapters survive missing or corrupt storage.
- **E2E (Playwright, desktop-chrome + mobile-chrome, production build on
  :3501).** The specs drive `window.__catfishDebug` (`scene()`, `state()`,
  `pause()`, `step(n)`, `resume()`, `setAutopilot()`, `cheat.*`). They cover:
  - boot to title to new game to play;
  - the cat moving under real key presses;
  - eating catnip, then a shark;
  - a death that costs a life;
  - a level clear that reaches the next zone card;
  - pause on blur;
  - game over to name entry to a high score that survives a reload;
  - options that persist;
  - the touch D-pad moving the cat on mobile;
  - a `CAPTURE=1` screenshot spec writing `docs/screenshots/*.png`.
- **Playthroughs.** A human-style session is played through the real UI in
  Chrome (keyboard and touch emulation), recorded in the README's "verified"
  section.

## 12. Work-stream decomposition

S0 (contracts, scaffold, `parseMaze`, `prng`) is done by the lead before any
slice starts. The slices then build in parallel worktrees and land on `main`
one at a time:

| Slice | Owns | Model | Depends on |
|---|---|---|---|
| **S1 Engine rules** | `src/engine/**` except `types.ts`, `index.ts`, `maze.ts`, `prng.ts`, `validate.ts` | opus | S0 |
| **S2 Mazes & text** | `src/engine/validate.ts`, `src/content/**` | sonnet | S0 |
| **S3 Renderer & art** | `src/render/**`, `src/app/gallery/**` | opus | S0 |
| **S4 Audio** | `src/audio/**` | sonnet | S0 |
| **S5 Shell** | `src/game/**`, `src/input/**`, `src/adapters/**`, `src/components/**`, `src/app/**` (not gallery), `src/test-support/**` | sonnet | S0 |
| **S6 Integration** | e2e, screenshots, docs, playthroughs, fixes | lead | S1–S5 |

## 13. Out of scope

Everything in §2 "Out". Also:

- multiple save slots;
- continues;
- a two-player mode;
- a level select (levels are a run);
- localisation (the font is A–Z).
