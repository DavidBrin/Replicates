# Catfish Caper

> **one mercat, four sharks, and not one asset file**

An original maze-chase for the browser. **Tidbit**, an orange tabby with a teal
fish tail, swims a coral maze eating krill while four sharks hunt her, and a
sprig of catnip turns the tables. The request was "Pac-Man but ocean themed:
sharks chase a cat with a fish tail, in a retro cartoon style like old
Pokémon". Every other folder in this repository rebuilds a named product. This
one deliberately does not: it keeps the maze-chase genre's mechanics and
invents everything that expresses them, including the name, the cast, the
mazes, the art, the sounds and the tuning numbers (D1). The look is an
early-2000s handheld RPG: three-colour sprites with an ink outline, a
typewriter text box, palette-step fades and synthesised chiptune. It plays with
a keyboard, a gamepad or a phone's touch screen: an endless run of levels
across four zones, an attract mode, an opening story, an eleven-page Field
Guide and a local top-ten table.

**Live: [catfish-caper-david.vercel.app](https://catfish-caper-david.vercel.app)**

| Title | Coral Cove, mid-daze | Midnight Drop |
|---|---|---|
| <img src="docs/screenshots/title.png" width="240" alt="Title screen: CATFISH CAPER in coral and cream block letters over deep-blue water, the Tidbit mascot (an orange tabby with a scaled teal fish tail) under the logo, a small Tidbit fleeing to the right with green Nub, rust Jag, violet Mallet and slate Gnash in a line behind her, PRESS START in gold, a school of krill over a sandy seabed with kelp, and AN ORIGINAL GAME · 2026 along the bottom"> | <img src="docs/screenshots/play.png" width="240" alt="The Shallows maze, Coral Cove, during a daze: coral-pink walls with sparse polyp detail around navy lanes of cream krill, current chevrons along the top corridor, Tidbit in the top lane, two seafoam dazed sharks, two eaten sharks heading home as bubble clusters, three catnip sprigs, and the PWR bar draining in the bottom band beside three cat-head lives and the ink icon"> | <img src="docs/screenshots/play-trench.png" width="240" alt="The Trench maze, Midnight Drop, at level 7: teal cobbled walls, all four sharks in their own colours, slate Gnash beside Tidbit in the top lane and violet Mallet, green Nub and rust Jag in the middle of the maze, current chevrons in the upper lanes, a catnip sprig on each side, the den near the bottom, and L 7 in the bottom band"> |

| Kelp Tangle | Sunken Sloop | On a phone |
|---|---|---|
| <img src="docs/screenshots/play-kelp.png" width="240" alt="The Kelp Forest maze, Kelp Tangle: green blade-textured walls, current chevrons running down both side lanes and beside the den, three seafoam dazed sharks, a bubble cluster swimming home, Tidbit at the bottom, and the PWR bar turned gold as the daze runs down"> | <img src="docs/screenshots/play-wreck.png" width="240" alt="The Shipwreck maze, Sunken Sloop: sand-coloured plank walls, a 200 points popup and a burst of bubbles at the top left where Tidbit has just eaten a shark, three dazed sharks elsewhere in the maze, and current chevrons along the right-hand lane and the bottom corridor"> | <img src="docs/screenshots/play-mobile.png" width="240" alt="The game on a Pixel 7 viewport in portrait: the Shallows maze at the top of the screen under the score bands, and the touch deck centred below it with a teal-rimmed D-pad with arrow arms, a teal B button, a coral A button and a START pill"> |

| The story | The Field Guide | Name entry |
|---|---|---|
| <img src="docs/screenshots/story.png" width="240" alt="The opening story: the Tidbit mascot floating over a seabed with kelp and pink rocks, and a cream text box reading FAR BELOW THE WAVES LIVES TIDBIT THE MERCAT."> | <img src="docs/screenshots/field-guide.png" width="240" alt="The Field Guide on page 7 of 11: Jag, the rust tiger shark with dark stripes, in side profile in a framed card, with left and right page arrows and the text box JAG, A TIGER SHARK. SLY AND STRIPY."> | <img src="docs/screenshots/name-entry.png" width="240" alt="Name entry after a game over: NEW HIGH SCORE! over 18420, the name CAJ typed so far, and a cream letter grid of A to Z, digits and symbols with the fish cursor on J and DEL and END in the last row"> |

**It is a maze-chase, not a copy of one.** The genre's mechanics stay: a maze
of dots, a power item that makes the chasers edible, chasers that steer at a
target tile, alternating scatter and chase waves, a den, wrap-around tunnels,
bonus items and chain scoring. The line follows the one on-point case, *Atari
v. North American Philips* (7th Cir. 1982), which treated the maze, the dots,
the scoring table and the tunnels as standard game devices and the characters,
the audio and the concrete visual presentation as protected expression
(`research/01-maze-chase-mechanics.md` §0). So the four mazes are original
layouts, the targeting offsets are our own (3 tiles ahead rather than 4, a
1.25× reflection rather than a doubled vector, a 6-tile shy radius rather than
8), the colour-to-personality order differs from the arcade's, a dazed shark is
seafoam with spiral eyes rather than blue flashing white (D19), and an eaten
shark swims home as a cluster of bubbles with no eyes. Every speed, duration and
score lives in one file, `src/engine/tuning.ts` (D5).

**The engine is a pure function over integers, and a golden replay pins it.**
`step(state, maze, input)` returns `{ state, events }` and never mutates its
input. A position is an integer count of `1/480`-tile units, because whether an
actor has reached a tile centre decides every turn and a float a hair short of
the centre turns a tick late (D3); speeds are percentages of 64 units a tick
with the remainder carried in hundredths. `layering.test.ts` reads
`src/engine` off disk and fails on `Math.random`, a clock, a browser global or
an import from another layer. The only randomness is a seeded mulberry32 word
in the state. A 32-bit FNV-1a `hashState` covers every field; the same seed and
inputs give the same hash at every one of 4,000 ticks, and the golden replay
pins one whole level: the autopilot clears level 1 of a fixture maze from seed
2 in `4657` ticks with a score of `6590` and a final hash of `1144592399`. A
perf test holds a tick under 0.05 ms on average over 3,600 ticks.

**Four sharks, four personalities, one rule.** Each shark decides one tile
ahead: at every junction it takes the exit nearest its target tile, never
reversing, ties broken up, left, down, right (D4). Personality is only the
target. **Gnash**, the great white, aims at Tidbit's tile. **Mallet**, the
hammerhead, aims 3 tiles ahead of her. **Jag**, the tiger shark, aims at
Gnash's tile reflected through hers and stretched 1.25×, so the two pincer.
**Nub**, the nurse shark, chases from more than 6 tiles away and turns back to
its corner when closer. Patrol and hunt waves alternate, each switch telegraphed
by a 0.25 s fin-flick before the sharks reverse, and the schedule ends in a
loop of 40 s hunt and 2 s patrol rather than "hunt forever" (D7). The daze
shrinks from 7 s at level 1 to a floor of 1 s, never to nothing (D6). The
sharks use breadth-first search for one thing only: an eaten shark's route
home.

**The ocean changes the routes.** Currents are fixed corridors where every
actor but a returning shark swims 25% faster with the flow and 25% slower
against it. Ink is one cloud per life (catnip refills it): it covers every lane
tile within two steps and leaves a shark inside it blind, slow and wandering
for 3 s, though a blind shark can still catch. The bonus is a bubble treasure
that appears at 30% and 70% of the krill eaten, drifts through the maze at 40%
speed and pops after 10 s (D8).

**Nothing in the repository is an image, font or sound file.** Every sprite is
rows of characters mapped through a legend and painted on first use into an
atlas; each uses at most three colours plus transparent over a dark-violet ink
outline, and every colour sits on the 15-bit RGB555 lattice. `palette.ts` is
the only file that spells a hex, and a test checks the lattice and the
per-sprite colour counts. The game's text is a 5×7 bitmap font defined in code,
and every screen, menus included, is drawn on the one canvas (D11). The sound is
four Game Boy style voices built from Web Audio nodes (two pulse waves at four
duty cycles, a 32-step wave table and LFSR noise) playing an effect for each game event
(SPEC §8.8), a sonar ping that quickens as the krill run out, and four original
step-sequenced tunes. The browser icons are a 16×16 Tidbit
face drawn the same way and rendered to PNG by `next/og` at build time. The only type not drawn by the game is the label on the
touch deck's buttons, which uses the system monospace face.

**Four hand-made mazes, held to eleven rules.** Each maze is 27×30 tiles of
ASCII in `src/content/mazes/`. `validateMaze` checks that every lane is
reachable, that there are no dead ends, no open 2×2 water and no bridges (every
corridor lies on a loop), left–right symmetry, one or two tunnel rows, an
enclosed den with one door, a cat start at least 12 tiles from the door, four
catnip sprigs one per quadrant, 190–260 krill, and currents that run along
their corridors in runs of at least three. A test runs it over every maze (D14),
and another has the autopilot clear level 1 of each shipped maze on at least
three of five committed seeds.

**Static hosting, zero functions.** There is no server and no database (D9).
Settings and the top ten live in `localStorage` under versioned keys; every
route prerenders static, and `src/app/staticRoutes.test.ts` fails on a route
handler, a dynamic segment or a server function, so the Vercel Hobby tier serves
the whole game from its CDN (D10).

Next.js 16 · a canvas renderer at a 216×272 logical screen with code-drawn pixel
art · synthesised chiptune · a pure integer engine with an enforced layering
rule · **681 unit and property tests** · 16 e2e runs across desktop and mobile
Chrome · no server, no database. Built from four parallel research lanes, then
five parallel build slices, then an integration pass, an art-direction round
and one Claude code review (no critical or high findings; three low ones, all
fixed).

## Index

| Path | What it is |
|---|---|
| [`SPEC.md`](SPEC.md) | The contract the code was built against: every rule with its number, the architecture, the screens, the visual design, the tests, the slices |
| [`DECISIONS.md`](DECISIONS.md) | D1–D25, each with its reasoning and the evidence file it rests on |
| [`research/04-research-brief.md`](research/04-research-brief.md) | The consolidated brief: read this before touching a rule |
| [`research/`](research) | Four lanes: repo conventions, maze-chase mechanics and the IP line, visual style and naming, audio and web tech |
| `src/engine/` | Types, maze parsing, the validator, movement, sharks, the den, the tick, the autopilot, the hash: pure TypeScript |
| `src/content/` | The four mazes as ASCII, and every line of text the game shows |
| `src/render/` | Palette, bitmap font, sprites, atlas, maze layer, scenes, effects and transitions, `renderFrame` and `hitTest` |
| `src/audio/` | Synth voices, effect recipes, the step sequencer and its songs, the lookahead scheduler, a mock Web Audio context |
| `src/game/` | The fixed-step runner, the scene machine, effects, the announcer, the debug handle |
| `src/input/` | Keyboard, gamepad and touch, merged into one intent per tick |
| `src/ports/`, `src/adapters/` | Settings and high scores, and their `localStorage` implementations |
| `src/components/`, `src/app/` | The React shell (canvas host, touch deck, announcer region) and the one page, plus the `/gallery` art page |
| [`e2e/`](e2e) | Playwright: keyboard journeys on desktop, the touch deck on a phone, and the screenshot capture |

## Quick start

```bash
pnpm install
pnpm run dev              # http://localhost:3500
pnpm run verify           # typecheck + lint + 681 unit tests
pnpm run test:e2e         # production build + Playwright on port 3501
pnpm run test:e2e:capture # rewrites docs/screenshots/*.png
```

The game runs with an empty environment. Settings and high scores live in the
browser's `localStorage` (`catfish-caper:settings:v1`, `catfish-caper:scores:v1`);
if storage is unavailable the game still runs and nothing persists.
`/gallery` is a static page, not linked from the game, that shows every sprite,
frame and palette at a large scale, the font, the four mazes and a sample frame
of each scene.

## The game

**Rules in one breath.** Eat every krill (10) and every catnip sprig (50) to
clear the maze. A shark that touches Tidbit costs a life. Catnip dazes every
shark for a few seconds: dazed sharks flee at random and slowly, and eating them
in one daze pays 100, 200, 400 and 800, plus 1,000 for all four. An eaten shark
swims home to the den, recovers and comes back out. A level clear pays 500 plus
100 per life left. You start with three lives and earn more at 10,000, 40,000
and every 40,000 after, up to five.

**Zones.** Four zones, one maze each, two levels per zone, cycling: the
Shallows (Coral Cove), the Kelp Forest (Kelp Tangle), the Shipwreck (Sunken
Sloop) and the Trench (Midnight Drop). Each zone has its own wall and water
palette. Difficulty comes from the tuning table, not new rules: the sharks
speed up, the daze shortens, the waves tighten, and the Hunter gets two stages
of frenzy as the last krill go.

**Fairness.** The cat restarts at least 12 tiles from the den door and the den
holds every shark for 1.5 s after a death. A shark fresh out of the den cannot
catch for 0.5 s. Sharks only turn at tile centres, so a heading never flips
mid-corridor except by a telegraphed reversal. The daze flashes the sharks back
to their own colours before it ends. A turn pressed early is held for 0.4 s
and taken within 0.2 of a tile of the junction centre, cutting the corner
diagonally (D13).

**Screens.** A title with an attract mode the autopilot plays after 20 s idle
(each demo in a session starts a different zone, D25); a main menu; a 4–6 page
opening story on the first new game; an eleven-page Field Guide; options; a
zone card before each level; pause; name entry when a score qualifies; and a
top-ten table. Options are SFX and MUSIC volume (0–10), TOUCH (D-pad or swipe),
EFFECTS (auto, full or less), SPEED (100%, 85% or 70%, D17), VIBRATE, and RESET
SCORES; every change saves at once. With reduced effects (AUTO follows
`prefers-reduced-motion`) there are no flashes and transitions become a
four-step palette fade.

## Controls

| Action | Keyboard | Gamepad (standard mapping) | Touch |
|---|---|---|---|
| Swim / move in a menu | arrows or `WASD` | D-pad or left stick | the deck's D-pad, or a swipe on the screen in SWIPE mode |
| A: confirm, release ink | `Space`, `X`, `J` | A | A |
| B: back, skip | `Z`, `K`, `Backspace` | B | B |
| START: pause, start | `Enter`, `Esc`, `P` | Start | START |

Keys are bound by physical position (`KeyboardEvent.code`), and a tap shorter
than a tick is latched so it is never lost. The touch deck shows only on a
coarse pointer, under the screen in portrait and beside it in landscape (D12).
A tap on a menu row selects it. Losing focus pauses the game, and it waits for
you rather than resuming on its own.

## Architecture

```
src/engine      pure: types, maze, validate, prng, tuning, movement, sharks, den, step, autopilot, hash
   ↑ step(state, maze, input) → { state, events }
src/content     the four mazes (ASCII) and all text
src/render      palette, font, sprites, atlas, maze layer, scenes, effects, transitions → renderFrame / hitTest
src/audio       synth voices, sfx recipes, sequencer + songs, scheduler → createAudio
src/game        runner (fixed-step loop), scene machine, effects, announcer, debug handle
src/input       keyboard, gamepad, touch (D-pad + swipe) → one merged intent per tick
src/ports       Settings, HighScores (interfaces + defaults)
src/adapters    localStorage implementations of the ports
src/components  the React shell: canvas host, touch deck, announcer region
src/app         layout, the one page, icon and manifest, the gallery (all static)
```

The runner steps the engine at a fixed 60 Hz from an accumulator, clamps
catch-up at five ticks, scales elapsed time by the speed option, and paints by
interpolating between the last two states. The engine's events, never its
state, drive the sound, the effects, the `aria-live` announcer and the scene
machine. The engine types and API, the scene contract, the render and audio
entry points and the ports were written as published contracts before any
slice started (SPEC §4.1), so five slices could build against them in parallel.
Game state never enters React: React renders the canvas host, the touch deck
and the announcer region, and nothing else.

### The debug handle

A build made with `NEXT_PUBLIC_CATFISH_DEBUG=1` installs `window.__catfishDebug`,
which the Playwright suite drives; `playwright.config.ts` sets the flag for the
e2e build and nothing else does, and there is no `?debug=1` or
development-mode escape hatch (`src/game/debugFlag.ts`). It reads with
accessors rather than per-frame snapshots: `scene()`, `state()`, `maze()`,
`settings()`, `ticks()`; `pause()`, `step(n)` and `resume()` stop the clock and
crank ticks by hand, so a spec can hold a key for exactly N ticks however
loaded the machine is; `setAutopilot(on)` and `tap(x, y)`; and `cheat.*`
(`setLives`, `setScore`, `clearFood`, `placeCat`, `placeShark`, `daze`) sets up
a situation without playing to it.

## Deploying

The project is its own Vercel project, `catfish-caper-david`, on the free Hobby
tier, deployed by hand from this directory. The first time, link the folder
(it writes the gitignored `.vercel/project.json`); after that one command
deploys:

```bash
npx vercel link               # once: create or pick catfish-caper-david
npx vercel deploy --prod --yes
```

Run both from `catfish-caper/`, never from the repository root, which is linked
elsewhere. There is no `vercel.json`, no environment variable and no database:
Vercel detects Next.js and pnpm from the lockfile, and every route is static.
The live URL goes at the top of this file once the first deploy has run.

## What is verified, and what is not

- **Verified by unit and property tests (681, run with `pnpm run test`).** Every
  rule in SPEC §3 has a fixture test on a small ASCII maze. `fast-check`
  properties over random input logs check that no actor centre enters a wall,
  that food only falls and score only rises, that a shark never reverses
  unforced or turns mid-tile, that head-on catches are caught at every phase
  offset, and that `step` never mutates its input. Determinism, the golden
  replay, the perf budget, the engine layering rule and the static-routes rule
  are tests. All four shipped mazes pass the validator, and the autopilot clears
  level 1 of each on at least three of five seeds. The renderer draws every
  scene against a recording fake context, `hitTest` agrees with the drawn menu
  layouts, and every character the game uses has a glyph. The audio layer is
  tested against a mock Web Audio context: each event maps to its recipe, nodes
  are disconnected when they end, nothing plays while locked, and volumes clamp.
  The adapters survive missing and corrupt storage.
- **Verified end to end (Playwright on a production build).** 16 passing runs:
  twelve keyboard journeys on `desktop-chrome` (boot to a game, swimming under
  real key presses, a buffered corner, a sub-tick tap, catnip then eating a
  shark, a death that costs a life, a level clear that reaches the next zone
  card, pause on blur that does not resume by itself, game over to a high score
  that survives a reload, options that persist, the Field Guide by keys and by
  taps, and the attract demo) and four touch runs on `mobile-chrome`, a Pixel 7
  viewport (the D-pad turning the cat, canvas taps on the menu, a swipe turning
  the cat, and SWIPE mode hiding the D-pad). The other runs are skipped by
  design: each journey runs on one project only, and the screenshot spec runs
  only with `CAPTURE=1`.
- **Played, not asserted.** During integration, scripted browser playthroughs
  drove the real UI through the title, menu and story into play with real key
  presses and then the autopilot, on a desktop viewport and on a Pixel 7
  viewport, watching for console errors. Every screenshot above is captured
  from the running build by `e2e/screenshots.spec.ts`.
- **Not verified.** No human has listened to the sound yet: the effects and the
  four tunes are tested only as Web Audio graphs on a mock context, so their
  mix, levels and musicality are unchecked. The game has not been played on a
  real phone, only in Chrome's Pixel 7 emulation, so iOS Safari audio unlock,
  the silent switch (D16), haptics and the landscape deck layout are untested on
  hardware. Gamepad input is unit-tested against a faked `getGamepads()`; no
  e2e test drives a pad. The tuning table is a set of proposals (D5), and the
  balance past the first few levels is a judgment, not a measurement.

## Known gaps

Deliberately out of scope, each for a stated reason in `DECISIONS.md`: an
online leaderboard or any server (D9), tides and a scent-trail shark (D8), a
maze generator or editor (D14), skins, a service worker, an orientation lock,
and forcing audio past the iOS silent switch (D16). Also absent: save slots,
continues, two players, a level select and localisation (the font is A–Z). High
scores live in one browser and are not synced anywhere.

## How it was built

Four research lanes ran in parallel (repo conventions, maze-chase mechanics and
the IP line, the handheld visual style and the name, audio and web tech), and
`research/04-research-brief.md` reconciled them; where two lanes disagreed, as
on the screen size, `DECISIONS.md` records the resolution (D2). The spec and the
decision log came next, with the published contracts committed as code. Five
build slices then worked in parallel git worktrees (engine rules; mazes and
text; renderer and art; audio; the shell and input) and landed on `main` one at
a time (D20). Integration wrote the e2e suite, ran the playthroughs and captured
the screenshots; an art-direction round followed (side-profile sharks, a new
Tidbit face and title mascot, calmer walls, a cave den, a living title and
story: D21–D25). One Claude code-review pass over the finished game found no
critical or high issues and three low ones, which were fixed.

## What this is

An original, non-commercial portfolio game in the maze-chase genre, built from
research alone. **PAC-MAN is a trademark of Bandai Namco Entertainment, and
Pokémon is a trademark of Nintendo, Creatures and Game Freak**; this project is
affiliated with none of them and contains no character, maze, sprite, sound,
palette or font from their games. The `research/` folder is the argument for
every choice; where the evidence ran out, `DECISIONS.md` says so.
