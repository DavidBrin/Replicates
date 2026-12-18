# 02 — Visual Style, Palette, Characters, Font, Rendering and Naming

Research lane 2 for **Catfish Caper** (working title), 2026-12-18. Fetched against the Pan Docs
hardware reference, the `pret/pokered` disassembly (read for *behaviour descriptions only* — nothing is
copied), MDN, Lospec, Wikipedia, Google Fonts metadata and several trademark/store indexes.

> **This is an original game.** It is an arcade maze-chase with its own name, cast, art, palette and
> levels. Early Game Boy Color era games (the Red/Blue/Yellow and Gold/Silver/Crystal generation) are
> cited as **a period look and a set of interface conventions**, never as a source of assets. No sprite,
> font, palette, tile, icon, logo, name or sound from any Nintendo / Game Freak / Creatures title is
> used or traced. Every pixel in this project is drawn from code (string-array sprite maps rendered to
> canvas); the sprite studies in §4.7 were drawn for this project.

Confidence tags follow the sibling research notes: **HIGH** (read at the source), **MEDIUM**
(secondary source or reasoned inference), **LOW** (from memory / could not be verified). Where a source
could not be fetched I say so in §9.

---

## 0. TL;DR — the decisions this lane recommends

| Topic | Recommendation |
|---|---|
| Look | Flat-filled, 1-px dark-outline, 3-tone sprites on an 8×8 tile grid; 2-frame animation; no gradients, no alpha, no rotation, integer positions. Game Boy Color era, not Game Boy Advance. |
| Internal resolution | **160 × 200** (20 × 25 tiles of 8×8): 2 tile-rows of HUD, a maze of up to 19 × 21 tiles, 2 tile-rows of lives/bonus strip. Portrait-first. |
| Actor size | 16 × 16 sprite canvas, **12 × 12 visible body**, on an 8-px logic lattice; wall art inset so the drawn lane is ~12 px. |
| Scaling | Offscreen 160×200 canvas → visible canvas sized to an **integer multiple of device pixels**, `imageSmoothingEnabled = false`, plus `image-rendering: pixelated` as belt and braces. |
| Palette | Own 15-bit (RGB555-snapped) palette, 8 BG + ~12 sprite 4-colour palettes (§3). Shared dark-violet ink `#181039`. Orange tabby hero with teal tail on deep blue water; four sharks slate / violet / green / rust. |
| Colour-blind safety | Colour is only the *third* cue. Silhouette and markings differ per shark; frightened state changes colour **and** eyes **and** tail. Measured CIEDE2000 ≥ 9 between all actor colours under protan/deutan/tritan simulation (§3.5). |
| Font | Hand-drawn **5×7 glyphs in 8×8 cells**, bitmap-blitted (data in §5.3). OFL pixel fonts are the fallback. |
| Title | **Catfish Caper** — no game, app or trademark with that exact title found; the pun is literal. Fallback if you want the cleanest search results: **Tabby Tide**. Avoid **Reef Runner** (taken, including the `reef-runner.vercel.app` subdomain). |
| Names | Hero **Tidbit**; sharks **Gnash** (great white), **Mallet** (hammerhead), **Jag** (tiger), **Nub** (nurse). |

---

## 1. Hardware look of the Game Boy / Game Boy Color era

We do **not** emulate the hardware. But the look is a *consequence* of these limits, so the limits are
the style guide.

| Fact | Value | Source |
|---|---|---|
| Screen | 160 × 144 px (= 20 × 18 tiles); ~59.73 Hz | [Pan Docs: Specifications](https://gbdev.io/pandocs/Specifications.html) **HIGH** |
| Colour depth (CGB) | 15-bit RGB, 32,768 colours; "RGB555 … three 5-bit components"; bit 15 ignored | [Pan Docs: Specifications](https://gbdev.io/pandocs/Specifications.html), [Palettes](https://gbdev.io/pandocs/Palettes.html) **HIGH** |
| DMG (original) | 4 shades (greens); one BG palette, two OBJ palettes (BGP/OBP0/OBP1); for OBJ "color index 0 is transparent" | [Pan Docs: Palettes](https://gbdev.io/pandocs/Palettes.html) **HIGH** |
| CGB palettes | "8 palettes for the background (and Window), and 8 for OBJs", 4 colours each (2 bytes × 4 × 8 = 64 bytes per CRAM bank) | [Pan Docs: Palettes](https://gbdev.io/pandocs/Palettes.html) **HIGH** |
| OBJ transparency | "Color #0 is never used, as it's always transparent" → a sprite has **3 visible colours** | [Pan Docs: Palettes](https://gbdev.io/pandocs/Palettes.html); [wiki: Palette Limitations](https://www.github.com/AmateurPanda92/pokemon-rby-dx/wiki/Palette-Limitations) **HIGH** |
| Colours on screen | "up to 56" with standard methods (8 × 4 BG + 8 × 3 OBJ), often fewer because black/white repeat | [wiki: Palette Limitations](https://www.github.com/AmateurPanda92/pokemon-rby-dx/wiki/Palette-Limitations) **MEDIUM** (fan wiki; arithmetic checks out) |
| Tiles | 8 × 8 px, 2 bits/pixel, 16 bytes/tile; 384 tiles per VRAM bank (768 on CGB) | [Pan Docs: Tile Data](https://gbdev.io/pandocs/Tile_Data.html) **HIGH** |
| Tile maps | Two 32 × 32 maps (256 × 256 px); the 160 × 144 window scrolls over it; the Window layer is a fixed, non-scrolling overlay (a natural fit for text boxes — that use is my inference) | [Pan Docs: Tile Maps](https://gbdev.io/pandocs/Tile_Maps.html) **HIGH** |
| Sprites (OBJ) | 8 × 8 or 8 × 16; max **40 per screen, 10 per scanline**; the 11th on a line simply doesn't draw | [Pan Docs: OAM](https://gbdev.io/pandocs/OAM.html) **HIGH** |
| Per-sprite palette | Each OBJ picks one of OBP0–OBP7 (CGB); a 16×16 character is 4 OBJ tiles and *each tile can pick a different palette* | [Pan Docs: OAM](https://gbdev.io/pandocs/OAM.html) **HIGH** |

### 1.1 What the limits produce, and what "reads as GBC"

1. **16 × 16 characters made of 2 × 2 tiles.** The overworld cast in the early Pokémon games is exactly
   that: the disassembly loads each walking character as a **12-tile standing block plus a 12-tile
   walking block** ([`map_sprites.asm`](https://raw.githubusercontent.com/pret/pokered/master/engine/overworld/map_sprites.asm)),
   i.e. 3 facings × 4 tiles, with the 4th facing mirrored (the mirroring is **MEDIUM** — the file lists
   separate left/right constants, [`sprite_data_constants.asm`](https://raw.githubusercontent.com/pret/pokered/master/constants/sprite_data_constants.asm),
   but doesn't show the art). Movement there is on a 2×2-tile grid ([Data Crystal notes](https://datacrystal.tcrf.net/wiki/Pok%C3%A9mon_Red_and_Blue/Notes)).
2. **3 colours + transparent per sprite palette** → every character is *outline + base + one light*.
   Shading is a highlight cluster and a darker edge, not a ramp. A general pixel-art shading tutorial
   makes the same point: decide a light direction, show light and shadow areas, and ask whether one more
   ramp step does the job before dithering ([Adafruit pixel-art fundamentals](https://learn.adafruit.com/makecode-arcade-pixel-art-sprites/pixel-art-fundamentals)) **MEDIUM**.
3. **Palettes per tile group, not per pixel** → flat colour regions; a coral wall is one palette, the
   water another, and neither bleeds into the other.
4. **Few sprites per line** → characters are chunky and sparse; we will not emulate the 10-per-line
   limit (we have at most 1 hero + 4 sharks + a few items) but we keep the *sparseness*.
5. **No alpha, no rotation, no sub-pixel movement** → fades are done by stepping through palettes
   (the transition code below literally "cycles the background palette through several shades"),
   rotated poses are hand-drawn, positions are integers.

**Style rules for the build lane (checklist):**

- 1-px ink outline in a hue-shifted dark (`#181039`), never anti-aliased, never pure black on water.
- ≤ 3 visible colours per sprite palette (base, light, ink). Eye whites reuse the "light" colour.
- Head ≈ 40–50 % of sprite height (chibi), eyes 1×2 or 2×2 px with an optional 1-px highlight, limbs ≥ 2 px.
- Animation = 2 frames, swapped every 8–10 game frames at 60 fps (6–7 Hz), plus a 1-px body bob.
- No gradients, alpha blending, smoothing, sprite rotation or fractional positions anywhere.
- Dither only inside *pattern tiles* (water, sand); never on characters.
- An automated palette test (§3.6) enforces the lattice, the colour counts and the contrast numbers.

---

## 2. Early-Pokémon-era conventions → original ocean equivalents

Conventions are interface patterns, not protected expression; each row says what the pattern *is in
words* and what **our own** version looks like.

| # | Convention (described, not copied) | Evidence | Our ocean equivalent |
|---|---|---|---|
| 1 | **Animated water tile by shifting pixels.** One background tile is rewritten as the frame counter ticks: the update only runs when a counter reaches **20**, then an 8-step cycle rotates the tile's rows **one pixel right for 4 steps, then one pixel left for 4 steps** (bits wrap around), so the water "shimmers" | [`home/vcopy.asm`](https://raw.githubusercontent.com/pret/pokered/master/home/vcopy.asm) **HIGH**; also [Data Crystal](https://datacrystal.tcrf.net/wiki/Pok%C3%A9mon_Red_and_Blue/Notes) (water tile rotates left/right) | **Caustic tile:** a 8×8 lane-water tile with 2–3 light diagonal ticks (`#103984`, `#296bbd` on `#08215a`); shift 1 px horizontally every **20 frames**, ping-pong over 8 steps. Cost: one tile, no timers beyond a frame counter. |
| 2 | **Flower/grass pattern swap.** A second tile cycles **three frames in a four-step pattern** (frame 1 held for two steps, then frames 2 and 3) on the same 20-frame gate | same file **HIGH** | **Kelp / anemone sway** on decorative border tiles: frames A, A, B, C every 20 frames. |
| 3 | **Tile-block world.** Maps are composed of 4×4-tile blocks (32×32 px); the player moves on a 2×2 tile grid | [Data Crystal](https://datacrystal.tcrf.net/wiki/Pok%C3%A9mon_Red_and_Blue/Notes) **HIGH** | Maze logic on an **8-px lattice**; walls authored as 8×8 coral tiles, assembled from a handful of 16×16 "reef block" stamps so the maze looks hand-built rather than outlined. |
| 4 | **Two-pose walk cycle.** A standing pose and a walking pose per facing (the walking block is loaded separately); the character visibly bobs | [`map_sprites.asm`](https://raw.githubusercontent.com/pret/pokered/master/engine/overworld/map_sprites.asm) **HIGH** (blocks), bob **LOW** (memory) | **Tail-flap cycle:** 2 frames (tail up / tail down) + 1-px body bob on frame B; mouth closed on A, open on B; flip toggles every 8 px of travel (one tile). |
| 5 | **Dialog box.** A bordered box built from corner/edge tiles at the bottom of the screen; text on two lines with a blank row between (rows 14 and 16 of 18); typed one character at a time with a short per-character delay; a **blinking down-arrow in the lower-right** waits for a button; pressing A/B skips delays | [`home/text.asm`](https://raw.githubusercontent.com/pret/pokered/master/home/text.asm) **HIGH** (layout, arrow, delays). The white fill and thick double border are **MEDIUM** — from memory, a fetch of the Bulbapedia pages returned HTTP 403. | **Bubble box:** paper fill `#fff7de`; border = 1-px ink `#101039` + 1-px `#5a73b5` + 1-px `#b5c6ef` ring (a "thick double border" in three steps); corners clipped 1 px; two tiny bubble pixels top-right; text `#101039`. A bobbing **bubble** (3×3 px, 2 frames) replaces the down-arrow. 20 columns × 2 lines, typewriter at 2 frames/char, A/B/tap skips. Used for READY!, LEVEL n, GAME OVER and tutorial lines. |
| 6 | **Menu cursor.** A small solid right-pointing marker beside the selected row (A confirms, B cancels) | [StrategyWiki controls](https://strategywiki.org/wiki/Pok%C3%A9mon_Red_and_Blue/Controls) **MEDIUM** (controls), marker shape **LOW** | **Fish cursor:** a 7×5 right-pointing fish (ink + cream), bobbing 1 px every 30 frames. Fallback: a plain ▶ triangle. |
| 7 | **Battle-intro transitions.** A flash (the background palette cycles through shades), then one of several full-screen wipes chosen by conditions (trainer vs wild, enemy ≥ 3 levels stronger, dungeon): double circle, circle, spiral inward/outward, shrink, split, vertical stripes, horizontal stripes; most end by setting all palettes black | [`battle_transitions.asm`](https://raw.githubusercontent.com/pret/pokered/master/engine/battle/battle_transitions.asm) **HIGH** | **Event-keyed tile wipes**, all operating on the 20×25 tile grid (set tiles to the abyss colour, no alpha): *Level start* = tide wipe (a wavy edge sweeps right-to-left) or spiral inward; *Level clear* = 4-step palette flash, then shrink (bands close from top/bottom); *Death* = split (top and bottom halves slide apart); *Game over* = shark-bite (two zigzag tooth rows close to the centre); *Title → game* = double-circle iris. Choose by event the way the source chooses by battle conditions. |
| 8 | **Emotion bubbles.** Three emotes (shock, question, happy); each is a 2×2-tile sprite drawn above the character for **60 frames**, static (no bob) | [`emotion_bubbles.asm`](https://raw.githubusercontent.com/pret/pokered/master/engine/overworld/emotion_bubbles.asm) **HIGH** | **"!"** above a shark when it switches to chase (20–30 frames, non-blocking — a maze must not freeze for 60), **"?"** when it loses you, a tiny **"♪"/heart** over the hero on a bonus. Bubble shape: white ellipse, ink outline, 1-px tail. |
| 9 | **HP bar that recolours as it drains.** Battle HUD with a short bar whose colour steps (green → yellow → red) at thresholds | memory **LOW** | **Catnip meter:** a 24-px bar labelled `PWR` under the HUD while power is active; green > 50 %, gold 20–50 %, coral < 20 %; at < 20 % the sharks begin their flash. |
| 10 | **Title screen.** Big logo up top, a hero sprite/mascot mid-screen, a blinking start prompt, a small copyright line at the bottom | memory **LOW** (the Bulbapedia title-screen pages were not retrievable) | **Title:** 16-px chunky letters `CATFISH` over `CAPER` in coral/cream with ink outline; Tidbit swims across the lane water with Gnash's fin trailing two tiles behind; bubbles rise; `PRESS START` blinks 30 frames on / 30 off; bottom line `AN ORIGINAL GAME`. |
| 11 | **Per-area palette sets.** Different maps/areas re-colour the same tiles | Pan Docs per-tile palette attribute **HIGH** | **Level themes** swap only the wall palette and water palette: Reef (BG1 coral), Kelp Forest (BG3), Sunken Hull (BG2 sand/wood), Trench (darker water, teal walls). Same tiles, 4 palette rows. |
| 12 | **Palette-step fades.** Fade to white/black in 3–4 steps, not a smooth ramp | `battle_transitions.asm` ("palette cycles through several shades") **HIGH** | `fadeStep(n)` with n ∈ {0,1,2,3}: each palette colour is lerped toward white/black and **re-snapped to the RGB555 lattice** per step. |

---

## 3. Palette

### 3.1 Research: real constraints and reference palettes

- **Hardware constraint:** every colour is RGB555; we'll store hex values that are exactly on the
  5-bit lattice (`v8 = (v5 << 3) | (v5 >> 2)`), so the palette *could* be loaded into a real GBC
  (Pan Docs, §1).
- **Palettes consulted for taste (nothing copied).** Lospec shows **no licence on any of these pages**;
  community consensus is that palettes are not copyrightable and credit is courtesy, but that is a
  forum opinion, not a licence ([itch.io thread](https://itch.io/post/8583183)). Because we hand-built
  ours (§3.2), none of these is a dependency.

| Palette | Author | Colours | Terms shown | Note |
|---|---|---|---|---|
| [Kirokaze Gameboy](https://lospec.com/palette-list/kirokaze-gameboy) | Kirokaze | 4: `#332c50 #46878f #94e344 #e2f3e4` | none stated | Typical 4-colour DMG-style set; reference for "dark violet-blue ink" |
| [Ice Cream GB](https://lospec.com/palette-list/ice-cream-gb) | Kerrie Lake | 4: `#7c3f58 #eb6b6f #f9a875 #fff6d3` | none stated | Warm coral/peach ramp — close in spirit to our coral wall ramp |
| [2bit demichrome](https://lospec.com/palette-list/2bit-demichrome) | Space Sandwich | 4: `#211e20 #555568 #a0a08b #e9efec` | none stated (page links to Terms) | Monochrome fallback if we ever add a "DMG mode" |
| [Sweetie 16](https://lospec.com/palette-list/sweetie-16) | GrafxKid | 16 | none stated | Hue-shifted ramps; informed the idea of a violet-tinted darkest colour |
| [Resurrect 64](https://lospec.com/palette-list/resurrect-64) | Kerrie Lake | 64 | no licence; author replied "Absolutely!" to a commercial-use comment (not a licence) | Large general palette; not needed |
| [Pokemon (SGB)](https://lospec.com/palette-list/pokemon-sgb) | uncredited | 4: `#181010 #84739c #f7b58c #ffefff` | none stated | Taken from a Nintendo game — **do not use** |
| Lospec "gameboycolor" tag ([list](https://lospec.com/palette-list/tag/gameboycolor)) | various | 8–64 | none | Several entries are extracted from commercial GBC games (Pokemon Crystal Legacy, Pokemon Puzzle Challenge, Hamtaro GBC, Survival Kids GBC 42) — **do not use** |
| Okabe–Ito (via [Wong 2011](https://www.nature.com/articles/nmeth.1618)) | Okabe & Ito | 8: `#E69F00 #56B4E9 #009E73 #F0E442 #0072B2 #D55E00 #CC79A7 #000000` | published as a colour-universal-design set | Used as the **colour-blind sanity reference**; hex list per [this summary](https://conceptviz.app/blog/okabe-ito-palette-hex-codes-complete-reference) **MEDIUM** |

### 3.2 Our palette (all hexes snapped to RGB555)

Notation: `T` = transparent (OBJ index 0). BG palettes are 4 full colours. The shared **ink** is
`#181039` (a dark violet, never pure black). Sprite palettes are `[T, ink, base, light]`.

**Background (tile) palettes**

| Palette | Colour 0 | Colour 1 | Colour 2 | Colour 3 | Use |
|---|---|---|---|---|---|
| BG0 Water | `#08215a` lane water | `#103984` mid | `#296bbd` caustic light | `#081842` abyss | Lanes, sea floor, page letterbox (`#081842`). Animated by shifting the caustic ticks (§2 row 1). |
| BG1 Reef wall | `#ffc6a5` highlight | `#ef6b7b` coral base | `#ad3973` shade | `#4a1042` outline | Walls, level theme 1 |
| BG2 Sand / hull | `#ffefbd` | `#efc67b` | `#b58c52` | `#5a3929` | Borders, title floor, theme 3 walls |
| BG3 Kelp | `#c6ef94` | `#52c66b` | `#21845a` | `#083939` | Seaweed decor, theme 2 walls |
| BG4 UI box | `#fff7de` paper | `#b5c6ef` | `#5a73b5` | `#101039` ink text | Dialog / menu boxes |
| BG5 Pellet tile | `#08215a` water | `#ffceb5` krill | `#ff8c73` krill shade | `#fff7e7` glint | The food dot sits on lane water |
| BG6 Surface | `#e7ffff` foam | `#8cd6ef` | `#3994d6` | `#185aa5` | Title-screen wave band |
| BG7 HUD bar | `#081842` | `#fff7de` text | `#ffd64a` score gold | `#39c6b5` label teal | Top/bottom strips |

**Sprite (OBJ) palettes** (`[T, ink, base, light]`)

| Palette | Ink | Base | Light | Notes |
|---|---|---|---|---|
| OBJ0 Mercat body (Option A, **recommended**) | `#181039` | `#ff9c31` orange tabby | `#ffefc6` cream | Stripes/eyes/nose are ink pixels |
| OBJ1 Mercat tail (A) | `#181039` | `#39c6b5` teal | `#b5f7e7` foam | The 2nd palette — legal on hardware because each 8×8 OBJ tile picks its own palette |
| OBJ10/11 Mercat Option B (cream cat, rose tail) | `#181039` | `#ffefce` / `#ff7bad` | `#ffc69c` / `#ffd6ef` | Weaker under colour-blind simulation (§3.5); keep as an unlockable alt skin, not the default |
| OBJ2 Slate (great white, **Gnash**) | `#181039` | `#8c9cc6` | `#f7f7ff` | White belly |
| OBJ3 Violet (hammerhead, **Mallet**) | `#181039` | `#a56bde` | `#efd6ff` | |
| OBJ4 Green (tiger, **Jag**) | `#181039` | `#84c673` | `#e7ffce` | Stripes are ink |
| OBJ5 Rust (nurse, **Nub**) | `#181039` | `#c66339` | `#ffdebd` | Deliberately not red/pink/cyan/orange-yellow (the genre's classic chaser colours) |
| OBJ6 Frightened | `#181039` | `#c6ceff` periwinkle | `#ffffff` | Same silhouette as the shark, spiral eyes |
| OBJ7 Frightened flash | `#181039` | `#ffffff` | `#c6ceff` | Swap OBJ6 ↔ OBJ7 every 8 frames in the last 2 s |
| OBJ8 Catnip (power item) | `#181039` | `#4ade73` | `#d6ffce` | Blinks green ↔ white |
| OBJ9 Bubble / fin trail | (no ink) `#7bbdef` | `#e7f7ff` | `#ffffff` | Un-outlined, like water |

**Power mode (hero):** swap the hero's ink for pale gold `#ffe7a5` (snap before use) and add 2 orbiting
glint pixels; it reads as a "glow" without alpha.

**Bonus items (ocean "fruit"):** clam shell → starfish → sand dollar → seahorse → crab → pufferfish →
anchor → golden fish. Each uses `[T, ink, base, light]` with a base hue that is **not** one of the four
shark hues or the pellet pink where possible; the build lane should pick them with the contrast script
in §3.6 (not specified here, to avoid shipping unchecked values).

### 3.3 Contrast checks (WCAG relative luminance; actors vs lane water `#08215a`)

| Element | Colour | Contrast ratio | L\* |
|---|---|---|---|
| Hero orange | `#ff9c31` | 7.31 | 73 |
| Hero teal tail | `#39c6b5` | 7.21 | 73 |
| Gnash (slate) | `#8c9cc6` | 5.59 | 65 |
| Mallet (violet) | `#a56bde` | 4.19 | 56 |
| Jag (green) | `#84c673` | 7.49 | 74 |
| Nub (rust) | `#c66339` | 3.81 | 53 |
| Frightened | `#c6ceff` | 9.94 | 84 |
| Frightened flash | `#ffffff` | 15.27 | 100 |
| Pellet (krill light) | `#ffceb5` | 10.72 | 86 |
| Catnip leaf | `#4ade73` | 8.71 | 79 |
| Coral wall base | `#ef6b7b` | 5.13 (3.64 vs mid water) | 62 |
| Ink vs water | `#181039` | 1.17 | 8 — outlines are *not* meant to separate from water; the bright fill does that |
| Water base vs mid / mid vs caustic | | 1.41 / 2.03 | intentionally subtle so shimmer never competes with pellets |

All actors clear the WCAG 1.4.11 non-text threshold of **3:1** against the lane (the lowest is Nub at
3.81). Text: dialog ink on paper **16.98**, HUD text on bar **16.08**, gold score **12.27**, teal label
**8.13**, ink on each shark base 4.48–8.79, box border on paper 4.31.

### 3.4 Why the palette looks like this

- **Dark, violet-tinted water, warm characters.** The hero is the only warm saturated orange on the
  screen; warm-on-blue is the most colour-blind-robust pairing (blue/yellow axis survives protan and
  deutan loss). Pellets are the only warm *pink-cream* at 2×2 px, so they never read as a character.
- **Coral walls are the only large pink/red area**, so a maze at a glance = pink blocks, blue lanes.
- **Sharks avoid orange, red/pink and cyan hues**, partly to avoid echoing other maze games'
  chaser colours and partly because orange is the hero's.
- **A 4-sharks-one-hero palette cannot be separated by colour alone under colour-blindness** (§3.5), so
  the cast is designed to be told apart by silhouette first.

### 3.5 Colour-blind check (method + numbers)

Method: CIEDE2000 between every pair of actor body colours (hero, tail, 4 sharks, frightened, flash),
under normal vision and the Machado 2009 severity-1.0 protanopia / deuteranopia / tritanopia matrices
([authors' page](https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html),
applied in linear sRGB). Tritan numbers are indicative only — that model's tritanopia handling is an
approximation ([colour-science docs](https://colour.readthedocs.io/en/latest/colour.blindness.html)).

| Vision | Smallest ΔE00 among all 8 actor colours | Closest pair |
|---|---|---|
| Normal | 14.3 | Gnash vs frightened |
| Protan | 9.2 | hero orange vs Jag green |
| Deutan | 10.9 | Gnash vs Mallet |
| Tritan (indicative) | 9.1 | hero tail vs Jag |

A ΔE00 of ~9–11 is "clearly different side by side" but **not** enough to identify a fast-moving
sprite, so redundancy is mandatory:

| Cue | Gnash (great white) | Mallet (hammerhead) | Jag (tiger) | Nub (nurse) |
|---|---|---|---|---|
| Silhouette | tall triangular dorsal fin, conical snout | T-shaped head, eyes at the tips | zigzag stripe pattern on the flank, wedge head | smallest; low rounded fins; barbels hanging from the snout |
| Marking | white belly with a jagged tooth line | pale belly, notch in the hammer | ink zigzag bars | none, but a long rounded tail |
| Lightness (L\*) | 65 | 56 | 74 | 53 |
| Size (body length in a 16 px box) | 15–16 | 15 | 15 | 12 |

Frightened sharks differ by colour (periwinkle, L\* 84), eyes (spiral/X), tail (wavy), a sweat-bubble
pixel, **and** the flash swap — four cues.

### 3.6 Implementation notes (and a test the palette module can carry)

```ts
const to5   = (v8: number) => Math.round((v8 * 31) / 255);
const from5 = (v5: number) => (v5 << 3) | (v5 >> 2);          // lattice value for a 5-bit channel
const onLattice = (hex: string) => /* every channel === from5(to5(channel)) */;
```

Suggested unit tests (the repo's engine/layering style): every hex is on the lattice; every OBJ palette
has exactly 3 visible colours + `T`; shared ink is identical across OBJ palettes; each actor base has
WCAG ≥ 3:1 against BG0 colour 0; the closest pair of actor colours has ΔE00 ≥ 8 under each simulated
deficiency (the numbers in §3.5, so a future palette tweak that breaks them fails the build); every
sprite map is 16 rows × 16 chars and uses only its declared palette indices.

---

## 4. Character design notes (all original)

### 4.1 The mercat hero — **Tidbit**

- **Silhouette:** a round cat head with two wide-set triangular ears, a short chibi torso and a fish tail
  that sweeps up and back behind it. Head ≈ 50 % of the 16×16 box so it reads at 3× scale.
- **Face (facing right, 3/4 view):** two 1×2 ink eyes, a cream muzzle, a 2-px ink nose, 2–3 cream
  **whisker pixels sticking out past the head outline** (they are the cat-ness signal at tiny size), an
  ink forehead stripe or two.
- **Tail:** teal (`#39c6b5`) with a foam highlight; a **forked** fin so the back of the sprite is
  visibly "fish", not "squirrel".
- **Colour:** Option A orange tabby + teal tail (recommended); Option B cream cat + rose tail (weaker for
  colour-blind players, alt skin only).
- **Views:** right (drawn), up (back view: ears, tail flapping), down (front view: face, forepaws); **left =
  horizontal mirror of right** (one drawing fewer).
- **Animation:** 2-frame swim (tail up / down, mouth closed / open, 1-px bob) = 6 drawings for 3 views;
  idle blink 1; **death 6 frames** (turn belly-up, spin, shrink into 3 bubbles that pop); **cheer 2 frames**
  for level clear.

### 4.2 Four sharks — silhouettes and personalities

| Shark | Species | Colour | Silhouette cue | Face | Behaviour hint (for the game-design lane) |
|---|---|---|---|---|---|
| **Gnash** | great white | slate `#8c9cc6` | tallest triangular dorsal fin; cone snout; white belly with a jagged "tooth line" ([Wikipedia](https://en.wikipedia.org/wiki/Great_white_shark): countershaded, cone-shaped snout, serrated triangular teeth, large triangular first dorsal fin) | black eye, toothy underbite | the direct chaser |
| **Mallet** | hammerhead | violet `#a56bde` | **T-shaped head** with an eye at each tip ([Wikipedia](https://en.wikipedia.org/wiki/Hammerhead_shark): head extended into a cephalofoil, eyes on either end) | two eyes far apart; the mouth sits under the head | the ambusher |
| **Jag** | tiger shark | green `#84c673` | **zigzag ink stripes** across the flank ([Wikipedia](https://en.wikipedia.org/wiki/Tiger_shark): dark tiger-like stripes, wedge-shaped head) | one eye, small smile | the patroller / fickle |
| **Nub** | nurse shark | rust `#c66339` | **smallest**, broad rounded head, **two rounded dorsal fins**, long rounded tail ([Wikipedia](https://en.wikipedia.org/wiki/Nurse_shark)); **barbels** hanging at the snout and very small eyes ([Florida Museum key](https://www.flmnh.ufl.edu/fish/Education/sharkkey/nurseshark.html)) | tiny eye, 2 barbel pixels | the slow, erratic one |

Each shark needs: **3 views × 2 frames** = 6 drawings (right drawn, left mirrored), a tail-flick as the
2-frame animation, and the same palette-swap/overlay system for the other states.

### 4.3 States (all share the shark's silhouette except "returning")

| State | Look | Frames |
|---|---|---|
| Hunting | own palette | 6 per shark |
| Spotted-you cue | white `!` emote bubble above, 20–30 frames, non-blocking | 1 (shared) |
| Frightened (hero has catnip) | OBJ6 periwinkle; spiral eyes; wavy tail; sweat-bubble pixel; moves slower | 2 (shared across sharks — silhouette-preserving overlay) |
| Frightened, ending | OBJ6 ↔ OBJ7 swap every 8 frames | 0 extra (palette only) |
| **Eaten / returning home** (the "eyes-only" analogue) | A **lone dorsal fin with two white periscope eyes** (pupils offset in the direction of travel) and a **2-pixel bubble trail**; the fin keeps the shark's body colour so you can still tell who it is; moves at double speed | 2 (fin wobble) |
| Revive at den | a short "pop" — 3 bubbles then the body fades in by palette steps | 3 (shared) |

### 4.4 Food, power item and hazards

- **Food (dots):** 2×2 px "krill" in `#ffceb5` with a 1-px shade; sits on BG5. At 5× scale it is a 10-px
  pip — readable, unmistakable against lane water (contrast 10.7:1). A 1-frame glint on every 4th
  pellet row is optional polish.
- **Power item:** an 8×8 **catnip sprig** (OBJ8), blinking green ↔ white every 8 frames; the hero gets a
  gold-ink glow and the sharks flee. (A pun: a mercat on catnip is fast and fearless.)
- **Bonus items:** clam shell, starfish, sand dollar, seahorse, crab, pufferfish, anchor, golden fish
  (1 frame each, 16×16 or 12×12 with outline), displayed in the bottom strip as a level-history row.
  A "crab" bonus may scuttle sideways 1 px per 2 frames for charm.
- **Lives:** mini mercat heads 8×8 in the bottom strip.
- **Score popups:** font glyphs (§5) in white with an ink drop-shadow, float up 1 px/frame for 30 frames.

### 4.5 Animation frame budget

| Asset | Drawings |
|---|---|
| Mercat: move 3 views × 2, idle 1, death 6, cheer 2 | 15 |
| Sharks: 4 × (3 views × 2) | 24 |
| Shared frightened (2), returning (2), revive (3), `!`/`?` bubbles (2) | 9 |
| Items: catnip 2, bonus 8, pellet 1, bubbles 3, lives icon 1 | 15 |
| Tiles: water 8 steps (shift of one tile), kelp 3, coral wall ~10, sand/floor ~6, UI box ~9 | ~36 |
| **Total ≈ 99 hand-authored pieces**, all as string-array maps. | |

### 4.6 How sprites are authored

A sprite is a 16-line array of 16-char strings: `.` transparent, `1` ink, `2` base, `3` light (and
`4`/`5` for the mercat's tail palette). A tiny loader turns each map + palette into an offscreen canvas
(one per palette, cached). The mirrored-left variants are generated, not stored. This keeps the whole game
as source with no image assets, which is what the sibling projects do.

### 4.7 Silhouette studies (drawn for this project; starting points, not final art)

Legend: `1` ink · `2` base · `3` light · `4` teal · `5` foam. Drawn programmatically with automatic
outlining and previewed on `#08215a`; at 16×16 the five silhouettes — cat+tail, tall fin, T-head, zigzag
stripes, low fins+barbels — are clearly distinct. The mercat study is rough (the tail should be longer
and the head rounder in final art).

```
MERCAT (frame A, facing right)    GNASH (great white)              MALLET (hammerhead)
.......1.....1..                  ................                 ................
......121111121.                  ................                 ................
.....12322222231                  ........11......                 ........1.......
.....12221222221                  .......1221.....                 .......121......
.....12222212221                  .......1221.....                 .......121.1111.
.....12222122121                  1....1122221....                 ......1221122221
.....12222122121                  21.11222222211..                 1..1112222122131
.....12222211223                  221222222222121.                 2112222222222221
....122222333313                  2222222222221221                 1222222222221121
.1.122222222213.                  2222222222233221                 1222222222222221
1511422222211...                  2212333331333331                 2213333333322221
144444222333....                  21.1333333133311                 21.3333333322131
14544423311.....                  1....1111221111.                 1....11221122221
144411111.......                  ........121.....                 .......121.1111.
4111............                  .........1......                 ........1.......
1...............                  ................                 ................

JAG (tiger)                       NUB (nurse)
................                  ................
................                  ................
........1.......                  ................
.......121......                  ................
.......1221.....                  ................
1...111222111...                  ......111.......
21.12221221221..                  ...1112221......
221212212122211.                  11122122221111..
1222211222122121                  221222222222221.
1222122122222221                  2212222222222121
2212333333333331                  2212222222222221
21.133333333333.                  2211233333333223
1...111122111.1.                  21..133333333213
........121.....                  1......111..113.
.........1......                  ................
................                  ................
```

---

## 5. Pixel font

### 5.1 Options

| Option | Licence | Notes |
|---|---|---|
| **Hand-drawn 5×7 in 8×8 cells (recommended)** | ours | Zero network, zero licence, blits crisply (canvas `fillText` anti-aliases even pixel fonts), monospace so text snaps to the tile grid like the original handhelds' tile-based text. |
| [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) | **SIL OFL 1.1**, CodeMan38, © 2012 The Press Start 2P Project Authors, reserved name ([metadata](https://raw.githubusercontent.com/google/fonts/main/ofl/pressstart2p/METADATA.pb)) **HIGH** | Arcade-style 8×8 grid; heavier than GB text; fine for the title card |
| [Silkscreen](https://fonts.google.com/specimen/Silkscreen) | **SIL OFL**, Jason Kottke ([metadata](https://raw.githubusercontent.com/google/fonts/main/ofl/silkscreen/METADATA.pb)) **HIGH** | All-caps, small; good for HUD labels |
| [Pixelify Sans](https://fonts.google.com/specimen/Pixelify+Sans) | **SIL OFL**, Stefie Justprince, © 2021 ([metadata](https://raw.githubusercontent.com/google/fonts/main/ofl/pixelifysans/METADATA.pb)) **HIGH** | Mixed case, friendlier; variable weight |
| Pixel Operator | **CC0 1.0** per [DaFont](https://www.dafont.com/pixel-operator.font?text=IT) (Jayvee Enaguas) **MEDIUM** — aggregators also print "Public domain / GPL / OFL"; confirm in the font's readme | Clean, 16-px-tall design |
| Fan-made "Pokémon-style" / "GB" fonts | derived from Nintendo glyphs | **Do not use.** |

OFL practicalities if we ever use one: ship the licence text with the font file and don't sell the font
alone; embedding in an app is allowed. Because we draw our own, none of this applies.

### 5.2 Rules for our font

- Glyph box 5 × 7, cell 8 × 8 (1-px right gap, 1-px bottom gap), monospaced; 20 chars per row at 160 px.
- Uppercase + digits + `! ? . , : ' - / + x ( ) % = < > *` (period-appropriate; the early handheld
  RPGs were mostly uppercase). Lowercase is a later, optional 5×5 + descenders set.
- Colours: ink on paper in boxes, `#fff7de` on `#081842` in the HUD, 1-px ink drop shadow on score popups.
- Text is blitted from a glyph atlas (one offscreen canvas per colour, built at load), never `fillText`.

### 5.3 The glyph data (hand-drawn for this project)

`#` = pixel on, `.` = off; 7 rows separated by `/`. Paste into `src/render/font.ts` and parse once.

```ts
export const GLYPHS: Record<string, string> = {
  A: ".###./#...#/#...#/#####/#...#/#...#/#...#",  B: "####./#...#/#...#/####./#...#/#...#/####.",
  C: ".###./#...#/#..../#..../#..../#...#/.###.",  D: "####./#...#/#...#/#...#/#...#/#...#/####.",
  E: "#####/#..../#..../####./#..../#..../#####",  F: "#####/#..../#..../####./#..../#..../#....",
  G: ".###./#...#/#..../#.###/#...#/#...#/.###.",  H: "#...#/#...#/#...#/#####/#...#/#...#/#...#",
  I: ".###./..#../..#../..#../..#../..#../.###.",  J: "..###/...#./...#./...#./...#./#..#./.##..",
  K: "#...#/#..#./#.#../##.../#.#../#..#./#...#",  L: "#..../#..../#..../#..../#..../#..../#####",
  M: "#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#",  N: "#...#/##..#/#.#.#/#..##/#...#/#...#/#...#",
  O: ".###./#...#/#...#/#...#/#...#/#...#/.###.",  P: "####./#...#/#...#/####./#..../#..../#....",
  Q: ".###./#...#/#...#/#...#/#.#.#/#..#./.##.#",  R: "####./#...#/#...#/####./#.#../#..#./#...#",
  S: ".####/#..../#..../.###./....#/....#/####.",  T: "#####/..#../..#../..#../..#../..#../..#..",
  U: "#...#/#...#/#...#/#...#/#...#/#...#/.###.",  V: "#...#/#...#/#...#/#...#/#...#/.#.#./..#..",
  W: "#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#",  X: "#...#/#...#/.#.#./..#../.#.#./#...#/#...#",
  Y: "#...#/#...#/.#.#./..#../..#../..#../..#..",  Z: "#####/....#/...#./..#../.#.../#..../#####",
  "0": ".###./#...#/#..##/#.#.#/##..#/#...#/.###.", "1": "..#../.##../..#../..#../..#../..#../.###.",
  "2": ".###./#...#/....#/...#./..#../.#.../#####", "3": ".###./#...#/....#/..##./....#/#...#/.###.",
  "4": "...#./..##./.#.#./#..#./#####/...#./...#.", "5": "#####/#..../####./....#/....#/#...#/.###.",
  "6": "..##./.#.../#..../####./#...#/#...#/.###.", "7": "#####/....#/...#./..#../.#.../.#.../.#...",
  "8": ".###./#...#/#...#/.###./#...#/#...#/.###.", "9": ".###./#...#/#...#/.####/....#/...#./.##..",
  "!": "..#../..#../..#../..#../..#../...../..#..", "?": ".###./#...#/....#/...#./..#../...../..#..",
  ".": "...../...../...../...../...../.##../.##..", ",": "...../...../...../...../.##../..#../.#...",
  ":": "...../.##../.##../...../.##../.##../.....", "'": "..#../..#../.#.../...../...../...../.....",
  "-": "...../...../...../#####/...../...../.....", "/": "....#/....#/...#./..#../.#.../#..../#....",
  "+": "...../..#../..#../#####/..#../..#../.....", x: "...../#...#/.#.#./..#../.#.#./#...#/.....",
  "(": "...#./..#../.#.../.#.../.#.../..#../...#.", ")": ".#.../..#../...#./...#./...#./..#../.#...",
  "%": "##..#/##..#/...#./..#../.#.../#..##/#..##", "=": "...../...../#####/...../#####/...../.....",
  "<": "...#./..#../.#.../#..../.#.../..#../...#.", ">": ".#.../..#../...#./....#/...#./..#../.#...",
  "*": "...../#.#.#/.###./#####/.###./#.#.#/.....",
};
// micro-icons (3×5 prompt bubble, 5×7 cursor): draw as small maps alongside; cursor ▶ fallback:
// "#.../##../###./####/###./##../#..."  (4×7)
```

Validated: all 53 glyphs are exactly 5×7, and a rendered preview of A, B, G, J, K, M, N, Q, R, S, W,
X, 0, 4, 6, 9, %, ?, * reads cleanly.

---

## 6. Crisp rendering on the web

### 6.1 Internal resolution

The maze is tall, a phone is tall, and a 160-px width is the handheld-native width. A literal 160×144
landscape would leave 16 rows once the HUD is removed — too small for a chase maze that must be
readable at a glance — and would need a scrolling camera that hides the sharks.

| Option | Pixels | Verdict |
|---|---|---|
| **A. 160 × 200 portrait (20 × 25 tiles)** | 160 × 200 | **Recommended.** HUD 16 px + maze 19×21 tiles = 152 × 168 (4 px margin each side for decor) + strip 16 px. Native 160 width. |
| B. 160 × 176 | 160 × 176 | Alternative if the maze is 19×19 (HUD 16 + maze 152 + strip 8) |
| C. 160 × 144 (true handheld) | 160 × 144 | Only with a scrolling camera; rejected |

Integer scale factors, measured in **device pixels** (`floor(min(availW·dpr / 160, availH·dpr / 200))`);
the CSS size is `160·s/dpr × 200·s/dpr`:

| Viewport (usable CSS px, dpr) | Scale | Canvas CSS size (160×200) |
|---|---|---|
| Desktop 1920×950, dpr 1 | 4× (fractional fit 4.75) | 640 × 800 |
| MacBook-class 1440×780, dpr 2 | 7× device = 3.5× CSS | 560 × 700 |
| Small laptop 1366×650, dpr 1 | 3× | 480 × 600 |
| iPhone 15 portrait 393×660, dpr 3 | 7× | 373 × 467 |
| iPhone SE portrait 375×550, dpr 2 | 4× | 320 × 400 |
| Mid Android portrait 412×760, dpr 2.625 | 6× | 366 × 457 |
| iPad portrait 820×1060, dpr 2 | 10× | 800 × 1000 |
| Phone landscape 852×330, dpr 3 | 4× | 213 × 267 (small — show a "rotate your device" hint) |

Computed with a short script; viewport sizes are typical estimates, not measurements. Portrait phones
fill ~95 % of the width, which is the case that matters most. On the 160×200 canvas the phone's
remaining ~190 CSS px of height is left for touch controls (the controls lane's call).

### 6.2 The recommended technique

1. Render the game to an **offscreen canvas of exactly 160 × 200**, every frame, with all coordinates
   integers. (The browser never needs to resample game content.)
2. Choose the integer device-pixel scale `s` as above; set the **visible canvas backing store to
   `160·s × 200·s` device pixels** and its CSS size to `160·s/dpr × 200·s/dpr`.
3. Each frame: `ctx.imageSmoothingEnabled = false; ctx.drawImage(offscreen, 0, 0, 160*s, 200*s)`.
   Re-set `imageSmoothingEnabled` after every resize — assigning `canvas.width`/`height` resets the
   context state (noted in MDN's [devicePixelRatio](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio) example, which uses `setTransform` for the same reason).
4. Also set `image-rendering: pixelated` on the canvas CSS so any residual CSS scaling is nearest-neighbour.

```ts
const IW = 160, IH = 200;
function fit(canvas: HTMLCanvasElement, box: HTMLElement) {
  const dpr = window.devicePixelRatio || 1;
  const s = Math.max(1, Math.floor(Math.min(box.clientWidth * dpr / IW, box.clientHeight * dpr / IH)));
  canvas.width = IW * s; canvas.height = IH * s;                 // exact device pixels
  canvas.style.width = `${(IW * s) / dpr}px`; canvas.style.height = `${(IH * s) / dpr}px`;
  const ctx = canvas.getContext("2d")!; ctx.imageSmoothingEnabled = false;   // reset by the resize
  return { s, ctx };
}
```

```css
html, body { margin: 0; height: 100dvh; background: #081842; overflow: hidden; }
canvas    { image-rendering: pixelated; display: block; margin: 0 auto; touch-action: none; }
```

### 6.3 Pitfalls and the evidence for them

- **Smoothing is on by default.** `imageSmoothingEnabled` defaults to `true` and blurs enlarged pixels;
  set `false` for pixel art ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/imageSmoothingEnabled)) **HIGH**.
- **`image-rendering: pixelated` is not pure nearest-neighbour.** MDN describes it as scaling to the
  nearest integer multiple with nearest-neighbour *then* smoothing to the final size
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/image-rendering)); `crisp-edges` is the other
  pixel-art value. Hence our integer-multiple design: no leftover smooth step. **HIGH**
- **Non-integer scales and non-integer `devicePixelRatio` make some pixels bigger than others**
  (MDN's [crisp pixel art look](https://developer.mozilla.org/en-US/docs/Games/Techniques/Crisp_pixel_art_look): "hard to solve because device pixels can't be filled precisely"). Draw at integer multiples inside the canvas too. **HIGH**
- **dpr is not stable.** Page zoom and moving between monitors change it; pinch-zoom does not
  (MDN devicePixelRatio). Re-run `fit()` on `resize` and on a `matchMedia("(resolution: Ndppx)")` listener that is re-created each change. **HIGH**
- **Exact device size:** `ResizeObserver` with `device-pixel-content-box` gives the true device-pixel
  size, but at the time of that article it was Chromium-only, and the `getBoundingClientRect × dpr`
  method misbehaves in Safari when the page is zoomed ([WebGL Fundamentals](https://webglfundamentals.org/webgl/lessons/webgl-resizing-the-canvas.html)). Use it when present, fall back to the `dpr` maths otherwise, and accept at most a 1-device-pixel letterbox. **MEDIUM**
- **Letterboxing:** the page background and HUD bar share `#081842`, so the letterbox looks like part of
  the game; a bezel or console shell is deliberately not drawn (wastes pixels, and mimicking a specific
  handheld's shell is unnecessary).
- **Mobile viewport:** size from `visualViewport`/`100dvh` (not `100vh`) so the browser's address bar
  doesn't crop the canvas; disable pinch/double-tap zoom on the canvas with `touch-action: none`.
- **Accessibility:** a canvas is invisible to screen readers (MDN) — give it an `aria-label`, keep
  text-based status in the DOM (score, lives) and offer a "reduce flashing" toggle for the power-end
  flash and the palette-flash transitions. **MEDIUM**

---

## 7. Naming check

### 7.1 Method and limits

Web searches across itch.io, Steam, app stores and trademark indexes (Justia/Trademarkia/TrademarkElite
snippets). **The USPTO trademark search itself is a JavaScript app that could not be queried**, so
"not found" below means "not found in these indexes". For a hobby site that is enough; for any release
beyond a free hobby game, run a real USPTO / WIPO clearance search for the final name in classes 9 and 41.

### 7.2 Collision report

| Title | What I found | Verdict |
|---|---|---|
| **Catfish Caper** | **No game or app by this exact name.** Neighbours: *Cat Fish Catfish* (itch.io, Godot Wild Jam 63 — a cat on a catamaran catching catfish), *Catfishing* (itch.io 2017 jam — a cat fighting a sea creature underwater), *Project: CatFish* (itch.io 2D maze game with 25 fish to collect). Non-game uses of the phrase: *Catfish Capers* (a catfish-guiding business in Spain, [site](https://catfishcapers.co.uk/about-us/)), an annual "Catfish Caper" fishing tournament in Loves Park, Illinois, a Deer Squad episode, a Scooby-Doo segment. **Trademark:** nothing for CATFISH CAPER(S) in the indexes searched; but **CATFISH** and **CATFISH: THE TV SHOW** are registered Class 41 marks owned by Catfish Picture Company, LLC (Reg. 5450691 / 5450690 per [Justia](https://trademark.justia.com/858/27/catfish-the-tv-show-85827239.html) results) **MEDIUM**. Cultural baggage: "catfishing" (online deception). `catfish-caper.vercel.app` returns `DEPLOYMENT_NOT_FOUND` (unclaimed). | **Low collision risk for a free hobby game; recommended.** The pun is literal (a cat that is also a fish), "caper" says romp/chase, and it is the working title. The "catfishing" reading is a mild ambiguity the title-screen mascot resolves instantly. |
| Mercat Maze | No game found. Nearby: *Mermeows: Chill Cat Mermaids* (Steam, idle clicker, unreleased/planned; a cat-mermaid IP). A registered trademark **MURCAT MURCAT** exists (Justia, class not visible to me) **LOW**. "Mercat" is also a real word (Scots "mercat cross", Catalan/Scots for "market") — generic, but muddies search. | Clear of exact collisions; weaker as a brand than Catfish Caper |
| Reef Runner | **Taken.** At least three itch.io games titled *Reef Runner(s)* (one an Android-bound endless runner, one a lionfish runner); a registered REEF RUNNER mark for fishing lures (RMB Importing, serial 72399497, per [TrademarkElite](https://www.trademarkelite.com/trademark/trademark-detail/72399497/REEF-RUNNER) — dates look inconsistent, verify) and a pending REEF RUNNERS mark for board games (Admiralty Games). `reef-runner.vercel.app` is **live (HTTP 200)**. Also *Coral Caper* (Steam, 2023, a shark runner) sits adjacent. | **Avoid** |
| Kelp Kitty | No game, app or trademark found. Neighbours: *Kelp Keeper* (Steam sea-otter arcade), *Kelp* (board game). One itch.io comment mentions "KelpKitty" (unverified). `kelp-kitty.vercel.app` free. | Clean, cute, but says nothing about a chase |
| Tabby Tide | No game, app or trademark found. Neighbours: *Cozy Tide* (Steam), an itch.io developer called "Tabby". `tabby-tide.vercel.app` free. | **Cleanest of the five**; best fallback |

Also checked: *Purrmaid* (no store hits), and the Vercel subdomain probes above.

### 7.3 Recommendation

**Title: Catfish Caper.** Keep the working title: the pun is exactly the premise, it is memorable, and I
found no existing game, app or trademark with it. If a stricter "zero cultural overlap" bar is wanted
(or the project ever goes commercial), fall back to **Tabby Tide**. Subtitle option for clarity in
store/link previews: *"Catfish Caper — a reef chase"*.

**Deployment slug:** the sibling projects follow `<project>-david.vercel.app`; `catfish-caper-david`
also returns `DEPLOYMENT_NOT_FOUND`, so either `catfish-caper` or `catfish-caper-david` appears free.

### 7.4 Character names (original; checked against the standard chaser-ghost names and Pokémon names — no overlap)

| Role | Name | Why | Alternates |
|---|---|---|---|
| Hero (mercat) | **Tidbit** | a small morsel / a bit of the tide; a cat who eats little things | Marmalade, Sprat, Mittens |
| Great white | **Gnash** | teeth | Brine |
| Hammerhead | **Mallet** | the head | Hammy |
| Tiger shark | **Jag** | jagged stripes | Stripe, Rascal |
| Nurse shark | **Nub** | small, stubby, sleepy | Nibble, Dozer |

I avoided *Zig* for the tiger shark because *Zig & Sharko* is a well-known cartoon pairing a hyena and a
shark. These names were checked only against my knowledge of the genre's ghost names and the Pokémon
roster, not through a trademark index.

---

## 8. Open questions for the caller

1. **Maze size / grid pitch.** I propose an 8-px logic lattice, 16×16 actors with 12×12 bodies, wall
   art inset so the drawn lane is ~12 px, a 19×21 maze in a 160×200 canvas. The architecture/game-design
   lane needs to confirm the maze dimensions, the tunnel row and the den position.
2. **Hero colourway.** Orange tabby + teal tail is recommended; do you want the cream/rose Option B as
   an unlockable skin?
3. **How strict is the hardware imitation?** I recommend a *soft* rule (≤ 3 visible colours per sprite
   palette, lattice-snapped colours, ≤ ~56 colours per screen) enforced by a unit test with an explicit
   exception list, rather than a hard emulator limit.
4. **Frightened/flash colours.** Periwinkle ↔ white. Alternative: periwinkle ↔ gold (`#ffe65a`) — worse
   for deutan players (close to the hero's orange).
5. **Portrait-first?** Desktop gets a centred letterboxed canvas; landscape phones get a "rotate" hint.
   Say so if you want a landscape layout with side-mounted touch controls instead.
6. **Pixel font.** Own 5×7 glyphs (provided) vs an OFL font. Recommend own.
7. **Names.** Are Tidbit / Gnash / Mallet / Jag / Nub acceptable, or do you want the shark names to carry
   puns (e.g. fish-and-chips)? Naming has no technical consequence.
8. **Title.** Confirm **Catfish Caper**. If this might ever leave "free hobby game", do a real USPTO
   clearance search first.
9. **No console bezel**, no CRT/LCD filter — fine? (Both reduce crispness and screen real estate.)

---

## 9. What I could not verify

- **Bulbapedia returned HTTP 403** to the fetcher (Game intro, Palette, Battle pages), so the exact white
  fill/double-border of the dialog box, the cursor shape, the title-screen layout and the HP-bar colour
  steps are from memory (**LOW/MEDIUM**). Behaviour facts (transition set, text layout, arrow position,
  animation timing, emote duration) are from the `pret/pokered` disassembly, which is reverse-engineered
  and fetched as text — nothing from it is reproduced here.
- The **USPTO** database could not be queried; trademark statements rely on Justia/TrademarkElite
  snippets and web search.
- **Lospec** pages state no licences; the community-consensus statement is a forum opinion.
- **Typical viewport sizes** in §6.1 are estimates for illustration.
- **CIEDE2000 + CVD numbers** were computed by me (script not committed); the tritanopia figures are
  indicative.
- Sprite studies in §4.7 are rough; the final art is the build lane's job.

---

## 10. Sources

**Hardware / Pokémon-era behaviour (read as documentation of conventions)**
- Pan Docs — [Specifications](https://gbdev.io/pandocs/Specifications.html), [Palettes](https://gbdev.io/pandocs/Palettes.html), [OAM](https://gbdev.io/pandocs/OAM.html), [Tile Data](https://gbdev.io/pandocs/Tile_Data.html), [Tile Maps](https://gbdev.io/pandocs/Tile_Maps.html)
- GBC palette limits (fan wiki): <https://www.github.com/AmateurPanda92/pokemon-rby-dx/wiki/Palette-Limitations>
- pret/pokered disassembly (behaviour only): [`home/vcopy.asm`](https://raw.githubusercontent.com/pret/pokered/master/home/vcopy.asm), [`home/text.asm`](https://raw.githubusercontent.com/pret/pokered/master/home/text.asm), [`engine/battle/battle_transitions.asm`](https://raw.githubusercontent.com/pret/pokered/master/engine/battle/battle_transitions.asm), [`engine/overworld/emotion_bubbles.asm`](https://raw.githubusercontent.com/pret/pokered/master/engine/overworld/emotion_bubbles.asm), [`engine/overworld/map_sprites.asm`](https://raw.githubusercontent.com/pret/pokered/master/engine/overworld/map_sprites.asm), [`constants/sprite_data_constants.asm`](https://raw.githubusercontent.com/pret/pokered/master/constants/sprite_data_constants.asm)
- Data Crystal notes: <https://datacrystal.tcrf.net/wiki/Pok%C3%A9mon_Red_and_Blue/Notes>; StrategyWiki controls: <https://strategywiki.org/wiki/Pok%C3%A9mon_Red_and_Blue/Controls>
- Adafruit pixel-art fundamentals: <https://learn.adafruit.com/makecode-arcade-pixel-art-sprites/pixel-art-fundamentals>

**Palettes / colour**
- Lospec: [Kirokaze Gameboy](https://lospec.com/palette-list/kirokaze-gameboy), [Ice Cream GB](https://lospec.com/palette-list/ice-cream-gb), [2bit demichrome](https://lospec.com/palette-list/2bit-demichrome), [Sweetie 16](https://lospec.com/palette-list/sweetie-16), [Resurrect 64](https://lospec.com/palette-list/resurrect-64), [Pokemon (SGB)](https://lospec.com/palette-list/pokemon-sgb), [gameboycolor tag](https://lospec.com/palette-list/tag/gameboycolor), [gameboy tag](https://lospec.com/palette-list/tag/gameboy)
- Licence discussion: <https://itch.io/post/8583183>
- Okabe–Ito / Wong 2011: <https://www.nature.com/articles/nmeth.1618>; hex summary <https://conceptviz.app/blog/okabe-ito-palette-hex-codes-complete-reference>
- CVD simulation: <https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html>; <https://colour.readthedocs.io/en/latest/colour.blindness.html>

**Creatures**
- <https://en.wikipedia.org/wiki/Great_white_shark>, <https://en.wikipedia.org/wiki/Hammerhead_shark>, <https://en.wikipedia.org/wiki/Tiger_shark>, <https://en.wikipedia.org/wiki/Nurse_shark>, <https://www.flmnh.ufl.edu/fish/Education/sharkkey/nurseshark.html>

**Fonts**
- Google Fonts metadata: [Press Start 2P](https://raw.githubusercontent.com/google/fonts/main/ofl/pressstart2p/METADATA.pb), [Silkscreen](https://raw.githubusercontent.com/google/fonts/main/ofl/silkscreen/METADATA.pb), [Pixelify Sans](https://raw.githubusercontent.com/google/fonts/main/ofl/pixelifysans/METADATA.pb); Pixel Operator: <https://www.dafont.com/pixel-operator.font?text=IT>

**Web rendering**
- MDN: [Crisp pixel art look](https://developer.mozilla.org/en-US/docs/Games/Techniques/Crisp_pixel_art_look), [image-rendering](https://developer.mozilla.org/en-US/docs/Web/CSS/image-rendering), [imageSmoothingEnabled](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/imageSmoothingEnabled), [devicePixelRatio](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio)
- WebGL Fundamentals, resizing the canvas: <https://webglfundamentals.org/webgl/lessons/webgl-resizing-the-canvas.html>

**Naming**
- <https://lf.itch.io/cat-fish-catfish>, <https://kjekje42.itch.io/project-catfish>, <https://catfishcapers.co.uk/about-us/>, <https://deer-squad.fandom.com/wiki/Catfish_Capers>, <https://store.steampowered.com/app/2380930> (Coral Caper), <https://maxf08.itch.io/reef-runner>, <https://birdvomit.itch.io/reef-runner>, <https://www.trademarkelite.com/trademark/trademark-detail/72399497/REEF-RUNNER>, <https://trademark.justia.com/858/27/catfish-the-tv-show-85827239.html>, <https://trademark.justia.com/owners/admiralty-games-inc-1968738>, <https://store.steampowered.com/app/3457460> (Mermeows)
