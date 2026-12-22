# Catfish Caper — Decision Log

Every choice this spec makes, with the reasoning and the evidence file it
rests on. Entries are numbered in order and are never renumbered or reused.

---

## D1 — An original maze-chase, not a rebuild of the 1980 arcade game

**Decision.** This folder breaks the repository's habit of rebuilding a named
product. Catfish Caper keeps the maze-chase genre's mechanics: dots, a power
item that makes the chasers edible, target-tile chasers, scatter and chase
waves, a den, wrap tunnels, bonus items and chain scoring. Everything that
expresses them is ours, including the name, the cast, the mazes, the art, the
sounds, the tuning numbers and the way the role reversal and the trip home
look.

**Why.** The request was "Pac-Man but ocean themed", with a different hero and
different chasers, so a cast swap on the arcade game was never on the table. In
*Atari v. North American Philips* the court treated the maze, the dots, the
scoring table and the tunnels as standard devices. It held that the characters,
the audio and the concrete visual presentation are protected expression, and it
counted the depiction of the role reversal and the regeneration as copied
(`research/01-maze-chase-mechanics.md` §0). The do-not-copy table in that
section is binding here.

**Consequence.**
- The root README describes this one as an original game in the genre, not a
  rebuild.
- The four sharks' targeting rules are archetypes with our own offsets (3
  ahead, not 4; a 1.25× reflection, not a doubled vector; a 6-tile shy radius,
  not 8).
- The colour-to-personality order differs from the arcade's.
- The frightened state is seafoam with spiral eyes (D19). An eaten shark goes
  home as bubbles, with no eyes.

---

## D2 — The handheld-RPG look comes from palette rules, not the handheld's screen size

**Decision.** The logical screen is 216×272: a 27×30-tile maze at 8 px, plus
two 16 px HUD bands. The early-2000s handheld feel comes from the rules in
SPEC §8.2:
- RGB555 colours;
- 3 colours per sprite plus transparent;
- a dark-violet ink outline;
- flat fills;
- 2-frame animation;
- palette-stepped fades;
- the typewriter text box.

**Why.** Lane 02 proposed a 160×200 canvas with a 19×21 maze. Lane 01 showed
why that is too small. A pitch-3 lattice needs a width of 6m + 3 to have a
centre column, and the 21-column option leaves too few junctions for four
chasers to flank. That makes the game easy and samey
(`research/04-research-brief.md` §4). The look survives the larger canvas
because it lives in the palette and the sprite rules, not the pixel count.

**Consequence.** Sprites are 16×16 on an 8 px grid, as in the arcade genre
generally, and wall art is inset 2 px so lanes read 12 px wide. A 3× DPR
phone still gets an integer scale of 5.

---

## D3 — Positions are integers in 1/480-tile units

**Decision.** An actor's centre is an integer number of units, 480 to a tile.
Speeds are percentages of 64 units per tick, and the remainder carries in
hundredths.

**Why.** Whether an actor has reached a tile centre decides every turn, and a
float that is 1e-15 short of the centre turns one tick late. 480 divides by
every fraction the rules use. Integers also make `hashState` exact and the
golden replay portable. Fixed point (super-smash's Q12) would be overkill:
there is no netplay here (`research/00-repo-conventions.md` §3.2).

---

## D4 — Target-tile steering for the four sharks; BFS only for the trip home

**Decision.** Active sharks pick, one tile ahead, the non-reversing exit
nearest their target tile. Returning sharks follow a precomputed BFS
distance field to the doorstep.

**Why.** On a maze full of cycles, one optimal BFS pursuer cannot force a
catch, and four of them converge into a conga line that removes the pincer.
They also read as psychic rather than as personalities. The greedy target rule
is learnable, varied and cheap (`research/01-maze-chase-mechanics.md` §2.8).
The trip home is the one case where a true route matters.

---

## D5 — Our own tuning table, in one file

**Decision.** Every speed, duration, wave length, release threshold and score
in SPEC §3.11 is lane 01's proposal (§5), not the arcade's Table A.1. All of
them live in `src/engine/tuning.ts`.

**Why.** The arcade's tables are expression we should not copy (D1), and
one file makes a playtest retune a one-line change.

---

## D6 — Daze never disappears; it bottoms out at 1 s

**Decision.** Daze shrinks from 7 s at level 1 to a floor of 1 s from level 17.

**Why.** Removing the power item at high levels removes the genre's central
reversal. That fits a quarter-eating arcade cabinet, not a short web session
(`research/01-maze-chase-mechanics.md` §2.4).

---

## D7 — The wave schedule loops instead of ending in "hunt forever"

**Decision.** After its fixed opening, the schedule alternates 40 s hunt and
2 s patrol forever.

**Why.** Pressure and relief is the pacing device. Its designer described the
aim as building toward the edge of giving up, then relenting
(`research/01-maze-chase-mechanics.md` §2.3). A permanent hunt deletes the
relief and the reversal telegraph with it.

---

## D8 — v1 ocean mechanics: currents, ink, bubble treasure

**Decision.** Ship lane 01's ideas 1–3. Defer tides and the scent-trail shark.

**Why.**
- Currents are a per-tile multiplier that turns every flowing corridor into a
  route choice.
- Ink reuses the daze logic and gives the cat a skill tool.
- The drifting treasure breaks memorised routes.
- Tides would double every validator check, and the scent shark needs a fifth
  AI and a stamp layer.

Both deferred ideas are separable later (`research/01-maze-chase-mechanics.md`
§3.4).

---

## D9 — High scores stay in the browser; there is no server

**Decision.** Settings and the top ten live in `localStorage`, and there is no
API route.

**Why.**
- A global board needs a function and a database, and it invites cheating that
  a client-only game cannot stop.
- Zero functions is the cheapest and sturdiest shape on Vercel Hobby
  (`research/03-audio-and-tech.md` §5).
- The siblings that have databases (Risk, island-empire) need them for
  multiplayer or sharing, which this game does not have.

---

## D10 — The default `next build`, with every route static, not `output: "export"`

**Decision.** Keep the house build and `next start` for e2e. Every route
prerenders as static, and the build log is checked for "○ (Static)" only.

**Why.** Lane 03 preferred a static export because the build fails if a server
feature creeps in. But `next start` does not serve an export, so the e2e suite
would need a new static-server dependency, and the siblings' Playwright config
would no longer carry over (`research/00-repo-conventions.md` §0.1). An
all-static default build also invokes no functions on Vercel, and the preflight
check keeps it that way.

---

## D11 — Every screen is drawn on the canvas, menus included

**Decision.** Title, menus, text boxes, name entry, high scores and the Field
Guide are canvas scenes in the bitmap font. The DOM holds only the canvas, the
touch deck and a visually hidden `aria-live` region.

**Why.** The requested look is the handheld RPG's text box and fish cursor, and
DOM menus in a web font would break it at the first glance. Drawing them costs a
`hitTest` function, which the renderer already knows the layout for. Keyboard
and gamepad navigation are needed either way.

**Consequence.** E2E asserts scenes through the debug handle, not through DOM
selectors. Accessibility rests on the announcer region and full keyboard
operability.

---

## D12 — Touch defaults to an on-screen D-pad; swipe is an option

**Decision.** On coarse pointers a deck under the screen carries a slideable
D-pad plus A, B and START. SWIPE mode hides the D-pad and reads swipes on the
screen itself, firing on move rather than on lift.

**Why.** Lane 03 §3.4 found only anecdotal evidence either way. A visible D-pad
is discoverable, matches the handheld framing, and holds a direction while
pressed, which pre-turns need. Swipe fans keep their option.

---

## D13 — A 0.4 s turn buffer and a 0.2-tile cornering window

**Decision.** A requested turn stays buffered for 24 ticks. A perpendicular
turn is taken within 96 units of the tile centre, before or after it, with a
diagonal correction back onto the lane.

**Why.** Lane 01 §1.2 recommends about 200 ms for keys. A held key or D-pad
refreshes the buffer every tick anyway, so the longer window only matters for
swipes, which are lifted early and need it. The window and the diagonal
correction are the genre's "cornering", the main reason maze-chasers feel
responsive.

---

## D14 — Four hand-authored mazes against a strict validator, no generator

**Decision.** The four mazes are ASCII files. `validateMaze` checks lane 01's
hard rules plus "no bridges", and a test runs it over every maze.

**Why.** Lane 01 proposed a lattice generator with committed seeds. Four mazes
are few enough to design by hand, a hand design can give each zone a
recognisable shape, and the validator gives the same guarantees. A generator
would only pay off with endless unique mazes, which is out of scope.

---

## D15 — Deterministic sharks, seeded randomness only when dazed or blind

**Decision.** Steering is a pure function of the state. Only daze and ink
turns, and the treasure's drift, draw from the seeded PRNG in the state.

**Why.** Learnable patterns are part of the genre's skill ceiling.
Determinism lets a seed and an input log reproduce any bug, and it makes the
autopilot winnability tests stable (`research/03-audio-and-tech.md` §2.3).

---

## D16 — Respect the iOS silent switch

**Decision.** Do not set `navigator.audioSession.type = "playback"`.

**Why.** A player with the switch on expects silence. The API is also
experimental (`research/03-audio-and-tech.md` §1.6).

---

## D17 — Game speed instead of difficulty modes

**Decision.** OPTIONS offers SPEED 100/85/70%, which scales the runner's clock.
There is one rule set.

**Why.** Slowing time keeps every relationship in the tuning table intact,
because every actor slows equally. It is the accessibility affordance lane 03
§7 recommends, and it needs no second tuning table.

---

## D18 — A second catnip restarts the daze and resets the chain

**Decision.** Eating catnip while a daze runs sets the timer back to the full
length and the chain to zero.

**Why.** Lane 01 suggested adding 1 s instead, but that makes a second sprig
nearly worthless and teaches players to avoid power items. A restart is the
genre's expectation and keeps every sprig worth eating.

---

## D19 — Dazed sharks are seafoam with spiral eyes, and their warning flashes back to their own colour

**Decision.** This replaces lane 02's periwinkle-to-white flash.

**Why.** Periwinkle flashing white sits too close to the arcade's
blue-to-white frightened ghosts (D1). Flashing back to the shark's own colour
also *means* something: it is "coming to". The spiral eyes keep the state
readable without relying on hue.

---

## D20 — Commits go straight to `main`; slices build in worktrees and land one at a time

**Decision.** S1–S5 each build on their own worktree branch off `main`. Only
the lead merges each finished slice onto `main`, one at a time, as one commit
per slice. No PR is opened.

**Why.** The repository's convention is that hobby work lands on `main`
directly (no branches, no PRs). Parallel slices still need isolation from one
another, so the branches are temporary and invisible in the final history.

---

## D21 — Sharks are always drawn in side profile

**Decision.** Every shark sprite is a side view facing right or left. A shark
swimming up or down keeps its profile: it faces the cat's side of the maze (a
dazed shark faces away, fleeing) and its profile is tilted nose-up or
nose-down by shearing the map a pixel every five columns. In the den it
faces the cat, level. The renderer derives the pose from the tick's state
alone (`sharkPose` in `play.ts`); the engine is unchanged. The top-down and
head-on views are gone from play, the den, the title, the story, the Field
Guide, the text-box portraits and the gallery. Mallet's profile shows the
hammer three-quarters, as an upright bar at the front with a white-rimmed eye
at each tip; Nub became a small plump shark with a blunt round snout, a tall
bean eye, a smile, two rounded fins, barbels and an upturned tail.

**Why.** At 16×16 the views from above read as aeroplanes and the head-on
views as frogs and bugs; the profiles were the only views that read as
sharks, and the silhouette is what tells the four apart. Facing the cat keeps
a vertical shark looking like it is hunting her, and a pose derived from state
keeps the renderer pure (the same state always draws the same frame).

---

## D22 — Calm walls and water, so the sprites and the food read first

**Decision.** Wall interiors are a mostly flat mid-tone inside the outline,
lit rim and shaded lip, with sparse deliberate details: coral gets a polyp
bead (a lit pixel over a shaded one) on a loose grid and, on deep blocks, an
occasional branching sprig; kelp gets broad blades with a lit edge in
segments; the wreck gets long planks with butt joints far apart. Lane water is
flat, with a 2-px tick in about one tile in four. The krill is a cream 2×2
with a pink tail; the catnip is a 10×10 leafy sprig.

**Why.** The first coral texture was dense random knobs and read as brick
or static, and the caustic ticks sat beside the crumbs and competed with
them. Handheld mazes of the era keep the background quiet so the actors pop.

---

## D23 — The den is a cave with a rim and a pebble floor

**Decision.** Inside its walls the den is abyss-dark with a 1-px rim in the
lane blue and a low bank of pebbles along its floor.

**Why.** A flat dark box read as a hole in the screen, and the sharks
waiting in it had nothing to sit on.

---

## D24 — A dedicated title mascot, and a third palette for Tidbit's face

**Decision.** The title and the first story page show a 50×44 mascot drawn
for the purpose, not a scale-up of the 16×16 sprite: a round front-on head
with cheeks wider than the jaw, big eyes with a white shine, a pink nose over
a small "w" mouth, three tabby stripes on the forehead, ears pink inside,
whiskers past the outline, cream paws, and a scaled teal tail that curls to
one side into a forked fluke, which flicks now and then. The 16×16 frames,
the faint and cheer frames and the life icon follow the same face. Tidbit
now picks from three 3-colour palettes sharing the ink — the tabby body, the
fish tail and a blush (pink and white) — where she had two.

**Why.** The 3× scale-up of the old front sprite had an open dark mouth and
stick whiskers and read as a screaming fox. A pink nose and eye shine are
what make a cartoon cat face cute at this size, and the handheld lets each
part of a sprite pick its own palette, as Tidbit's body and tail already did.

---

## D25 — Each attract demo in a session plays a different game

**Decision.** The first attract demo is the fixed-seed level 1 game. Each
later one starts the next zone's first maze (levels 1, 3, 5, 7, then round
again) on a seed stepped from the fixed one. The shell picks the seed and the
level (`attractGame` in `runner.ts`); the engine only ever sees a seed and a
maze, as for any game.

**Why.** An idle title that replays the identical game every 20 s looks
broken. Stepping from a fixed seed keeps every demo reproducible, and walking
the zones shows off all four looks.
