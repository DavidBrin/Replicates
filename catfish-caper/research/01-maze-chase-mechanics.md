# 01 - Maze-chase mechanics, enemy AI, maze design and game feel

Project: Catfish Caper (working title), an original ocean-themed arcade maze-chase game.
Lane: genre mechanics, enemy AI, maze design, game feel.
Research date: 2026-12-18. All URLs were opened (or, where marked "search snippet", only seen in search results) on that date.

How to read this file. Every statement is tagged by its origin:

- **[FACT]** comes from a cited source.
- **[INFERENCE]** is my reasoning from cited facts; the reasoning is shown.
- **[OURS]** is a proposal for this game's spec, including every number in section 5 and in the "OURS" notes. None of those numbers were copied from the arcade game.

Sources are listed in full at the end (section 8) and cited inline as `[S#]`.

---

## 0. IP guardrails (read first)

We are building a game in the maze-chase genre. We may reuse genre mechanics and general AI ideas. We must not recreate Pac-Man's specific expression.

What the one on-point court decision says (not legal advice; a lawyer should review if this ever ships commercially):

- In Atari v. North American Philips (7th Cir. 1982, the K.C. Munchkin case), the court said the basic game idea can be "described accurately in fairly abstract terms, much in the same way as one would articulate the rules to such a game" [S1].
- It held that "The maze and scoring table are standard game devices", that the tunnel exits are "nothing more than the commonly used 'wrap around' concept", and that "the use of dots provides a means by which a player's performance can be gauged". These were treated as scenes a faire, protected "only from virtually identical copying" [S1].
- It held that "The audio component and the concrete details of the visual presentation constitute the copyrightable expression", and that the gobbler and ghost monsters are "wholly fanciful creations", with "distinctive characters alone" possibly being "material of substantial value" [S1].
- It also found that both games "express the role reversal and 'regeneration' process with such great similarity" that copying was evident [S1]. **[INFERENCE]** The power-up flip (chasers become edible) and "eaten chaser returns to base and revives" are genre mechanics, but how they are *shown* must be ours. Section 3.6 suggests our own treatment.

Practical do/don't list **[OURS]**:

| Genre-general, fine to use | Specific expression, do NOT copy |
|---|---|
| Player eats dots in a 1-tile-wide maze; wrap-around tunnels; chasers that cannot reverse; target-tile steering; scatter/chase waves; frightened/flee state; pen release rules; speed ramps; bonus items; chain multipliers | Any real Pac-Man or Ms. Pac-Man maze layout; the names Blinky/Pinky/Inky/Clyde/Sue and the red-pink-cyan-orange colour-to-personality mapping; ghost sprite shape (sheet-ghost with wavy hem); the siren/waka sounds and jingle; intermission cutscenes; the exact fruit/bonus table (cherry, strawberry, etc.); Pinky's exact "4 ahead (+4 left when facing up)" and Inky's exact "2 ahead, double the vector from Blinky" formulas; Table A.1 numbers verbatim; kill-screen behaviour |
| Four chasers with four different targeting rules | Shy chaser that switches to its scatter corner within 8 tiles (use our own radius, corner assignment and name) |

---

## 1. Movement and feel

### 1.1 Tile grid with sub-tile pixel motion

- **[FACT]** The arcade screen is 224 x 288 pixels, divided into 8-pixel tiles, giving a 28 x 36 tile grid (the maze itself is 28 x 31, the rest is score/status rows). Each tile is legal (walkable) or dead space. Dots sit at tile centres, 8 px apart [S2, S3].
- **[FACT]** An actor "occupies" whichever tile contains its centre point, regardless of where its sprite overlaps. Ghost pathfinding reads tile positions only, never pixel positions [S2].
- **[FACT]** 100% speed is 75.75757625 pixels per second [S3], which at 60 Hz is about 1.26 px per frame, or about **9.47 tiles/second** (75.757 / 8).
- **[INFERENCE]** The model is: logic runs on tiles (decisions are made when an actor's centre enters a new tile); motion runs on pixels (an actor moves along its current axis a fraction of a tile per tick). Keep both: tile for AI and collisions, sub-tile float or fixed-point for movement and rendering.
- **[OURS]** Use a **fixed 60 Hz simulation step with an accumulator** and render by interpolation or snapping. The standard reference for this loop says the renderer "produces time" and the simulation "consumes it in discrete dt sized steps", and a fixed step makes runs deterministic given the same inputs [S4]. This matters for us because (a) browsers run at 60, 120, 144 Hz, (b) deterministic replays make automated playthrough tests possible, (c) seeded frightened-mode RNG (below) only stays learnable if steps are identical. Clamp the maximum frame time (for example to 100 ms) so a backgrounded tab does not run hundreds of catch-up steps; pause on `visibilitychange`.
- **[OURS]** At 8 tiles/s a tick is 0.133 tile (about 1.07 px at 8 px/tile). That is small enough that nothing moves more than a fraction of a hitbox per tick, which matters for section 1.4.

### 1.2 Turn buffering, pre-turns ("cornering") and why it feels good

- **[FACT]** In the arcade game the player (not the ghosts) may start a turn *before* the tile centre (a "pre-turn") or *after* it (a "post-turn"). Ghosts must wait for the centre [S2, S3].
- **[FACT]** Entering a four-way intersection from the left gives 3 pre-turn pixels and 4 post-turn pixels; from the right, 4 pre-turn and 3 post-turn; top and bottom behave the same way [S3].
- **[FACT]** During a turn, Pac-Man "moves one pixel in the new direction for each pixel moved in the old direction", effectively moving at 45 degrees at double speed until he reaches the new corridor's centreline. Each pixel of lateness costs one frame versus the earliest possible pre-turn [S3].
- **[FACT]** The Dossier calls cornering "one of the first skills a new Pac-Man player should master" and advises moving the joystick well before the turn "to maximize your speed" [S2]. In other words, the diagonal cut is a *skill expression*, not just forgiveness.
- **[FACT]** Hobby re-implementations commonly store one requested direction and apply it at the first valid opening, so a player can press early and still turn (search-snippet sources: a Pac-Man project write-up [S5] and a Lexaloffle PICO-8 thread, which says a small buffer is needed because "there is no point in pac-man moving by half a tile" and that a turn can otherwise be missed if pressed slightly early or late [S6]). Windows quoted by hobbyists vary: about 200 ms in one devlog [S7], 0.12 s to 0.3 s in generic "jump buffer" advice [S8, S9]. These are anecdotal.
- **[FACT]** General input-buffering guidance: store a press "to keep in memory until it's able to perform said instruction" [S9]; a buffer that is too large "can feel like the game is using inputs that you no longer wanted" and is best kept small or made to prefer newer inputs (search snippet of a platformer-feel thread [S8]).
- **[OURS] Recommended design (simple and faithful to the arcade feel):**
  1. Keep a one-slot buffer: last pressed direction wins; it expires after about **200 ms (12 ticks)** or after the actor passes the next junction without it being usable, whichever comes first.
  2. A turn is allowed any time the player's centre is inside a tile that has an opening in the requested direction (that is roughly the arcade's 3-4 px pre-turn and 3-4 px post-turn, since an 8 px tile has 4 px each side of centre).
  3. On turning, correct the perpendicular offset by moving diagonally (1 unit sideways per unit forward, as the Dossier describes) until on the new centreline, so a pre-turn is faster than a late turn. This gives a real corner-cutting skill.
  4. Reversal: instant, any time, mid-tile allowed. **[FACT/gap]** Sources I opened only restrict reversing for *ghosts* [S2, S3]; I found no explicit sentence on player reversal, but it is universal in clones and in play. Treat as the standard design.
  5. If the player is blocked by a wall, stop at the tile centre and keep the buffered turn alive until it expires.
  6. Touch/swipe: treat a swipe exactly like a key press into the same buffer.

### 1.3 Speed as a percentage of a base, and eat slowdown

- **[FACT]** The arcade expresses every speed as a percentage of one maximum. Level 1: Pac-Man 80% (about 71% while eating dots), ghosts 75%, frightened ghosts 50%, ghosts in the side tunnel 40%. Levels 2-4: 90% / 79% / ghosts 85% / frightened 55% / tunnel 45%. Levels 5-20: 100% / 87% / ghosts 95% / frightened 60% / tunnel 50%. Level 21+: Pac-Man back to 90% [S3; the same table appears in the Game Developer mirror, S2].
- **[FACT]** Eating a normal dot stops Pac-Man for 1 frame (1/60 s), "roughly ten percent" slower overall; eating an energizer stops him for 3 frames [S3].
- **[FACT]** While frightened, Pac-Man speeds up on early levels (90% on level 1, 95% on levels 2-4) [S3].
- **[INFERENCE]** The design effect: Pac-Man is slightly faster than a ghost when not eating (80 vs 75) and slightly slower when eating (71 vs 75). So clearing dots has a cost, and travelling through already-cleared corridors is a safe, fast escape. We should keep this tension; it is where route planning comes from.
- **[OURS]** Implement the eat pause as "skip one simulation tick of movement per crumb, three per power pearl", which at our speeds costs about 11-12% effective speed (7.2 t/s becomes about 6.4 t/s). All speeds in section 5 are `BASE x percentage`.

### 1.4 Collision detection and the pass-through bug class

- **[FACT]** The arcade checks collision by tile: Pac-Man and a ghost collide when they occupy the same tile, and this is correct "more than 99%" of the time [S3].
- **[FACT]** The known failure ("pass-through") happens when Pac-Man and a ghost swap tiles within the same 1/60 s frame, so the game never sees them share a tile [S2, S3].
- **[FACT]** Generic background: discrete collision checks "typically miss the actual instant of collision", and if the step is too large a collision can go undetected "resulting in an object which passes through another"; continuous methods check motion over the interval and can compute time of impact [S10].
- **[OURS] Recommended collision rule (three layers, any one triggers):**
  1. Same-tile test (matches the genre).
  2. Swap test: `A.prevTile == B.currTile && B.prevTile == A.currTile` in the same tick. This is the exact bug case.
  3. Distance test on pixel centres each tick: `dist(centreA, centreB) < r`, with **r about 0.55 tile for being caught** (slightly smaller than the sprite, so near-misses read as fair) and **r about 0.75 tile for eating a frightened shark** (generous, so eating feels satisfying). The asymmetry in the player's favour is a common feel choice **[INFERENCE]**, not a sourced rule.
  With our speeds (about 0.13 tile per tick per actor, about 0.27 tile closing speed head-on) a distance test with r >= 0.5 cannot be stepped over in one tick, so layer 3 alone already prevents tunnelling; layers 1-2 are cheap insurance and give the genre-correct behaviour.
- **[OURS] Test to write:** head-on approach between a shark and the player along a corridor at every sub-tile phase offset (0..1 tile in 1/16 steps) and for both directions of motion; assert a catch is always detected on or before overlap.

### 1.5 Tunnels and wrap-around

- **[FACT]** Pac-Man has side tunnels: entering "will 'wrap' the player around to the other side of the screen" [S3]. The court treated the wrap-around tunnel as a commonly used concept [S1].
- **[FACT]** Ghosts suffer a speed penalty inside the side tunnel and Pac-Man does not: "its speed is cut nearly in half"; level 1 ghost tunnel speed is 40% [S2, S3].
- **[FACT]** Ms. Pac-Man applies the ghost tunnel slowdown only in the first three rounds [S11].
- **[OURS]** Tunnel mouths sit on a straight row, 2-3 tiles of hidden off-board tiles on each side so sprites never pop in; actors wrap when their centre passes the edge; sharks slow to about 45-55% of normal inside, player is not slowed. Sharks may not turn inside the tunnel (no junctions in tunnel tiles).

---

## 2. Enemy AI in the genre

All of the following is general technique, written so we can implement our own version. The arcade facts are from the Dossier [S2, S3] unless noted.

### 2.1 Target-tile steering (the core algorithm)

- **[FACT]** Each chaser has a "target tile" that may be unreachable or even outside the maze. The "key to understanding ghost behavior is the concept of a target tile"; personality comes entirely from how the target is picked, while movement is the same for all [S12 (excerpt of Birch's article)].
- **[FACT]** Ghosts decide one tile ahead: on entering a tile they pick the exit for the *next* tile. At an intersection the ghost "looks one tile beyond the intersection in each of the three remaining directions" and picks the one whose tile is nearest the target; "Ghosts are always thinking one step into the future" [S2].
- **[FACT]** They may never choose to reverse ("In all three modes of behavior, the ghosts are prohibited from reversing their direction of travel") [S3]. Ties are broken in a fixed order: up, left, down, right [S2].
- **[FACT]** One described distance measure is straight-line (Euclidean) distance (the Dossier uses "Euclidean distance" when describing the shy ghost) [S3].
- **[INFERENCE/implementation note]** Compare squared distances (dx*dx + dy*dy); it gives the same ordering without a square root.
- **[INFERENCE]** The no-reverse rule is also why mazes have no dead ends (see section 4): a chaser that cannot reverse and cannot move forward has no defined behaviour.
- **[OURS]** Implementation sketch: when a shark's centre enters tile T with heading h, compute its *next* heading for the tile after T: candidates = open neighbours of T excluding the reverse of h (and excluding any "no-turn" restricted tiles); choose min squared distance from candidate tile to target; tie-break by a fixed order; store it so the shark simply continues to that tile.

### 2.2 Personalities via different targets

- **[FACT]** The arcade has four: one targets the player's tile directly; one targets a tile four ahead of the player's facing direction (with a documented overflow bug that also shifts it left when the player faces up); one takes a point two ahead of the player and doubles the vector from the first chaser through it (so it needs the first chaser's position); one targets the player when farther than eight tiles and otherwise retreats to its scatter corner [S2]. The ghost article summarising Mateas and others says distinct traits "so the game wouldn't become impossibly difficult or too boring" [S13].
- **[FACT]** Iwatani said that if all four chased the same way the game would be too simple, "To create more interesting positioning, I created the algorithms" [S14]. Another account says the algorithm was written by programmer Shigeo Funaki to place the ghosts around Pac-Man (search snippet) [S15]. The postmortem says the independent AI routines and personalities were kept even when management asked for all-red ghosts [S16].
- **[FACT]** The Dossier does not give a per-ghost design intent; it derives personality from targeting schemes and notes the Japanese names oikake (chaser), machibuse (ambusher), kimagure (fickle), otoboke (feigning ignorance) [S2].
- **[OURS] Four general archetypes, with our own parameters (do not reuse the arcade's offsets):**

  | Archetype | Idea | Our target rule |
  |---|---|---|
  | Hunter | direct chase | player's current tile |
  | Ambusher | cut off ahead | tile **3** ahead of the player's heading (clamped into the maze; no overflow-style quirks; if that tile is a wall, step back along the heading until a path tile) |
  | Pincer (flanker, uses another chaser) | squeeze from the opposite side | reflect the *Hunter's* tile across the player's tile and extend by 1.25x (so Hunter pushes from behind, Pincer lands in front); clamp to maze |
  | Shy | harass then back off | target the player when the player is farther than **6** tiles; inside 6 tiles target its own patrol corner (pick a corner assignment that differs from the arcade's), so it nips in and out |

  Name and skin them as shark species with distinct silhouettes (for example great white, hammerhead, tiger, nurse), and do not map them to red/pink/cyan/orange in that order.

### 2.3 Scatter/chase waves (we call them Patrol/Hunt)

- **[FACT]** Arcade mode timers alternate scatter and chase. Level 1: scatter 7 s, chase 20 s, scatter 7, chase 20, scatter 5, chase 20, scatter 5, then chase indefinitely. Levels 2-4 keep scatter at 7/7/5 s but make the third chase 1033 s; level 5+ shortens scatter to 5/5/5 s and makes the third chase 1037 s, which is effectively infinite [S2].
- **[FACT]** The timer pauses during frightened mode and resumes after; it resets on level start and on losing a life [S2].
- **[FACT]** In scatter each ghost heads for a fixed corner tile outside the maze, which makes it circle that corner [S2].
- **[FACT]** Chase/scatter changes force an immediate reversal (the only time a non-frightened ghost reverses); the Dossier calls the reversal a visual indicator of the mode change, and ghosts do *not* reverse when frightened ends [S2, S3]. A summarising article says the reversal "gives a readable signal" [S17].
- **[FACT]** Iwatani described adjustable "attack waves and run delay zones" [S16] and, at GDC 2011, that play should build pressure toward the edge of giving up, then relent: "fun should be the first, most important point for any game" [S14]. The sources do not claim the wave design was deliberately pincer-based; the surrounding behaviour is a consequence of the targeting [S15, S14].
- **[OURS]** Keep the wave structure: it is a pacing device (pressure, then relief) and a readability device (reversal telegraph). Our numbers differ from the arcade's (section 5.4).

### 2.4 Frightened mode ("dazed" in our game)

- **[FACT]** On entering frightened mode ghosts reverse, turn dark blue, and are slow (50% on level 1). At each intersection a pseudo-random number picks a direction; if that direction is blocked they try up, left, down, then right. The random seed is reset every level and life, so patterns repeat. Duration shrinks per level, and eventually ghosts do not turn blue at all [S2, S3].
- **[FACT]** Table A.1 frightened durations (seconds / flashes): level 1: 6/5, 2: 5/5, 3: 4/5, 4: 3/5, 5: 2/5, 6: 5/5, 7-8: 2/5, 9: 1/3, 10: 5/5, 11: 2/5, 12-13: 1/3, 14: 3/5, 15-16: 1/3, 17: none, 18: 1/3, 19+: none [S3].
- **[FACT]** At level 19 and beyond ghosts no longer turn blue and cannot be eaten for points [S2].
- **[OURS]** We keep the pseudo-random-at-intersections behaviour with a **seeded per-level-per-life PRNG** (deterministic and learnable), but we do **not** remove the power-up at high levels (minimum 1.0 s), because the arcade's cliff removes the genre's central reversal and is a bad fit for a short-session web game. Flag: this is a deliberate difference from the arcade.

### 2.5 Eaten chasers return home

- **[FACT]** After being eaten, a ghost "will return to the monster pen where it is resurrected"; once a ghost has left, it can re-enter only as eyes after capture [S2, S3].
- **[OURS]** Because the court treated the "role reversal and regeneration" expression as part of what was copied [S1], we render this our own way: an eaten shark becomes a drifting ring of bubbles that races back to the den at 150% speed (no pathfinding by target tile needed: use a BFS distance field to the den door, see 2.8), then re-emerges after a short invulnerable window.

### 2.6 Pen (house) release rules

- **[FACT]** One ghost starts outside the pen; the rest start inside and are released by dot counters. Each ghost has a *personal* dot counter and a limit (the preferred release order is fixed; first release limit is 0; later ones are 30 and 60 on level 1, then 0 and 50 on level 2, and 0 for all from level 3 [S2]).
- **[FACT]** After a life is lost, personal counters are suspended and a *global* counter takes over (release at 7 and 17 dots; 32 for the last one) [S2].
- **[FACT]** A separate no-eating timer forces the next ghost out: 4 seconds, dropping to 3 from level 5 [S2].
- **[FACT]** Ghosts exit toward the left by default; if the mode changed while inside they exit to the right [S3].
- **[INFERENCE]** The three mechanisms serve different purposes: personal counters pace the opening of the level; the global counter after death gives the player a breathing space after a mistake (dynamic mercy); the idle timer prevents the player from camping without eating. Iwatani said he wished the game could "tell whether a beginner or an expert player is at the controls" and adjust difficulty, but ran out of time [S16]; the post-death logic is a small version of that.
- **[OURS]** Use all three, with simpler numbers (section 5.5).

### 2.7 Speed-up when few dots remain (Elroy-style "frenzy")

- **[FACT]** The first chaser speeds up when dot count falls below a per-level threshold (20 remaining on level 1, rising to 120 on level 21+), becoming as fast as Pac-Man; at half that count it exceeds Pac-Man (Table A.1: speeds 80/85% on level 1, 100/105% from level 5) [S3]. While in this state its scatter periods still target Pac-Man. Losing a life resets it until the last ghost leaves the pen [S2].
- **[INFERENCE]** Purpose: counter the "last few dots" endgame, where a fully cleared map leaves the player nothing to eat and a lone chaser is otherwise trivial to dodge; it creates a finish-line tension spike, and the reset on death avoids a death spiral.
- **[OURS]** Include it, with our own thresholds as a percentage of the level's crumbs (section 5.6), and telegraph it visibly (the shark's gills glow, a short sound sting).

### 2.8 Alternatives (BFS / A*) and why grid-target heuristics feel better

- **[FACT]** BFS expands uniformly and finds shortest paths on a uniform-cost grid; Dijkstra adds costs; greedy best-first uses a heuristic and is fast but not guaranteed optimal; A* with an admissible heuristic finds an optimal path and explores less than Dijkstra [S18].
- **[FACT]** The arcade chasers are a greedy one-step system, not a search: "only measures a straight line from the ghost to the target location" [S17]; deterministic, which makes behaviour learnable [S17, S12].
- **[FACT/theory]** In the standard pursuit-evasion model on graphs ("cop-win" graphs), a single pursuer that moves optimally at the same speed cannot catch an evader on any graph that contains an isometric cycle of length 4 or more [S19]. **[INFERENCE]** A maze of 1-tile corridors with wall blocks between them is full of such cycles (any loop around a wall block). So one perfect BFS chaser at equal speed *cannot* force a catch while the player runs loops; only several chasers coming from different sides (a pincer) or a speed advantage can. The arcade's four target rules are, in effect, a cheap way to produce that coordination.
- **[INFERENCE]** Pure BFS/A* for every shark has three practical downsides: (a) all four converge on the same shortest route and stack in a conga line, which removes the pincer and makes an eat-them-all chain trivial; (b) BFS-perfect turn choices read as "psychic" and unfair rather than as personality; (c) no readable differences between sharks. Grid-target heuristics give variety, learnability and a built-in "mistake" (a shark steered by an unreachable target takes visible detours).
- **[OURS]** Use the greedy target-tile method for the four main sharks. Use a **BFS distance field from a source tile** (one BFS per update, not per shark) for the things that really need true routes: eaten sharks returning to the den, and the optional scent shark (section 3.5). Recompute only when the source tile changes.

### 2.9 Keeping difficulty fair (no instant-death corners, telegraphing)

Facts that support fairness, and OUR rules:

- **[FACT]** Deterministic AI means a skilled player can learn it; the mode reversal is an on-screen cue [S17, S2]. The frightened phase flashes before it ends (5 flashes on early levels) [S3]. The seed resets by level and life [S2].
- **[FACT]** Ghosts cannot turn upward in two marked zones, and that restriction is lifted in frightened mode [S2]. The Dossier does not explain its purpose. **[INFERENCE]** It is a level-design lever that stops chasers hovering in the busiest junction lanes; we may offer an equivalent "no-turn" tile flag per maze but should not rely on it.
- **[OURS] Rules for our implementation:**
  1. Player start and every respawn are at least **12 path-tiles** (BFS distance) from every shark's position, and sharks wait in the den for at least 1.5 s after a respawn.
  2. No shark decision is made mid-corridor (only at tile centres), so a shark never "teleports" its heading toward the player.
  3. Reversal telegraph: every forced reversal (mode switch) plays a 0.25 s fin-flick animation and a short sound before the new heading is used.
  4. Frightened mode must flash for the last 1.5 s (half the duration if shorter) and emit an audible tick; nothing silent.
  5. Respawned or newly released sharks are not dangerous for the first 0.5 s on the doorstep tile (door camping fairness).
  6. Post-death mercy: switch to the global dot counter (section 5.5) and drop Frenzy back to normal until the last shark has left the den.
  7. Maze validator forbids long single-exit corridors (section 4.4), so there is no map where the player can be pinned with no alternative route.
  8. Fixed-timestep deterministic RNG (so a bug report can be replayed from a seed).

---

## 3. Scoring, progression, and what later games changed

### 3.1 Scoring facts (arcade)

- **[FACT]** 244 dots: 240 small (10 points each) and 4 energizers (50 each); eating ghosts during one energizer chains 200, 400, 800, 1600; eating all four ghosts on all four energizers early on adds 12,000 points [S2]. A perfect game is 3,333,360 points [S20].
- **[FACT]** Bonus fruit appears twice a level below the pen, after 70 and 170 dots, stays 9-10 s, and is worth from 100 to 5,000 depending on level [S2, S3].
- **[FACT]** Extra life: the default is a single bonus life at 10,000 points; DIP switches can change it to 15,000 or 20,000 or disable it [S21 (search snippet)] and an archive of a Microsoft KB says "the original Pac-Man and Ms. Pac-Man games awarded only one bonus life" [S22 (search snippet)]. The Dossier pages I opened do not state the extra-life threshold [S2, S3]. One low-quality trivia site claims a five-life start; I could not confirm a default and recommend our own (3).
- **[FACT]** Later games differ: Pac-Man Championship Edition (2007) awards an extra life every 20,000 points [S23].

### 3.2 Level progression (arcade)

- **[FACT]** As levels rise ghosts get faster, frightened time falls to zero, scatter periods shorten, release limits go to zero, Elroy thresholds rise [S2, S3].
- **[FACT]** Overflow bugs, not design, caused the level-256 kill screen and Pinky's "up also means left" quirk [S2]. **[OURS]** Use plain signed vectors and unbounded integers; do not emulate quirks. Cap difficulty parameters at a plateau (level 12+ or so) and test levels 1-99.

### 3.3 How later games varied the formula (read, not copied)

| Game | What changed | Useful general lesson | Source |
|---|---|---|---|
| Ms. Pac-Man | 4 mazes (colours by level band), 2 tunnel sets in three of them, non-outlined walls; ghost movement semi-random so patterns cannot be memorised; moving bonus fruit that bounces around and exits via tunnels; random fruit order from round 8 | Controlled randomness and varied maps defeat rote pattern play; moving bonus adds route decisions | [S11] |
| Ms. Pac-Man randomness detail | Scatter happens "only at the start of the board"; scatter targets are chosen from the corners at random, using a separate pseudo-random source; also randomised fruit route | Randomness at specific, bounded places rather than everywhere | [S24] (one blog post; Wikipedia says Blinky and Pinky move randomly until their first reversal [S11]; the two accounts differ in detail) |
| Jr. Pac-Man (1983) | Maze twice the screen width, scrolls; no tunnels; moving bonus items that turn dots into larger, slower-to-eat "fat dots" and eventually explode a power pellet; 6 power pellets in some mazes | Scroll and bonus-as-hazard variations; a "currency-changing" bonus | [S25] |
| Pac-Man Championship Edition (2007) | Maze is two halves; clearing one half spawns a bonus on the other, which regenerates a new maze; timed 5- or 10-minute sessions; game speed rises with score and drops on death; extra power pellets extend the powered-up time; extra life every 20,000 | Timed sessions and speed ramp as pacing instead of levels; dynamic difficulty recovery | [S23] |
| Championship Edition DX (2010) | "Sleeping ghosts" that wake and follow you in a rainbow train; eat the chain after a power pellet for massive points; a limited supply of bombs sends all ghosts back to the centre at the cost of a lower multiplier and slower speed; Ghost Combo mode | Combo/trail mechanics; a limited "panic button" with a cost | [S26] |
| Pac-Man 256 (2015) | Endless maze, a glitch wall chases from below so the player must keep moving; eating 256 dots in a row triggers a blast; power-ups such as lasers, tornadoes, clones; score multipliers from fruit | Forced forward momentum removes camping; streak rewards | [S27] |

### 3.4 Ocean-theme ideas that give Catfish Caper its own identity **[OURS]**

Each has a one-line gameplay reason, and a rough cost/risk. My recommended v1 set is 1, 2 and 3; 4 and 5 are stretch.

1. **Currents (push tiles).** Some corridor stretches carry a current: actors moving with it get about +25% speed, against it about -25%. *Reason:* a speed-and-direction variable on the map turns every corridor into a choice (ride the current into a risky junction or fight it), adding a route layer without new controls. Cost: tiny (a per-tile multiplier); validator must check that no current traps the player in a loop with no cross exit. Applies to sharks too, so sharks can be used or abused by the player.
2. **Ink cloud (one charge per life, refilled by eating a power pearl).** Press a key to release a 3-second cloud on your tile; sharks entering it become blind: they use frightened-style random turns and move at 60% while inside. *Reason:* a skill-based panic button (cf. Championship Edition's bombs, which also cost the player something [S26]) that rewards foresight over reaction, and gives the cat a tool besides running. Cost: small (reuse frightened logic and one tile effect).
3. **Bubble treasure (moving bonus).** The bonus item is a bubble carrying a treasure that drifts along a loop route and pops after 10 seconds or exits through a tunnel. *Reason:* a moving bonus (an idea from Ms. Pac-Man and Jr. Pac-Man [S11, S25]) breaks memorised routes and adds mini route-decisions; the bubble look is our own.
4. **Tides (periodic gate states).** Every 45-60 s the "tide" toggles a set of coral gates open or closed, with a 3-second warning animation and a rising-water sound. *Reason:* adds time-varying topology, an ocean-flavoured substitute for Ms. Pac-Man's randomness [S11], and keeps memorised patterns from being fully exploitable. Cost: medium; the maze validator must check *both* tide states for connectivity and dead ends.
5. **Scent-trail shark (a fifth chaser, introduced around level 6).** It does not use a target tile: it follows the cat's own trail (see below). *Reason:* it punishes repeating the same loop and doubling back, which complements the four target-tile sharks (which punish standing still), and the visible fading trail gives a clear telegraph.
   - How scent maps are done in roguelikes: every tick the player's scent is added to its tile, the scent diffuses and decays, and a tracking monster steps to the adjacent tile with the highest scent; known problems are tuning (update rate, strength, decay), performance of blurring a whole map each turn, and local minima [S28, S29 (search snippet)].
   - **[OURS]** The simple variant that avoids diffusion cost and most local-minimum trouble: stamp each tile the cat leaves with the current tick; the scent shark picks the neighbour with the **largest stamp** that is not older than N seconds, otherwise falls back to Patrol. Because stamps rise strictly along the cat's path, it follows the path with a lag; it never needs a global search.

Not recommended for v1: an air meter (adds a new resource but no new decisions), sleeping-shark trains (that is Championship Edition DX's signature mechanic [S26]; we should leave it for them).

### 3.5 Scoring ideas to avoid carbon-copy **[OURS]**

Chain 100/200/400/800 and our own bonus table (section 5.7). The genre convention that the chain doubles is a general mechanic; the specific numbers in section 5.7 are ours.

### 3.6 Our treatment of the "role reversal" (to keep our expression distinct) **[OURS]**

The power item is a **glowing pearl**: sharks become "dazed" (green-ish, wobbling, small), flee, can be eaten; eaten sharks pop into a ring of bubbles that float back to the den, and re-emerge after a short delay. Do not reuse blue-ghost, flashing-white, and floating-eyes imagery.

---

## 4. Maze design rules

### 4.1 What the arcade maze looks like (facts)

- **[FACT]** 28 x 31 tiles playable; the Dossier's full screen is 28 x 36 including score rows [S2, S30].
- **[FACT]** Paths are one tile thick; intersections are separated by at least two tiles ("no sharp turns"); no dead ends; 1 or 2 tunnels; the pen and the player-start location are fixed in every generated map; allowed wall shapes are I, L, T, + plus an occasional rectangle; non-rectangular wall pieces are exactly 2 tiles thick [S30].
- **[FACT]** 244 dots: 240 small and four energizers placed near the corners of the maze [S2, S20]. The pen sits in the centre with a door on top; the bonus fruit appears below the pen; Blinky starts just above and outside the pen [S2, S20].
- **[FACT]** Symmetry: the generator builds the left half on a 5 x 9 cell grid and mirrors it [S30].
- **[FACT]** The Ms. Pac-Man variants have four mazes and two tunnel sets in three of them [S11].
- **[FACT/gap]** Shaun LeBron's article does not give a pellet count or 2x2 block rules [S30]. (One-tile-thick paths already imply no open 2x2 blocks in corridors.)

### 4.2 LeBron's generator (summary of constraints and algorithm) [S30, S31]

1. Stack Tetris-like pieces one cell at a time on a 5 x 9 grid (gravity pulls left); piece edges become walkable paths.
2. Mirror across the left vertical axis.
3. Scale each cell to a 3x3 group of tiles (which comes out one tile too tall and wide).
4. Increase the height of one cell per column and decrease the width of one cell per row, choosing cells that do not make uneven walls.
5. Add tunnels at chosen candidates and erase some cell edges at the boundary to vary wall-to-edge junctions.
6. Each cell becomes a 3x3 tile group with paths on the cell edges.
7. Shift paths inward to tile centres: a tile that a path passes through becomes path; any tile touching a path tile becomes wall.
Four approaches were tried (random fill with a heuristic, answer-set constraints, spanning-tree variants, tetris stacking); the repository says "tetris" gave the best results and it was archived in 2018 [S31].

### 4.3 Proposed generator for our game **[OURS, derived from the rules above]**

LeBron's cells are the *walls* and the corridors run along the cell edges. A simpler dual formulation gives the same rule set directly:

- Work on a **corridor lattice with pitch 3**: lattice vertices every 3 tiles, edges are corridors (the 2 tiles between neighbours plus the endpoints). Between four vertices there is a 2x2 wall block; deleting an edge merges two blocks into a 2-thick, longer wall. Result: all corridors are 1 tile wide; wall mass is at least 2 thick; intersections are at least 3 tiles apart (meets the "at least 2" rule).
- Suggested size: **odd width so there is a centre column** for the pen door, the player start and the mirror axis. A 9 x 9 vertex lattice at pitch 3 gives a 25 x 25 tile corridor area; add a 1-tile wall border for a **27 x 27 tile** maze (216 x 216 px at 8 px tiles, plus HUD rows). Keeping about 55-65% of edges gives roughly 200-230 path tiles after the pen is carved out, so about 200-230 crumbs (the arcade's 244 for reference).
- Algorithm: (1) generate only the left half plus the centre column; (2) start from a random spanning tree; (3) add edges until every vertex has degree >= 2 (braiding; Jamis Buck's "braid" mazes are mazes with no dead ends, made by taking a perfect maze and removing dead ends [S32]; with edge-addition we do it by *adding* the missing connection at each dead end); (4) delete a random subset of edges that keeps min degree >= 2 and connectivity, to open up wall mass; (5) mirror; (6) reserve and stamp the pen template and tunnels; (7) run the validator (4.4); reject and reroll on failure with a fixed seed list.
- **Recommendation:** ship 4 mazes, with the seeds committed and the ASCII outputs checked in as static fixtures plus a test that the generator reproduces them. That gives fixed, hand-reviewable mazes (like Ms. Pac-Man's four [S11]) without hand-drawing, and the validator protects all of them.

### 4.4 Validation checks (all automatable) **[OURS unless marked]**

Hard rejections:

1. **Connectivity:** flood fill from the player start over path tiles (including tunnel wrap and optional pen door) reaches every path tile and every crumb and power pearl.
2. **No dead ends:** every path tile (except tunnel mouths, pen interior and the pen door tile) has at least 2 open neighbours. **[FACT]** matches "no dead ends" [S30].
3. **One-tile corridors / no open 2x2:** no 2x2 block of path tiles outside the pen.
4. **Wall thickness:** any wall mass is at least 2 tiles thick between corridors (except the outer border) [S30].
5. **Junction spacing:** distinct junction tiles (3+ exits) are at least 2 path tiles apart [S30].
6. **Symmetry:** left half equals mirrored right half outside the pen (test the full map).
7. **Tunnels:** each tunnel row has path tiles to both outer edges; exactly 1 or 2 rows in total [S30].
8. **Pen and start:** pen door opens to exactly one corridor tile; player start is on a path tile with at least 2 exits; start is at least 12 BFS tiles from the pen exit (feeds fairness rule 2.9.1).
9. **Power pearls:** exactly 4, one per quadrant, within 3 tiles of a corner-most path tile **[FACT]** corners [S20]; none within 6 tiles of the player start.
10. **Currents/tides (if used):** every state satisfies checks 1, 2 and 11.

Soft checks (warn, tune):

11. **Bridgeless graph:** the path graph has no bridge edge (every corridor lies on a cycle), so there is always an alternative route. **[INFERENCE]** This is my stronger version of "no dead ends": a long single corridor joining two loops would let the player be pinched. I could not verify that all arcade mazes satisfy this; treat as a proposed rule and drop it if it over-constrains.
12. **Junction density:** about 35-60% of live lattice vertices should be junctions; average straight corridor run of 3-8 tiles; at most one straight run longer than 12 tiles other than the tunnel row. **[OURS, starting heuristic; no source gives a figure]**
13. **Crumb count:** 190-240.
14. **Mean BFS distance** from the pen exit to each power pearl within a band so no power pearl is trivially close to the pen.
15. **Loop count:** at least 6 independent loops (cycle rank >= 6) so that a loop-running escape exists in every region.

### 4.5 Where things sit **[FACT + OURS]**

- Power items in four corners [S20] - ours: one per quadrant, not mirrored identically if you want to avoid a pure copy; keep symmetry in walls but offset one pearl by one tile per maze for variety (optional).
- Pen in the centre with a top door [S2] - ours: centre pen, door on the top or bottom as the maze requires.
- Bonus appears below the pen in the arcade [S20]; ours drifts from a tunnel (3.4 idea 3).
- Player start: ours is on the centre column, a few rows below the pen (no source needed; a fixed start and pen location are what LeBron says every generated map keeps [S30]).

---

## 5. Recommendations: what our spec should say

Everything in this section is **OUR proposed tuning**. None of it is meant to match the arcade game's tables. It is a starting point for playtesting, and every number should live in one `tuning.ts`-style data file so it can be adjusted without code changes.

### 5.1 Grid, timing and units

| Parameter | Proposal |
|---|---|
| Logical tile size | 8 x 8 px (sprites on an 8 px grid; integer scale to screen) |
| Maze size | 27 x 27 tiles including a 1-tile wall border (9 x 9 corridor lattice at pitch 3 = 25 x 25 corridor area), centre column present, about 200-230 crumbs |
| Simulation | fixed 60 Hz, accumulator, clamp 100 ms, pause when tab hidden |
| BASE speed (100%) | **8.0 tiles/second** (about 1.07 px per tick). For reference the arcade's 100% is about 9.47 tiles/s [S3] |
| Position model | float tile coordinates, snap to centreline when turning/stopping, render rounded to integer pixels |
| Input | keyboard arrows/WASD, swipe, on-screen D-pad; one-slot buffer, 200 ms expiry |
| RNG | seeded PRNG (re-seeded each level and each life) |

### 5.2 Speed table (percent of BASE; tiles/s in brackets)

| Level | Player | Player while powered | Sharks | Dazed sharks | Sharks in tunnel/current-against | Eaten (bubble ring) |
|---|---|---|---|---|---|---|
| 1 | 90% (7.2) | 95% (7.6) | 82% (6.6) | 50% (4.0) | 48% (3.8) | 150% (12.0) |
| 2-4 | 95% (7.6) | 100% (8.0) | 88% (7.0) | 54% (4.3) | 52% (4.2) | 150% |
| 5-12 | 100% (8.0) | 100% | 94% (7.5) | 58% (4.6) | 55% (4.4) | 150% |
| 13+ | 100% | 100% | 97% (7.8) | 58% | 55% | 150% |

With the eat pause (about 11% effective loss), the player is slower than a shark while eating (for example level 5: about 7.1 vs 7.5 tiles/s) and faster when not eating, preserving the arcade's "eating costs you" tension [S3].

### 5.3 Power pearl ("dazed") duration and warning

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9-10 | 11-12 | 13-16 | 17+ |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Dazed seconds | 7.0 | 6.0 | 5.0 | 4.5 | 4.0 | 3.5 | 3.0 | 3.0 | 2.5 | 2.0 | 1.5 | 1.0 |

Flash/tick warning in the last 1.5 s (or the last half if the duration is under 3 s). Eating a power pearl adds 1.0 s if already powered rather than restarting (our choice; avoids wasted pearls).

### 5.4 Patrol/Hunt waves (seconds; timer pauses while dazed, resets on level start and death)

| Level band | Schedule |
|---|---|
| 1 | Patrol 6, Hunt 18, Patrol 6, Hunt 18, Patrol 4, Hunt 20, Patrol 3, then loop (Hunt 40, Patrol 2) |
| 2-4 | Patrol 5, Hunt 20, Patrol 5, Hunt 20, Patrol 3, Hunt 25, Patrol 2, then loop (Hunt 40, Patrol 2) |
| 5+ | Patrol 4, Hunt 22, Patrol 4, Hunt 22, Patrol 3, Hunt 30, Patrol 2, then loop (Hunt 40, Patrol 2) |

Deliberate difference from the arcade: no "hunt forever" endpoint; there is always a short relief window [S14]. Each forced switch reverses sharks with the 0.25 s fin-flick telegraph.

### 5.5 Den release

| Shark | Release rule (personal dot counter, crumbs eaten this life) |
|---|---|
| Hunter | starts outside the den |
| Ambusher | 0 crumbs (1.0 s after start) |
| Pincer | L1: 15, L2: 8, L3+: 0 |
| Shy | L1: 30, L2: 18, L3: 8, L4+: 0 |

Idle timer: if no crumb is eaten for 4.0 s, release the next waiting shark (3.0 s from level 5) [shape taken from S2, numbers ours]. After a death: global counter replaces personal counters: Ambusher at 5, Pincer at 12, Shy at 24 crumbs, with a 1.5 s hold before the first release.

### 5.6 Frenzy (speed-up near the end)

Trigger at remaining crumbs <= `ceil(total * f1)`, where `f1 = 10%` on level 1, +2 points per level up to 25%; a second stage at half of that. Stage 1: Hunter moves at the player's own speed for that level; stage 2: 105% of the player's speed. Visual and audio telegraph on entering each stage. Reset on death until the last shark has left the den. Frenzy never changes the Hunter's targeting, only speed.

### 5.7 Scoring

| Item | Points |
|---|---|
| Crumb | 10 |
| Power pearl | 50 |
| Dazed shark chain (per power pearl) | 100, 200, 400, 800 |
| Sweep bonus (all four dazed sharks in one pearl) | +1,000 |
| Bubble treasure, by level | 1: 100, 2: 200, 3: 400, 4: 600, 5: 800, 6: 1,200, 7: 1,600, 8: 2,400, 9: 3,200, 10+: 5,000 |
| Bubble treasure timing | appears after 30% and 70% of crumbs are eaten; lives 10 s; drifts along a loop route and exits via a tunnel |
| Level clear bonus | 500 + 100 x lives remaining (our choice; rewards survival) |
| Lives | start with 3; extra life at 10,000 and 40,000; cap 5 |

(Crumb 10 and pearl 50 follow the genre convention of a small and a 5x pellet; the court called the scoring table a "standard game device" [S1]. The chain, bonus table, and thresholds are ours.)

### 5.8 Shark parameters

| Parameter | Value |
|---|---|
| Ambusher look-ahead | 3 tiles along the player's heading, clamped |
| Pincer | reflect Hunter's tile across the player's tile, 1.25x |
| Shy retreat radius | 6 tiles, own corner |
| Sharks count | 4, plus the scent shark from level 6 (stretch goal) |
| Collision radii | caught r = 0.55 tile; eat r = 0.75 tile |
| Respawn safety | all sharks at least 12 BFS tiles from the player; sharks held 1.5 s |
| Eaten shark return | BFS to the den door at 150%; 1.0 s invulnerable inside |

### 5.9 Testable invariants for the QA lane **[OURS]**

- A shark never reverses except on a forced mode change or entering dazed mode, and never turns mid-corridor.
- Head-on collision is detected at all phase offsets (section 1.4).
- Tunnel wrap keeps sharks slowed and never lets them turn inside it.
- Mode timer pauses during dazed, resets on death, and the reversal fires exactly once per forced switch.
- Same seed + same input log = same final state (determinism).
- Chain scoring resets per power pearl and caps at the fourth.
- Frenzy reset on death and re-enable after the last shark leaves the den.
- Every maze passes the validator and every crumb is reachable; both tide states if tides ship.
- Levels 1-99 never produce a NaN/overflow and difficulty plateaus.

---

## 6. Where sources disagree or are thin

1. **Chaser personalities.** The Wikipedia ghost article (citing popular press) says the orange ghost "would be random" and the pink and blue ghosts "position themselves in front" [S13]; another summary says the orange one alternates between chasing and fleeing based on distance [S20]. The Dossier, derived from the game's code, documents a deterministic distance-switch rule [S2, S3]. Prefer the Dossier. One trivia source says the pink ghost aims two tiles ahead; the Dossier says four, and two is the pivot offset of the blue ghost [S2, S33 (search snippet)].
2. **Ms. Pac-Man randomness.** Wikipedia: Blinky and Pinky move randomly for the first few seconds until the first reversal [S11]. A 2024 blog post: ghosts "only scatter at the start of the board", with random corner targets from a separate PRNG [S24]. The two accounts are compatible but not identical, and neither is a ROM analysis I could open.
3. **Lives and extra life.** Trivia: five starting lives; the Dossier does not say; DIP-switch sources say 10,000 / 15,000 / 20,000 / none [S21, S22]. Championship Edition awards every 20,000 [S23]. We pick our own.
4. **Input buffer windows.** Hobbyist values run from 0.12 s to 0.3 s [S7, S8, S9]. All anecdotal; our 200 ms is a starting point to tune by play.
5. **Championship Edition DX original maze.** One source says the original maze has no sleeping ghosts, another says only half does; I could not resolve this and it does not affect us [S26 and search results].
6. **Ghost design intent.** Iwatani's own accounts say the personalities exist to avoid monotony and create positioning variety [S14, S16]; sources do not state that pincer surround was the explicit goal. Where articles claim it, they are inferring [S15].
7. **Access gaps.** The canonical Birch article (gameinternals.com) currently serves unrelated content, so I used the Rhizome excerpt [S12]; O'Reilly, Justia, GameSpot's Celeste article and Maddy Thorson's Celeste physics article refused automated fetches (403), so those points are cited from search snippets or mirrors, or left uncited. Table A.1 was not in the readable range of the Game Developer mirror; it came from the original host [S3], and its level 1 to 21+ speed rows match the speed table printed in the mirror [S2]. Neither Dossier host text I could read states the extra-life rule. Page text was read through a summarising fetch tool, so quoted phrases are as that tool returned them; treat numbers as worth a second look against the original page before they go into tests.

---

## 7. Open questions for the team

1. **Grid size and screen**: confirm 27 x 27 tiles at 8 px with integer scaling is compatible with the art lane's retro handheld look (160 x 144 is the classic handheld screen; our maze plus HUD is larger, so we scale and letterbox). OK to proceed?
2. **Scope**: ship v1 with currents + ink + bubble treasure and defer tides and the scent shark? Recommendation: yes.
3. **Dazed treatment and eaten-shark treatment**: confirm the bubble-ring return and green wobble look (section 3.6) with the art lane so we do not drift toward the arcade imagery.
4. **Mobile**: swipe + on-screen D-pad needed for v1? Both feed the same input buffer; this is mostly a UI lane decision.
5. **Persistence**: local high score only (localStorage), or none? Needed for the "keep to the free tier" rule.
6. **Sound**: the arcade sounds are off-limits; confirm sound is synthesised in WebAudio by the audio lane.
7. **Difficulty options**: do we want an Easy mode (start with longer dazed time and slower sharks)? The research supports it (Iwatani on difficulty range [S16]) but adds test surface.
8. **Legal check**: I am not a lawyer; the court summary above is a reading of the opinion text. If this ever leaves hobby use, get a real review of final names, sprites and audio.

---

## 8. Sources

Primary-style references for arcade behaviour:

- [S1] Atari, Inc. v. North American Philips Consumer Electronics Corp., 672 F.2d 607 (7th Cir. 1982): https://law.resource.org/pub/us/case/reporter/F2/672/672.F2d.607.81-2920.html (also https://law.justia.com/cases/federal/appellate-courts/F2/672/607/331150/, which returned 403 to the fetcher; case summary: https://en.wikipedia.org/wiki/Atari,_Inc._v._North_American_Philips_Consumer_Electronics_Corp.)
- [S2] Jamey Pittman, "The Pac-Man Dossier" (Game Developer mirror): https://www.gamedeveloper.com/design/the-pac-man-dossier
- [S3] The Pac-Man Dossier (original host, incl. Table A.1; 100% = 75.75757625 px/s): https://pacman.holenet.info/
- [S20] Wikipedia, "Pac-Man": https://en.wikipedia.org/wiki/Pac-Man

Game feel and engineering:

- [S4] Glenn Fiedler, "Fix Your Timestep": https://gafferongames.com/post/fix_your_timestep/
- [S5] Pac-Man clone controls write-ups (search snippets only, low reliability): https://www.mintlify.com/SamhainV/pacman/guides/controls and https://www.mintlify.com/Gsandoval96/TFG-UGR/components/controls
- [S6] Lexaloffle PICO-8 thread on Pac-Man turn buffering (search snippet): https://lexaloffle.com/bbs/?pid=104528
- [S7] KREEP devlog "missed tap" (about 200 ms buffer; search snippet): https://www.moddb.com/features/kreep-missed-tap
- [S8] Input-buffering discussions seen only as search snippets (I did not open the pages, so the "buffer too large" quote and the 0.12 s to 0.3 s figures are unverified): https://medium.com/@yosispring/input-buffering-action-canceling-and-also-forbidden-knowledge-47a3f8a95151 and https://gamedev.net/news/4298-your-players-hate-missed-jump-inputs-heres-why/
- [S9] GameMaker blog, "Flynn: Advanced Jump Mechanics" (input buffering and coyote time): https://gamemaker.io/fr/blog/flynn-advanced-jump-mechanics
- [S10] Wikipedia, "Collision detection": https://en.wikipedia.org/wiki/Collision_detection

Enemy AI:

- [S12] Chad Birch, "Understanding Pac-Man Ghost Behavior" (excerpt on Rhizome; original at gameinternals.com now serves unrelated content): https://old.rhizome.org/editorial/2011/may/03/recommen-reading-understanding-pac-man-ghost-behav
- [S13] Wikipedia, "Ghosts (Pac-Man)": https://en.wikipedia.org/wiki/Ghosts_(Pac-Man)
- [S14] Game Developer, "GDC 2011: Pac-Man creator Iwatani discusses female-friendly design lessons": https://www.gamedeveloper.com/game-platforms/gdc-2011-i-pac-man-i-creator-iwatani-discusses-female-friendly-design-lessons
- [S15] Search snippets re Shigeo Funaki and ghost positioning (low reliability; shows search results for Iwatani interview coverage): https://openers.jp/en/design/design_features/4CoXi and https://gamerant.com/pac-man-creator-toru-iwatani-ghosts-origin/
- [S16] Game Developer, "Postmortem: Iwatani's Rhapsody in Yellow": https://gamedeveloper.com/audio/postmortem-i-pac-man-i-iwatani-s-rhapsody-in-yellow
- [S17] Game Design Skills, "Pac-Man pathfinding": https://gamedesignskills.com/game-design/pac-man-pathfinding/ (secondary; it says the comparison with A*/BFS is its reader's inference, not the article's)
- [S18] Red Blob Games, "Introduction to the A* Algorithm": https://www.redblobgames.com/pathfinding/a-star/introduction.html
- [S19] Wikipedia, "Cop-win graph": https://en.wikipedia.org/wiki/Cop-win_graph
- [S28] RogueBasin article "Tracking by scent and sound" (mirror): https://chizaruu.github.io/roguebasin/tracking_by_scent_and_sound
- [S29] rec.games.roguelike.development scent-gradient threads (search snippet): https://groups.google.com/g/rec.games.roguelike.development/c/v0udTX8YxC8
- [S33] Trivia source giving a two-tile figure for Pinky (search snippet): https://www.todayifoundout.com/?p=43455

Later games and variants:

- [S11] Wikipedia, "Ms. Pac-Man": https://en.wikipedia.org/wiki/Ms._Pac-Man
- [S24] Rodney Harris, "What's So Random About Ms. Pac-Man" (Set Side B, 2024): https://setsideb.com/?p=8071
- [S25] Wikipedia, "Jr. Pac-Man": https://en.wikipedia.org/wiki/Jr._Pac-Man
- [S23] Wikipedia, "Pac-Man Championship Edition": https://en.wikipedia.org/wiki/Pac-Man_Championship_Edition
- [S26] Wikipedia, "Pac-Man Championship Edition DX": https://en.wikipedia.org/wiki/Pac-Man_Championship_Edition_DX
- [S27] Wikipedia, "Pac-Man 256": https://en.wikipedia.org/wiki/Pac-Man_256
- [S21] Arcade DIP-switch table for Pac-Man (search snippet): https://arcade-museum.com/dipswitch-settings/pac-man
- [S22] Microsoft KB archive on bonus lives (search snippet): https://jeffpar.github.io/kbarchive/kb/188/Q188237

Maze design:

- [S30] Shaun LeBron, "Generating Pac-Man mazes": https://shaunlebron.github.io/pacman-mazegen/
- [S31] pacman-mazegen repository (README, four approaches, archived 2018-12-18): https://github.com/shaunlebron/pacman-mazegen
- [S32] Jamis Buck, "Mazes for Programmers", chapter "Braiding Mazes" (search snippet; page refused fetch): https://www.oreilly.com/library/view/mazes-for-programmers/9781680501315/f_0066.html
