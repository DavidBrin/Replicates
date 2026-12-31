# Replicates

Exploring Agentic Software Development through building established software products from scratch in just a few prompts.

Each folder is a self-contained project with its own README, spec, decision log
and research notes.

---

## [Tumblemoon](tumblemoon) — an original one-button game, printed in linocut

> **one pangolin, one button, and dawn on its heels**

The second original game in the repository. The request was "a game of your choice, no
direction". Hold to curl into a ball and race down a moonlit hill; let go to uncurl and
float off the crest. Every land ends in a ramp over water: carry your speed across or go
under. The sun is coming up behind, faster all the time; rising above the clouds pushes it
back, and when it catches up the pangolin lies down and sleeps. It belongs to the momentum-hill genre of *Wavespark* and *Tiny
Wings* and shares only the mechanic with them.

| Title | Between two prints | Dawn |
|---|---|---|
| <img src="tumblemoon/docs/screenshots/title.png" width="240" alt="Title: a hand-cut logo whose two Os are a crescent and a full moon, over green hills with a pangolin rolling"> | <img src="tumblemoon/docs/screenshots/leap.png" width="240" alt="A leap over water, with the blue print of one land beside the plum print of the next"> | <img src="tumblemoon/docs/screenshots/dawn.png" width="240" alt="A cut sunburst in pink and persimmon catching up over ochre hills"> |

**Everything is flat ink and one shape.** There are no gradients, blurs or image files:
tone comes only from tapered gouge marks, each land is a print in its own inks, and the
next print slides in beside the last as you leap to it. The moon shows tonight's real
phase, with a pangolin asleep in it.

**The feel was simulated before it was drawn.** Eight kinds of player over forty seeds set
the tuning: never pressing lasts 15 s, a casual player 31 s, a perfect bot 129 s. A test
checks that every leap can be cleared, however slowly you reach the slide. The same
deterministic engine makes the daily ghost a short list of button changes.

Vite and TypeScript, no framework · canvas world, HTML menus · synthesised kalimba ·
one self-contained HTML file · **190 unit and property tests** · 46 browser runs.

**[Play it live →](https://tumblemoon-david.vercel.app)** · **[Read the README →](tumblemoon/README.md)** ·
[Spec](tumblemoon/SPEC.md) · [Decisions](tumblemoon/DECISIONS.md) · [Research](tumblemoon/research)

---

## [Catfish Caper](catfish-caper) — an original ocean maze-chase, not a rebuild

> **one mercat, four sharks, and not one asset file**

The first original game in a repository of rebuilds. The request was "Pac-Man but
ocean themed: sharks chase a cat with a fish tail, in a retro cartoon style like
old Pokémon", so it keeps the maze-chase genre's mechanics and invents the rest:
Tidbit, an orange tabby with a teal fish tail, swims four hand-made mazes eating
krill while four sharks hunt her, and catnip turns the tables. It looks and
sounds like an early-2000s handheld RPG and plays with a keyboard, a gamepad or
a phone's touch screen.

| Title | Coral Cove, mid-daze | Midnight Drop |
|---|---|---|
| <img src="catfish-caper/docs/screenshots/title.png" width="240" alt="Title screen: CATFISH CAPER in coral and cream block letters over deep-blue water, the Tidbit mascot with her teal fish tail under the logo, four sharks chasing a small Tidbit in a line, PRESS START in gold over a sandy seabed"> | <img src="catfish-caper/docs/screenshots/play.png" width="240" alt="The coral Shallows maze during a daze: cream krill in navy lanes, current chevrons along the top corridor, two seafoam dazed sharks, two eaten sharks swimming home as bubble clusters, and the PWR bar in the bottom band"> | <img src="catfish-caper/docs/screenshots/play-trench.png" width="240" alt="The teal Trench maze at level 7: all four sharks in their own colours (slate, violet, green and rust), Tidbit in the top lane, current chevrons and a catnip sprig on each side"> |

**It is a maze-chase, not a copy of one.** The dots, the power item, target-tile
chasers, scatter and chase waves, the den and the tunnels stay, because they are
the genre's standard devices; the name, the cast, the mazes, the art, the sounds
and every tuning number are new, and the decision log records where the line
sits and why (D1). The four sharks share one steering rule and differ only in
their target: Gnash aims at the cat, Mallet `3` tiles ahead of her, Jag at the
Hunter's tile reflected through hers and stretched `1.25×`, and Nub chases from
afar and backs off inside `6` tiles. Currents, a once-per-life ink cloud and a
drifting bubble treasure are the ocean's additions.

**The engine is a pure function over integers.** `step(state, maze, input)`
returns a new state and a list of events; positions are integer counts of
`1/480`-tile units, the only randomness is a seeded generator in the state, and
a layering test fails the build on `Math.random`, a clock or a browser import.
A golden replay pins one whole level to the tick, the score and a 32-bit hash.

**Nothing in the folder is an image, font or sound file.** Every sprite is rows
of characters through a legend, three colours plus an ink outline on the 15-bit
RGB555 lattice; the text is a 5×7 bitmap font in code; every menu is drawn on
the canvas; and the effects and four tunes are synthesised from pulse, wave and
noise voices built out of Web Audio nodes. The four mazes are ASCII, checked by
an `11`-rule validator. There is no server: every route is static and high
scores stay in the browser.

Next.js 16 · canvas renderer with code-drawn pixel art · synthesised chiptune ·
**681 unit and property tests** · 16 e2e runs across desktop and mobile Chrome ·
no server, no database. Built from four parallel research lanes, then five
parallel build slices, then an integration pass, an art-direction round and one
Claude code review (no critical or high findings; three low ones, fixed).

**Live: [catfish-caper-david.vercel.app](https://catfish-caper-david.vercel.app)** ·
**[Read the README →](catfish-caper/README.md)** ·
[Spec](catfish-caper/SPEC.md) · [Decisions](catfish-caper/DECISIONS.md) · [Research](catfish-caper/research)

---

## [Risk](Risk) — RISK: Global Domination, with the dice in the action log

> **the engine never rolls a die**

A rebuild of [RISK: Global Domination](https://www.smgstudio.com/risk), SMG Studio's
digital RISK: solo against five bot tiers, hot-seat for up to six on one device, and
casual online games behind a four-letter lobby code. Sixteen boards, eleven modifiers
(Fog of War, Capitals, Blizzards, Portals, Percentage Domination, Balanced Blitz
dice, …), forty-two preset chat lines and no free text anywhere.

| Deploying troops | The Blitz view | Choose a map |
|---|---|---|
| <img src="Risk/docs/screenshots/solo-draft.png" width="240" alt="A solo game in the draft phase: owner-coloured territories with numbered troop tokens, the roster capsules bleeding off the right edge, the phase pips and the green End Draft Phase pill"> | <img src="Risk/docs/screenshots/blitz.png" width="240" alt="The Blitz view: attacker and defender portraits over a scrimmed board, the win chance in gold, three red dice and the Attack Limit slider"> | <img src="Risk/docs/screenshots/map-picker.png" width="240" alt="The map picker: a grid of tilted glass-tray tiles, one board each, with a Random map tile"> |

**The engine contains no randomness at all.** `apply(state, map, action)` is pure, and
every random outcome — the opening deal, each card drawn, each battle's exact losses —
is data inside the action that caused it. The action log is the game: replaying it must
reproduce the authority's hash at every row, which is the first end-to-end test, and it
is why online play needs no trust in the client. A layering test reads `src/engine`
off disk and fails the build on `Math.random`, a clock, or a React import.

**Balanced Blitz is reproduced to fifteen decimal places from SMG's own published
examples**, four-stage reshape and all: thirty attackers against a capital held by
fifteen, losing exactly twelve, is `0.0100282888709122` under Balanced Blitz against
`0.02221280017072782` under True Random, and forty-nine is the fewest attackers for an
80% Blitz against fifty. The bots use the odds table of the dice mode in play, because
a bot given the wrong table misjudges its own attack by up to fourteen points.

**Online play is one Postgres table and a polling loop, sized to the free tier.** No
WebSockets, no realtime vendor: an append-only action log behind route handlers,
clients polling at 2 s on their turn and 4 s off it, bot turns and timeouts run lazily
inside whichever poll arrives next, and a `204` with no body when nothing changed.
Twenty players online an hour a day fits with a third to spare; around the clock does
not, and the spec says so.

**No legitimate RISK geometry exists, so the boards are public domain or generated.**
Three come from a public-domain fan project's territory paths; nine regional boards are
dissolved out of Natural Earth data by a committed pipeline that derives adjacency from
shared borders; a seeded Voronoi generator makes the rest. The classic 42-territory
graph was verified against nine independent sources, seven of which agree exactly.

Next.js 16 · a pure engine with an enforced layering rule · exact O(A·D) battle odds ·
**1,882 unit and property tests** · 10 e2e tests across desktop and mobile Chrome · 16
boards · PostgreSQL only for online play (WASM locally, Neon deployed). Built from eight
parallel research lanes, then seven parallel build slices, then four review rounds (one
codex, three Claude — codex ran out of credits after round one) that returned seventy
findings, every one fixed.

**Live: [risk-david.vercel.app](https://risk-david.vercel.app)** ·
**[Read the README →](Risk/README.md)** ·
[Spec](Risk/SPEC.md) · [Decisions](Risk/DECISIONS.md) · [Research](Risk/research)

---

## [Island Empire](island-empire) — the Slay-like, on a square grid

> **every tile pays one gold a day; every knight eats it**

A rebuild of [Island Empire](https://play.google.com/store/apps/details?id=com.hbrz.wodan),
HBRZ-Developer's mobile territory game descended from Slay and Antiyoy. A
twelve-level campaign with the original's tutorials, random maps against the
AI, hot-seat for eight, weekly challenges and a map editor whose maps are
shareable by link.

| Overworld | A level | Map editor |
|---|---|---|
| <img src="island-empire/docs/screenshots/overworld.png" width="240" alt="Campaign overworld: three islands joined by bridges, a dirt path with twelve numbered nodes and an avatar on the next one"> | <img src="island-empire/docs/screenshots/match.png" width="240" alt="A level in play: square grass tiles with bead borders, a selected knight lighting its move zone, red shield badges on the enemy tiles and the blue HUD bar"> | <img src="island-empire/docs/screenshots/editor.png" width="240" alt="Map editor: a painted grid beside a toolbox of terrain, owner and object brushes with a live validation panel"> |

The developer publishes no rulebook, so **every rule was read off the game's
screenshots and walkthrough videos** — and they contradicted every text source.
Reviews and the Slay genealogy say hex; the frames show a **square grid with
4-neighbour adjacency**, shield badges that never sit on a diagonal, and walls
that protect only their own tile while a city protects the four around it.
Knight level 1 costs `10` and eats `2` a day, level 2 costs `20` and eats `5`,
a farm costs `12` and pays `5`: all from unit cards. The numbers no card ever
showed are extrapolations and are labelled as such.

The engine is a pure function — `apply(state, action)` — with a test that fails
the build on any import of React, the DOM or `Math.random`; the AI, the map
generator and undo (a replay of the turn from a snapshot) live inside it. Every
sprite is drawn from code onto a 32-pixel canvas; nothing in the folder is an
asset.

Next.js 16 · canvas renderer with code-drawn pixel art · **434 unit and property
tests** · 25 e2e across desktop and mobile Chrome · Postgres only for sharing
custom maps (WASM locally, Neon deployed). Built from six parallel research
lanes, then five parallel build slices, then eight rounds of codex review
(41 findings fixed or reconciled; a ninth round was blocked by Codex credits).

**[Read the README →](island-empire/README.md)** ·
[Spec](island-empire/SPEC.md) · [Decisions](island-empire/DECISIONS.md) · [Research](island-empire/research)

---

## [FL Studio](fl-studio) — the beat, not the DAW

> **program it, arrange it, hear it, save it**

A browser rebuild of [FL Studio](https://www.image-line.com/fl-studio/)'s core
sequencing loop — Channel Rack, Piano Roll, Playlist, a minimal Mixer and the
transport that drives all four. Not DAW parity: the one workflow that made FL
what it is, built properly.

| Channel Rack | Piano Roll | Playlist |
|---|---|---|
| <img src="fl-studio/docs/screenshots/channel-rack.png" width="240" alt="Channel Rack: seven instrument rows, each with a mute LED, pan and volume knobs, and a 16-step grid whose cells alternate cool and warm every four steps"> | <img src="fl-studio/docs/screenshots/piano-roll.png" width="240" alt="Piano Roll: a keyboard column, two-dimensional row and column shading, green notes with a darker right-edge grip, and the velocity stem lane below"> | <img src="fl-studio/docs/screenshots/playlist.png" width="240" alt="Playlist: two tracks of pattern clips, each clip a header strip above a live miniature of the notes inside it"> |

The bet is one sentence: **the step grid and the piano roll edit the same
list.** FL has no separate `Step` entity and neither does this — a rack step is
a note of zero length at a quantized tick, so opening the piano roll on a drum
channel shows the steps you clicked, as notes, because they always were. Store a
step *index* instead and you have a second coordinate system in the project by
the end of the first day. **Every sound is synthesized from oscillators, noise
and filters at runtime** — not one sample ships, which started as a licensing
decision after research found that even "royalty-free" 909 cymbals may still
carry Roland's copyright. The look is measured rather than approximated: pixel
run-length scans of Image-Line's own manual captures gave the 24px step pitch,
the cool/warm four-step hue alternation and the piano roll's three gridline
weights, and the roll itself is one canvas painted by a pure function.

Next.js · Tone.js as the clock with hand-built native voices · 1,256 unit tests ·
15 Playwright e2e. Built from seven parallel research lanes, then seven parallel
build slices, then twenty rounds of codex review run to a clean pass.

**[Read the README →](fl-studio/README.md)** ·
[Spec](fl-studio/SPEC.md) · [Decisions](fl-studio/design-decisions.md) · [Research](fl-studio/research)

---

## [Linear](Linear) — the issue tracker, rebuilt from measurements

> **four people, four permission levels, one keyboard**

A rebuild of [Linear](https://linear.app) — issues, projects and teams, with
membership that is actually enforced. A guest sees a different application to
an admin, a private team is invisible even to a full workspace member, and
adding someone to a project grants them edit rights on it.

| Issue list | Issue detail | Board |
|---|---|---|
| <img src="Linear/docs/screenshots/issue-list.png" width="240" alt="Grouped issue list with status glyphs, priority icons and labels"> | <img src="Linear/docs/screenshots/issue-detail.png" width="240" alt="Issue detail with properties rail, activity feed and comments"> | <img src="Linear/docs/screenshots/board.png" width="240" alt="Board with columns from the current grouping"> |

The colours are **measured from the running product, not the marketing site** —
almost every Linear hex in circulation belongs to linear.app rather than the
app. The status glyph's progress wedge uses radius 1.94, not 2, a 3% shortfall
that stops it closing into a seamless disc. Manual ordering is a
fractional-index string rather than Linear's float, which exhausts double
precision after about fifty drags into the same gap and then silently stops
holding its order.

`pnpm install && pnpm run dev` and it runs — Postgres compiled to WebAssembly, so
there is no database to install, and the same SQL runs on Neon when deployed.

Next.js · 1,314 unit tests · 9 e2e permission tests · a 48×8 authorization
matrix the compiler proves exhaustive. Built from six parallel research lanes,
then seven parallel build slices.

**[Read the README →](Linear/README.md)** ·
[Spec](Linear/SPEC.md) · [Decisions](Linear/DECISIONS.md) · [Research](Linear/research)

---

## [super-smash](super-smash) — David-Smash: Super Smash Bros. Ultimate, in the browser, online

> **eight fighters, one keyboard, sixty frames a second**

**Live: [david-smash.leaders-game.workers.dev](https://david-smash.leaders-game.workers.dev)** · two players online by room code, keyboard or gamepad.

A rebuild of [Super Smash Bros. Ultimate](https://www.smashbros.com)'s versus mode — the
brawl, which is the mode that has carried across every game in the series since 1999 and is
the one nearly everybody actually plays. The knockback equation is Ultimate's, the stage
geometry is Kurogane Hammer's, and the frame data comes out of the game's own decompiled
scripts.

| Character select | The match | Stage select |
|---|---|---|
| <img src="super-smash/docs/screenshots/character-select.png" width="240" alt="Character select: a portrait grid ordered by fighter number, with sheared player panels below"> | <img src="super-smash/docs/screenshots/match.png" width="240" alt="Two fighters on Battlefield with the damage HUD below"> | <img src="super-smash/docs/screenshots/stage-select.png" width="240" alt="Stage select with the Normal / Battlefield / Omega toggle"> |

Every fighter is **drawn from code** — a bone hierarchy of capsules and circles — because
there is no legitimate way to obtain Nintendo's art, and because every open-source Smash
clone that tried to ship real sprites stalled on making them. Every sound is synthesised
from oscillators. Nothing in the repository is an asset.

It also does one thing the original does not: **rollback netcode**, online. Ultimate is
delay-based. Two browsers meet through a room code in a Cloudflare Durable Object, then play peer
to peer over WebRTC, with Cloudflare TURN when no direct path exists — and on shared WiFi, ICE
prefers the LAN route on its own, so two laptops in one room get a sub-10ms path for free.

Next.js · a pure fixed-point simulation with a test that fails the build on `Math.random` ·
2,597 unit and property tests · 20 e2e, three of them two browsers playing online · rollback
verified against a ground-truth run at six link conditions. Built from eight parallel research
lanes, then six parallel build slices.

**[Read the README →](super-smash/README.md)** ·
[Spec](super-smash/SPEC.md) · [Decisions](super-smash/DECISIONS.md) · [Research](super-smash/research)

---

## [fake-phone](fake-phone) — a staged incoming call, for when you feel unsafe

> **never feel alone**

A personal-safety web app that replicates the iOS and Android phone call screens,
plus a live-stream mode over the real camera. Open it and a call arrives; to
anyone watching, someone knows where you are and is on the way.

| iOS incoming | iOS in-call | Android swipe-to-answer |
|---|---|---|
| <img src="fake-phone/docs/screenshots/ios-incoming.png" width="240" alt="iOS incoming call screen"> | <img src="fake-phone/docs/screenshots/ios-in-call.png" width="240" alt="iOS in-call screen with mute engaged"> | <img src="fake-phone/docs/screenshots/android-incoming.png" width="240" alt="Android swipe-to-answer screen"> |

| Home / settings | Live-stream mode | Delayed ring |
|---|---|---|
| <img src="fake-phone/docs/screenshots/home.png" width="240" alt="Home and settings screen"> | <img src="fake-phone/docs/screenshots/live-streaming.png" width="240" alt="Live stream mode with viewer count and comments"> | <img src="fake-phone/docs/screenshots/ring-countdown.png" width="240" alt="Ring delay countdown"> |

Next.js · three voice tiers (silent / scripted / AI-ready) · installable PWA ·
363 unit tests · 89 e2e across mobile Safari, mobile Chrome and desktop.
Built from six parallel research lanes, then six parallel build slices.

**[Read the README →](fake-phone/README.md)** ·
[Spec](fake-phone/SPEC.md) · [Decisions](fake-phone/DECISIONS.md) · [Research](fake-phone/research)

---

## [bet](bet) — a private, friend-first prediction market

Play-money prediction markets for small groups, priced with Hanson's LMSR rather
than an order book, because a central limit order book with six participants is
an empty book.

**[Read the README →](bet/README.md)** ·
[Spec](bet/SPEC.md) · [Decisions](bet/DECISIONS.md) · [Research](bet/research)

---

## [dollar-pixels](dollar-pixels) — the Million Dollar Homepage, at $1 for nine pixels

> **$1 buys nine pixels**

A rebuild of the 2005 page that sold a million pixels at a dollar each. This one
sells them in blocks of nine — a 3 × 3 square for a dollar — on a 400 × 400 block
grid, and adds the thing the original could not: you can buy a page of your own.

| The wall | Selecting blocks | Making a page |
|---|---|---|
| <img src="dollar-pixels/docs/screenshots/the-wall.png" width="240" alt="The wall: a 400 by 400 block grid, a quarter sold"> | <img src="dollar-pixels/docs/screenshots/selecting.png" width="240" alt="Dragging a rectangle of blocks with the price shown live"> | <img src="dollar-pixels/docs/screenshots/new-page.png" width="240" alt="Creating an unlisted or premium page"> |

The grid is 1200 × 1200 rather than the original's 1000 × 1000 because 1000 is not
divisible by three — a nine-pixel block cannot sit on that canvas without being
split. Blocks carry a caption and artwork but no link, which is the one part of
the original deliberately not rebuilt: a 2017 study found 547 of its links dead,
and the surviving mirror has quietly rewritten 1,164 more to archive snapshots.

Play money by default, with Stripe one environment variable away — both settle
through the same code, so the switch is not a leap of faith. Unlisted pages cost
$10 and come with 69 free blocks; premium pages cost half the grid's face value
and pay their creator for every block anyone buys on them.

Next.js · canvas renderer with O(1) hit-testing · ports for storage and payment ·
414 unit and property tests · 30 e2e across desktop and mobile.
Built from five parallel research lanes, then five parallel build slices.

**[Read the README →](dollar-pixels/README.md)** ·
[Spec](dollar-pixels/SPEC.md) · [Decisions](dollar-pixels/DECISIONS.md) · [Research](dollar-pixels/research)

---

## [youtube](youtube) — the video platform, with the transcoding moved to the uploader

> **the server never opens a codec**

A rebuild of [YouTube](https://www.youtube.com)'s core: upload, an adaptive player,
channels, subscriptions, playlists, threaded comments, search, a recommender, watch
history, Shorts, and Content ID.

| Home | Watch |
|---|---|
| <img src="youtube/docs/screenshots/replica-home-1920.png" width="240" alt="Home feed: three columns of cards with the guide rail expanded"> | <img src="youtube/docs/screenshots/replica-watch-1920.png" width="240" alt="Watch page: player, metadata, comments and the related sidebar"> |

The bet is one line long: **the uploader's browser encodes the whole rendition ladder
before anything is sent.** Transcoding scales with uploads rather than with revenue, so
it moves to the one machine already idle and already holding the file — and the expensive
part of the system then does not exist. No queue, no worker pool, no backlog.

Everything between `VideoEncoder`'s output and a playing video is written here: an MP4
demuxer, a hand-written fMP4 muxer, an HLS packager, and an MSE player with its own ABR.
No `ffmpeg.wasm`, no `mp4box.js`, no `hls.js`. Content ID is Wang's landmark
fingerprinting, with a match threshold derived from 3,086 leave-one-out pairs rather than
chosen. Every video is synthetic, generated at seed time through the real WebCodecs path.

Next.js · 2,227 unit tests · 38 e2e specs across three browser projects · a 23-table
schema on Postgres compiled to WebAssembly. Built from nine parallel research lanes, then
twelve parallel build slices, then four rounds of codex review that returned seventy
findings — including a client-reference bug none of the unit tests could see and a
database singleton that Next instantiated twice.

**[Read the README →](youtube/README.md)** ·
[Spec](youtube/SPEC.md) · [Decisions](youtube/DECISIONS.md) · [Research](youtube/research)
