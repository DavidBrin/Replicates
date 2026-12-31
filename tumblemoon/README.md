# Tumblemoon

> **one pangolin, one button, and dawn on its heels**

An original one-button game for the browser. A pangolin is rolling home over moonlit
hills, and the sun is coming up behind it. **Hold** to curl into a ball and race down a
slope; **let go** to uncurl and float off the crest. Come down on a slope that matches
your fall and you keep your speed. Every land ends in a long slide, a ramp and water:
carry your speed over it or go under. When dawn catches up, the pangolin yawns, lies down
and sleeps.

It belongs to the momentum-hill family that *Wavespark* and *Tiny Wings* made famous,
and shares only the genre's mechanic with them (D1). It looks like a hand-pulled linocut
print and sounds like a kalimba.

![Rolling through three lands, leaping the water, and falling asleep at sunrise](docs/tumblemoon.gif)

| Title | The coach, first run | Between two prints |
|---|---|---|
| <img src="docs/screenshots/title.png" width="280" alt="Title: the hand-cut logo with a crescent and a full moon for the two Os, the menu on the left and the pangolin rolling on the right"> | <img src="docs/screenshots/coach.png" width="280" alt="Aloe Valley: the words Let go above the pangolin and small arrows marking the slope to hold on"> | <img src="docs/screenshots/leap.png" width="280" alt="A leap over water, with the blue print of Aloe Valley on the left and the plum print of Protea Hills starting beside it"> |

| The long slide | Too slow for the water | Moonstruck |
|---|---|---|
| <img src="docs/screenshots/signpost.png" width="280" alt="A signpost with waves on it at the top of a long slide, the word Hold over the pangolin, and the ramp at the far end"> | <img src="docs/screenshots/water.png" width="280" alt="The pangolin asleep on its back in the water beside the result: Too slow off the ramp. The water got you."> | <img src="docs/screenshots/moonstruck.png" width="280" alt="Moonstruck: the print turned to its negative, pale ground under a dark sky"> |

| Dawn | Asleep |
|---|---|
| <img src="docs/screenshots/dawn.png" width="280" alt="Dawn: a cut sunburst in pink and persimmon filling the left of the sky"> | <img src="docs/screenshots/result.png" width="280" alt="The result screen, the sky full of sunrise and the pangolin asleep"> |

## Play

**https://tumblemoon-david.vercel.app**, or on your own machine:

```bash
pnpm install
pnpm run dev        # http://localhost:3600
```

`pnpm run build` writes one self-contained `dist/index.html` with fonts, art, sound and
code inside it. It needs no server and no network. A push to `main` deploys it.

| | Keyboard | Mouse or touch | Gamepad |
|---|---|---|---|
| Hold | `Space`, `Enter`, arrows, `W`, `S`, `X`, `J` | press anywhere | any face button |
| Pause | `Esc` or `P` | the pause button | |
| Mute | `M` | the speaker button | |

On a phone the game is always wide: turn the phone on its side, even with rotation locked.

**Roll** is the main game: new hills every time. **Tonight's trail** is the same hills
for everyone on the same date, and races the ghost of your best run today. **Stroll** has
no dawn and no score.

Three smooth landings in a row make you *moonstruck*: the print flips to its negative and
points double. Fireflies come in strings and dew gives a push.

**The water.** A signpost marks the top of the long slide that ends every land. Hold all the
way down, let go on the ramp, and you clear it, however slowly you arrived. Fall short with
speed and you skip, lose most of it and paddle out while dawn gains. Meet the water without
speed from the ramp and the run is over.

**Dawn and the clouds.** Dawn and the whole world get faster as a run goes on, music
included. Rising above the clouds pushes dawn back and slows it. It never catches you in the
air, only once you are down, and in the end it always wins.

Goals come in four pages of
three; each finished page raises the score multiplier, and three of them unlock an ink
for the pangolin. The moon in the sky shows tonight's real phase.

## How it is made

- **The rules are a pure function of a seed and one button.** `src/engine` steps at
  120 Hz, imports nothing and never reads a clock. That is why a ghost is only a list of
  the ticks where the button changed, and why a test can check that it repeats a run to
  the last bit.
- **Tuned by simulation, then drawn.** `pnpm run simulate` plays eight kinds of player
  over forty seeds. The median run is 15 s if you never press, 31 s for a casual player,
  72 s for a good one and 129 s for a perfect one (D5, D13).
- **The leap is a promise with a test.** However a player comes to the slide, there is a
  moment to press and a moment to let go that clears the water, usually with half a second
  to spare. Tests search for it from many arrivals and from a standstill.
- **The coach was measured too.** It speaks a tenth of a second early, so that someone who
  needs a fifth of a second to react clears the first water every time in simulation.
- **Flat ink only.** No gradients, blur or glow. Tone comes from one shape, the tapered
  gouge. Nothing in the folder is an image or a sound file apart from these screenshots;
  the two typefaces are the only assets.
- **Next print, please.** Each land has its own inks, and its sky begins where its ground
  does, so the next print slides in beside the last as you leap.

| Path | What it is |
|---|---|
| [`SPEC.md`](SPEC.md) | Rules, every control, the look, architecture |
| [`DECISIONS.md`](DECISIONS.md) | D1 to D14, each with its reason |
| [`research/`](research) | What was looked up first, with sources |
| `src/engine/` | Terrain, physics, scoring, the bot and the coach |
| `src/render/` | `inks`, `carve`, `camera`, `keepout` (where words may go), and the two painters: `world/` and `cast/` |
| `src/audio/` | Kalimba voice, noise beds, the generative piece |
| `src/ui/` | HTML menus and HUD, the logo |
| `src/progress/` | Goals, multiplier, inks |
| `src/game/` | The session that ties it together |
| `preview/` | Bench pages for art, interface and sound |

## Checks

```bash
pnpm run verify            # typecheck, lint, unit tests
pnpm run test:e2e          # every control, desktop and phone both ways up
pnpm run test:e2e:capture  # rewrites docs/screenshots
```

**Verified.** 192 unit and property tests and 74 browser runs across desktop Chrome and a
Pixel 7 viewport, upright and turned, covering every control in the spec, a full run to sleep, a run ended by water, pausing on
blur, saved progress and the ghost, and that no text ever covers the pangolin (D14). In Chrome on an M5 Max at 1512x827 and double
density, the title ran at a median of 8.3 ms a frame. The built file was also driven
through every screen in Safari's engine (Playwright WebKit), including inside a sandboxed
frame where storage is blocked. One Claude review found ten defects and codex found eight
more in its full pass and one in its confirmation; all were fixed except two that were
declined with reasons (D11). The new rules for dawn and water (D12) had their own Claude
review.

**Not verified.** Nobody has listened to it yet: sound levels were measured, taste was
not. It has not been played on a real phone, in Safari by hand, or with a real gamepad,
and the balance rests on simulated players and one person's impressions.

## Credits

Typefaces: Londrina Solid by Marcelo Magalhães and Alegreya Sans by Juan Pablo del Peral,
both under the SIL Open Font License. *Tiny Wings* is by Andreas Illiger and *Wavespark*
by Nathan McCoy; this game is affiliated with neither.
