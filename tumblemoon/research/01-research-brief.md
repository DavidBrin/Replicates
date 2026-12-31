# Research brief

Three lanes ran before the spec: this repository's conventions (chiefly
`catfish-caper`), momentum-hill games, and the linocut look with its sound.
"Inference" marks reasoning that no source states.

## Momentum-hill games

- Tiny Wings (Andreas Illiger, 2011) took its core from Nathan McCoy's
  *Wavespark*: hold to drop, let go to float
  ([Wikipedia](https://en.wikipedia.org/wiki/Tiny_Wings)).
- Three perfect slides in a row start a double-points mode that lasts until one
  is missed. Night chases the player; objectives come in threes and raise a
  permanent multiplier
  ([Gamezebo](https://www.gamezebo.com/walkthroughs/tiny-wings-walkthrough/)).
- The published clone tutorial builds hills by cosine interpolation between
  alternating key points and applies a large extra downward force while held,
  about nine times gravity by inference
  ([Kodeco 1](https://www.kodeco.com/2723-how-to-create-a-game-like-tiny-wings-with-cocos2d-2-x-part-1?page=2),
  [2](https://www.kodeco.com/2722-how-to-create-a-game-like-tiny-wings-with-cocos2d-2-x-part-2)).
- The recorded frustrations: one mistimed tap stops you dead, recovery is slow
  enough that people restart, and the learning curve is steep
  ([Pocket Gamer](https://www.pocketgamer.com/tiny-wings-hd/review/)). Known
  answers: an overlay that says when to press, speed pickups, and a mode with no
  consequences ([Alto's Adventure](https://en.wikipedia.org/wiki/Alto%27s_Adventure)).
- Cameras: look ahead, zoom to fit, smooth by velocity
  ([Scroll Back](https://www.gamedeveloper.com/design/scroll-back-the-theory-and-practice-of-cameras-in-side-scrollers)).
- US copyright does not cover a game's idea, title or method of play; its art
  and text can be covered
  ([Copyright Office](https://www.copyright.gov/register/tx-games.html)).
- Name: "Moon Roll" is already a physics game on the App Store, so the working
  title "Moonroll" was dropped. A web search for "Tumblemoon" found no game. That
  is not a trademark search.

## Linocut

- Cut areas take no ink, tone comes from cut lines, and ridges left in cleared
  areas print as stray "chatter"
  ([guide](https://addictedgallery.com/walk-the-lino-how-to-identify-linocut-prints-a-general-guide),
  [Handprinted](https://handprinted.co.uk/blogs/blog/using-a-mylar-mask-to-reduce-chatter-in-a-linocut)).
- Reduction prints lay few inks, light to dark
  ([Handprinted](https://handprinted.co.uk/blogs/blog/making-a-reduction-linocut)).
- Inference: gouge marks are tapered lens shapes that follow form; misregistration
  is a constant offset per ink, not a jitter; salt is paper-coloured pinholes.
- Canvas cost: bake repeated art offscreen, batch paths, no `shadowBlur`, no
  per-frame `getImageData`, no `ctx.filter` (not Baseline)
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas),
  [filter](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/filter)).
- Outline the character and keep gameplay visuals at 3:1 or better; let people
  turn off shake and background motion
  ([XAG 102](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102),
  [XAG 117](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117)).

## Sound

- A kalimba tine is a strong fundamental plus one inharmonic overtone at 5.3 to
  5.9 times it, both decaying exponentially, the overtone faster
  ([Chapman 2006](https://jcaa.caa-aca.ca/index.php/jcaa/article/download/1805/1552/1942)).
- Schedule on the audio clock about 100 ms ahead from a 25 ms timer
  ([web.dev](https://web.dev/articles/audio-scheduling)); create or resume the
  context inside a gesture
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)).

## This repository

- A pure engine with an enforced layering rule, a fixed-step loop with
  interpolation, pause on blur without auto-resume, and a debug handle behind a
  build flag so end-to-end tests step ticks instead of sleeping.
- Storage access is wrapped: the game runs when `localStorage` throws.
- Ports 3000 to 3501 are taken. This project uses 3600 (dev) and 3601 (e2e).
- Every folder carries `README.md`, `SPEC.md`, `DECISIONS.md` and `research/`.
