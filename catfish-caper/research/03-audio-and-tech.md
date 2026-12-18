# Catfish Caper: audio and web tech research

Lane 03 of the research phase. Researched 2026-12-18 with WebSearch/WebFetch, plus a read of the sibling apps in this repo
(`island-empire`, `Risk`, `super-smash`, `Linear`) so the recommendations match house style.

**How to read the tags.** Every non-obvious claim carries a tag:

- **[cited]** the linked source states it (I opened the page).
- **[search]** a search-result summary stated it and I did not open the underlying page. Weaker.
- **[derived]** I worked it out (maths or reasoning) from cited facts. Check the derivation if it matters.
- **[verify-on-device]** known to be browser or OS dependent. A real iPhone or Android phone must confirm it before we rely on it.
- **[general]** my own engineering knowledge, not backed by a page I read. Treat as a recommendation.

Nothing here copies a melody, sound or sprite from any existing game. Every sound recipe below is an original composition
built from generic synthesis ideas.

---

## 0. Executive summary

1. Synthesise all audio in code with Web Audio, not sample files. It matches the "code-drawn pixel art" brief, ships zero
   audio bytes, and a Game Boy-style voice set (3 pulse duties, a 32-step wave voice, LFSR noise) is about 150 lines.
2. Pulse duties come from `PeriodicWave` built from the Fourier series of a rectangular pulse (formula in 1.2). Noise comes
   from a pre-generated LFSR `AudioBuffer`, looped and pitched with `playbackRate`.
3. One-shot sound effects start at `ctx.currentTime`. Music uses the "two clocks" lookahead scheduler
   (25 ms timer, 100 ms lookahead, per web.dev).
4. Create or resume the `AudioContext` inside the first user gesture ("Press Start"). Treat any state other than `running`
   as "needs a tap". iOS can leave a context stuck `interrupted` or frozen after an app switch, so we need a rebuild path.
5. On iOS the Web Audio API obeys the silent switch by default. `navigator.audioSession.type = "playback"` overrides it but
   is experimental. Recommendation: leave the default, show a hint, decide with David (open question 1).
6. Game loop: fixed 60 Hz simulation with an accumulator, a hard clamp on frame time (spiral-of-death guard) and
   interpolated rendering so 120/144 Hz screens stay smooth. Pause on `visibilitychange` and on window blur.
7. The engine is pure: `step(state, input) -> state`, seeded integer PRNG stored inside the state, integer fixed-point
   positions, no `Math.random`, no clock, no DOM. A layering test like `Risk/src/engine/layering.test.ts` enforces it.
8. Input: keyboard by `event.code`, a "last pressed wins" direction buffer, Gamepad API polled inside the loop, and on touch
   a floating swipe recogniser that fires on `pointermove` (not on release) with an optional on-screen D-pad in Settings.
9. Render at tiny internal resolution, pre-render the maze once, bake the sprite atlas from code at startup, scale by an
   integer factor with `image-rendering: pixelated`, and re-fit on resize and DPR change.
10. Deploy as a fully static export (`output: "export"`). No functions, no invocations, CDN only. The binding Hobby
    limit for a game is CDN requests (1,000,000 per month), not bandwidth (100 GB per month).
11. PWA: ship a manifest and icons (cheap, helps "Add to Home Screen"). Skip the service worker and orientation lock in v1.
12. Test pyramid: Vitest and fast-check on the pure engine, a deterministic bot and committed winning-replay fixtures to
    prove levels are winnable, and Playwright driving a `window.__catfishDebug` handle (the same idiom as
    `window.__islandDebug` in `island-empire`).
13. Accessibility that is reasonable for an arcade game: shape and colour redundancy, pause, remappable keys, game-speed
    option, reduced-motion and reduced-flash setting, 16 px+ text, and a polite `aria-live` status line.

---

## 1. Chiptune audio from code (Web Audio)

### 1.1 What the Game Boy APU does (the model we imitate)

All figures from the Pan Docs, the community-maintained hardware reference.
Sources: [Audio overview](https://gbdev.io/pandocs/Audio.html),
[Audio registers](https://gbdev.io/pandocs/Audio_Registers.html),
[Audio details](https://gbdev.io/pandocs/Audio_details.html).

| Channel | What it is | Facts we use [cited] |
|---|---|---|
| CH1 | Pulse with frequency sweep and volume envelope | Duty is one of 12.5 %, 25 %, 50 %, 75 %. Tone `f = 131072 / (2048 - period)` Hz, an 8-step waveform. |
| CH2 | Pulse with envelope, no sweep | Same duty and frequency formula as CH1. The Pan Docs note 25 % and 75 % are not audibly different. |
| CH3 | Wave: 32 four-bit samples from wave RAM | Tone `f = 65536 / (2048 - period)` Hz, so the same register value sounds an octave below a pulse channel. Output level is 100 %, 50 %, 25 % or mute (right shifts). |
| CH4 | LFSR noise with envelope | LFSR clock `262144 / (divider * 2^shift)` Hz, with divider 0 treated as 0.5. Width bit selects 15-bit (white-ish) or 7-bit (buzzy, tonal). Shift 14 or 15 stops the clock. Feedback is XNOR of bits 0 and 1; the LFSR clears on trigger. |

Envelope: volume 0 to 15, steps up or down every `pace` ticks of a 64 Hz clock, with pace 0 meaning no envelope. Sweep
(CH1 only): every `pace` ticks of a 128 Hz clock (about 7.8 ms), `period' = period +/- period / 2^step`, and the channel
cuts off if the period overflows 2047. Length counters tick at 256 Hz and stop a channel after 64 (or 256 for CH3) ticks.

We do not need cycle accuracy. We need the sound palette: thin pulse leads, a hollow wave bass, crunchy noise percussion,
stair-stepped envelopes and quick pitch slides.

### 1.2 Mapping each voice onto Web Audio

**Pulse (with duty).** `OscillatorNode.setPeriodicWave()` plays any periodic waveform described by Fourier coefficients
([MDN `createPeriodicWave`](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/createPeriodicWave)). For a
rectangular pulse of duty `D` the coefficients are `a_n = sin(2 pi n D) / (n pi)` (cosine terms, `real`) and
`b_n = (1 - cos(2 pi n D)) / (n pi)` (sine terms, `imag`) [derived; the same formulas appear in the MDN fetch].

```ts
// pulse.ts: build one PeriodicWave per duty and reuse it for every note.
export type Duty = 0.125 | 0.25 | 0.5 | 0.75;

export function makePulseWave(ctx: BaseAudioContext, duty: Duty, harmonics = 48): PeriodicWave {
  const real = new Float32Array(harmonics + 1); // real[0] is DC: leave 0 (AC-coupled, like the GB output)
  const imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    real[n] = Math.sin(2 * Math.PI * n * duty) / (n * Math.PI);
    imag[n] = (1 - Math.cos(2 * Math.PI * n * duty)) / (n * Math.PI);
  }
  // Leave normalization ON (default): peak is scaled to 1, then we trim loudness per duty (below).
  return ctx.createPeriodicWave(real, imag);
}
```

Notes on this recipe:

- **DC.** MDN labels index 0 a DC offset. My understanding of the spec is that implementations ignore it [general; unconfirmed],
  which is what we want, because the Game Boy output is AC-coupled. Setting it to 0 is correct either way.
- **Loudness trim [derived].** With normalisation on, a thin pulse has the same peak but far less energy, so 12.5 % sounds
  quieter than 50 %. RMS after DC removal and peak normalisation is about 1.00 (50 %), 0.58 (25 % and 75 %) and 0.38 (12.5 %). Multiply the
  voice gain by roughly 1, 1.7 and 2.6 respectively as a starting point, then tune by ear.
- **Aliasing and ringing.** MDN warns truncating the series causes Gibbs ringing. 32 to 48 harmonics is plenty at our
  pitches. A `PeriodicWave` oscillator is wavetable-based, so the browser handles band-limiting per pitch (spec behaviour [general]).
- **Changing duty mid-note** requires a second `setPeriodicWave()` call. For a duty-sweep effect, schedule two notes.
- **Pitch quantisation (optional authenticity) [derived].** `x = round(2048 - 131072 / f)`, then play `131072 / (2048 - x)`.
  A4 = 440 Hz becomes `x = 1750` and 439.84 Hz. Skip it unless we want the slight high-note detune.

**Envelopes.** Game Boy envelopes are stair-steps: 15 discrete volume levels. Reproduce with `gain.setValueAtTime` at
each step, or `linearRampToValueAtTime` for a smoother variant. Always ramp to 0 before `stop()` (a 5 ms ramp) to avoid
clicks. The Web Audio best-practice page confirms `AudioParam` methods take precedence over direct `value` sets and are
the correct tool for timed changes ([MDN best practices](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices)).

**Sweep.** `osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur)` approximates the GB sweep closely enough. For a
stepped sweep, schedule `setValueAtTime` every 7.8 ms.

**Wave channel (hollow bass or lead).** Take a 32-entry table of 0..15 values (our own shapes: triangle, a fish-tail
"S" shape, etc.), centre it, and DFT it into `PeriodicWave` coefficients. Play at `f = 65536 / (2048 - x)`.

```ts
export function makeWaveVoice(ctx: BaseAudioContext, table32: readonly number[]): PeriodicWave {
  const N = table32.length; // 32
  const s = table32.map((v) => (v - 7.5) / 7.5); // centre 0..15 to about -1..1
  const K = N / 2 - 1; // skip Nyquist
  const real = new Float32Array(K + 1);
  const imag = new Float32Array(K + 1);
  for (let k = 1; k <= K; k++) {
    let a = 0, b = 0;
    for (let n = 0; n < N; n++) {
      a += s[n]! * Math.cos((2 * Math.PI * k * n) / N);
      b += s[n]! * Math.sin((2 * Math.PI * k * n) / N);
    }
    real[k] = (2 / N) * a;
    imag[k] = (2 / N) * b;
  }
  return ctx.createPeriodicWave(real, imag);
}
```

**Noise (LFSR).** Pre-generate the LFSR bitstream once into an `AudioBuffer` and loop it. 15-bit mode has a period of
32,767 steps and 7-bit mode 127, which gives the buzzy tonal noise the Game Boy is known for [cited: Pan Docs].
Pitch is set with `playbackRate = lfsrHz / ctx.sampleRate` where `lfsrHz = 262144 / (r * 2^s)`. A playback rate above 1
skips samples, which aliases. For a lo-fi chip sound that is acceptable, even desirable. If it ever sounds wrong, an
`AudioWorklet` that steps the LFSR at exact rate is the upgrade path, but not needed for v1.

```ts
export function makeLfsrBuffer(ctx: BaseAudioContext, width: 7 | 15): AudioBuffer {
  const len = width === 15 ? 32767 : 127;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const out = buf.getChannelData(0);
  let lfsr = (1 << width) - 1; // all ones: non-zero (XOR feedback locks up on all zeros) and no start-up transient in the loop
  for (let i = 0; i < len; i++) {
    const bit = (lfsr ^ (lfsr >> 1)) & 1; // XOR of low two bits (XNOR on hardware; both are noise, sign flip)
    lfsr = (lfsr >> 1) | (bit << (width === 15 ? 14 : 6));
    out[i] = lfsr & 1 ? 1 : -1;
  }
  return buf;
}
// Use: src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = lfsrHz / ctx.sampleRate;
```

(The hardware uses XNOR feedback and the Pan Docs describe a lock-up condition when switching to 7-bit mode with all-ones
state. Our simplified XOR variant avoids the lock-up and sounds equivalent. Verified-by-ear is the acceptance test.)

**Prior art we can crib from, not copy.** [ZzFX](https://github.com/KilledByAPixel/ZzFX) (MIT, under 1 KB) generates sound
effects into an `AudioBuffer` from about 20 parameters. It is good for prototyping effects quickly [cited]. We still
prefer our own small synth because we want real pulse duties and the same voice model for SFX and music.
The `apu` npm package emulates the Game Boy APU in an `AudioWorklet` [search] if we ever want exactness. Not needed.

### 1.3 Sound effect list and recipes (all original)

Voices: P12 / P25 / P50 are pulse at those duties, W is the wave voice, N is noise. Durations in ms; volumes 0 to 15 on the GB scale.
These are starting recipes to be tuned by ear in the build phase.

| SFX | Trigger (engine event) | Recipe |
|---|---|---|
| `munch` A and B | `dotEaten` (alternate A/B on `dotsEaten % 2`) | P25. A: 440 to 660 Hz slide over 45 ms; B: 392 to 587 Hz. Envelope 12 to 0 over 60 ms. A water "bloop" that alternates pitch each dot. |
| `pearl` (power item) | `powerEaten` | P50 four-note arpeggio C5 E5 G5 C6, 40 ms each, vol 12 decaying. Then starts the **flee loop**: P12 at 165 Hz gated at 6 Hz (a throbbing low pulse) until the flee timer ends. |
| `fleeEnding` | flee timer under 2 s | The flee loop doubles its gate rate to 12 Hz (audio cue that does not depend on seeing the screen). |
| `eatShark` | `sharkEaten` (chain index 0..3) | P50 exponential slide 220 to 880 Hz over 120 ms plus a 60 ms noise burst (7-bit, shift 3). Start pitch rises two semitones per chain step so a 4-shark chain climbs. |
| `death` | `catDied` | P25 gliding 880 to 110 Hz over 900 ms with 6 Hz vibrato (plus or minus 3 %), then three stepped drops and a noise "pop". About 1.4 s. The engine is frozen during it, so no other SFX collide. |
| `ready` (level start fanfare) | `levelStarting` | 5-note P50 motif plus W bass, about 1.8 s. The ready screen is held until it ends (the engine's `ready` phase length is data, derived from the clip length). |
| `levelClear` | `levelCleared` | 8-note ascending run at 60 ms per note, then a 500 ms chord (P50 + P25 + W). About 1.3 s. |
| `extraLife` | `lifeGained` | 6-note ascending trill on P12, 50 ms per note, played twice. |
| `bonus` (treasure item) | `bonusEaten` | Two high P12 notes (E6 then A6, 90 ms each) plus a 0.12 s echo at 30 % gain. |
| `sonar` (ambient) | tick while playing | One low W ping every N ms. Interval shrinks from 1200 ms to 450 ms as dots remaining fall (tension without a melody). |
| UI | menu | `uiMove` P50 880 Hz for 20 ms; `uiSelect` 660 then 990 Hz at 35 ms each; `pause` 330 Hz for 60 ms descending. |

Design rule: the engine emits typed **events** (`GameEvent[]` returned from `step`), and a separate audio layer maps
events to SFX. No audio code in the engine, and the mapping is trivially testable (see 1.7).

### 1.4 A tiny step sequencer for original music loops

Data-driven and pure, with a thin impure scheduler on top.

```ts
type Voice = "pulse12" | "pulse25" | "pulse50" | "pulse75" | "wave" | "noise";
interface Track {
  voice: Voice;
  vol: number;              // 0..15
  pattern: string[];        // one token per 16th step: "A4", "C#5:3" (3 steps long), "-" rest, "=" tie previous
}
interface Song { bpm: number; stepsPerBeat: 4; loopSteps: number; tracks: Track[] }

interface NoteEvent { step: number; voice: Voice; midi: number; steps: number; vol: number }
// Pure: expand a song (looping) into note events for steps [from, to). Unit-testable with no AudioContext.
export function songEvents(song: Song, from: number, to: number): NoteEvent[] { /* ... */ return []; }
```

Authoring guidance [general]: 16 to 32 step patterns, 120 to 140 BPM, a minor or Dorian mode for "sea shanty" flavour,
two pulse voices (lead at 25 %, counter-line at 12.5 %), a wave bass walking the roots, and noise for hats and snare on
steps 2 and 4. Composition is the largest single audio task. The sequencer itself is about 100 lines.
Recommendation: three tracks (title, in-game, game-over sting) plus the jingles in 1.3, with the in-game loop mixed low so
SFX stay readable. Separate music and SFX volume (a Game Accessibility Guidelines basic item; see section 7).

### 1.5 Scheduling: "two clocks" lookahead

`setTimeout`/`setInterval` run on the main thread and slip by tens of milliseconds under layout or GC load, while
`AudioContext.currentTime` is a hardware clock on the audio thread. The pattern: a JS timer wakes every ~25 ms and
schedules only the notes that fall within the next ~100 ms on the audio clock. web.dev's article (Chris Wilson's "A Tale of
Two Clocks", now titled "Scheduling web audio with precision") recommends starting at 100 ms lookahead and 25 ms interval,
increasing lookahead for heavy apps and shortening it for tighter tempo-change response
([web.dev](https://web.dev/articles/audio-scheduling)) [cited].

```ts
const TICK_MS = 25, LOOKAHEAD_S = 0.1;
class MusicScheduler {
  private nextTime = 0; private step = 0; private timer: number | undefined;
  constructor(private ctx: AudioContext, private song: Song, private play: (e: NoteEvent, when: number) => void) {}
  start() { this.step = 0; this.nextTime = this.ctx.currentTime + 0.05; this.timer = window.setInterval(() => this.pump(), TICK_MS); }
  stop() { clearInterval(this.timer); }
  private pump() {
    const stepDur = 60 / this.song.bpm / this.song.stepsPerBeat;
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD_S) {
      for (const e of songEvents(this.song, this.step, this.step + 1)) this.play(e, this.nextTime);
      this.nextTime += stepDur; this.step++; // loop wrap handled inside songEvents via modulo loopSteps
    }
  }
}
```

SFX are one-shots started at `ctx.currentTime` (they are gameplay-synchronous). The scheduler stores only `nextTime` and
`step`, so changing tempo or stopping is trivial [cited]. Visuals that must sync to music (for example a beat-pulse on the
title) read `ctx.currentTime`, not the `requestAnimationFrame` timestamp [cited]. Background tabs throttle `setInterval`
hard, which is one more reason to `ctx.suspend()` when the page is hidden.

### 1.6 Autoplay, iOS Safari quirks, and the mute toggle

**Autoplay policy.** An `AudioContext` created before a user gesture starts `suspended`; call `resume()` from a gesture or
create the context inside the handler. Chrome's guidance is to wait for a deliberate interaction such as a Play button
and recommends sticking to `click` as the portable gesture
([Chrome autoplay](https://developer.chrome.com/blog/autoplay), [MDN best practices](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices)) [cited].
Our title screen's "Press Start / Tap to play" is the natural unlock point. Keyboard users unlock with the Enter key (a
`keydown` gesture) and touch users with `pointerup`/`click` [verify-on-device].

```ts
let ctx: AudioContext | undefined;
export async function unlockAudio(): Promise<void> {
  ctx ??= new AudioContext({ latencyHint: "interactive" }); // default hint; do NOT force sampleRate
  if (ctx.state !== "running") await ctx.resume().catch(() => {});
}
// Treat "anything but running" as locked: iOS also reports a non-spec "interrupted" state.
```

**Prefix.** The unprefixed `AudioContext` constructor is Baseline "widely available" since April 2021
([MDN AudioContext](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/AudioContext)) [cited]. No
`webkitAudioContext` shim in 2026.

**iOS: interruptions.** After the user switches app or locks the phone, an iOS context can go to `interrupted`
(MDN documents this state) and sometimes `resume()` does nothing. WebKit bugs
[273511](https://bugs.webkit.org/show_bug.cgi?id=273511) (stuck `interrupted`, open since 2024) and
[276016](https://bugs.webkit.org/show_bug.cgi?id=276016) (sound stops after app switch; state may still read `running`
while `currentTime` is frozen; open, last touched July 2025) [cited]. A commenter's workarounds: suspend then resume after a
short delay, or recreate the context. **Our plan:** on `visibilitychange` to visible and on any gesture, run
`recoverAudio()`: if `state !== "running"`, `resume()`; after ~150 ms verify `currentTime` advanced; if not, `close()` the
context, construct a new one, rebuild the (tiny) wave and noise caches, and re-arm the music scheduler. Because everything is
synthesised, a rebuild is cheap. Also listen to `ctx.onstatechange` and show a small "Tap for sound" chip while locked.

**iOS: silent switch.** Web Audio is treated as "ambient" on iOS: it mixes with other apps but obeys the ringer switch
[search; WebKit Bugzilla, e.g. [237322](https://auto-bugs.webkit.org/show_bug.cgi?id=237322),
[264473](https://bugs.webkit.org/show_bug.cgi?id=264473)]. Setting `navigator.audioSession.type = "playback"` makes it
audible with the switch on; the MDN page lists the `type` values (`auto` default, `playback`, `transient`, `ambient`, ...)
and flags the API as experimental, limited availability
([MDN `AudioSession.type`](https://developer.mozilla.org/en-US/docs/Web/API/AudioSession/type)) [cited]. Search-result
summaries say it works since iOS 17 and that `transient` did not on iOS 18 [search, verify-on-device]. Trade-off:
`playback` is exclusive, so it can pause the user's music app. Feature-detect (`"audioSession" in navigator`) and leave it
as a Settings option if David wants it. Default recommendation: respect the silent switch (users on silent expect silence)
and show a one-line hint under the sound toggle.

**iOS 26 Home Screen web apps.** Safari on iOS 26 opens every site added to the Home Screen as a web app by default
([heise](https://heise.de/-10749652), [WebKit Safari 26.0 features](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)) [search]. That means
iOS audio quirks apply to installed and non-installed play alike; test both.

**Mute toggle, persisted.** Store `{ musicVol, sfxVol, muted }` in `localStorage` under a versioned key
(`catfish-caper:v1:settings`). Read it in an effect (static export prerenders on the server, so no `localStorage` at render
time; Next documents this rule for Client Components in
[static exports](https://nextjs.org/docs/app/guides/static-exports)). Route all voices through one master `GainNode`, and
fade it with `setTargetAtTime(target, now, 0.01)` to avoid clicks. When muted, also `ctx.suspend()` to save battery, and
skip scheduling music entirely. MDN's accessibility note: give users play/stop and volume/mute controls, with a labelled
`<button>` and `role="switch"` for toggles [cited].

**Voice limits and garbage.** One-shot nodes are collected after `stop()` once unreferenced [general]. Cap concurrent voices
(for example 12) and steal the oldest, so a spam of dot-eats cannot pile up nodes. Disconnect on `onended`.

### 1.7 Audio architecture and tests

```
engine (pure)  -- GameEvent[] -->  audioDirector (maps events to sfx ids; pure)  -->  synth (impure Web Audio)
```

- `audioDirector.test.ts`: given events, returns the expected SFX ids in order (including the A/B alternation).
- `songEvents.test.ts`: pure expansion and looping of songs; property test that notes never exceed track length.
- A `FakeAudioContext` recorder in `src/test-support` records `createOscillator`, `start(when)` and `stop(when)` calls so a test
  can assert "eating a dot schedules one P25 blip at `currentTime`". jsdom has no Web Audio, so a stub is required anyway.
- Playwright cannot hear sound. Via the debug handle (section 6) assert `audio.state === "running"` after Start, and that
  the mute toggle persists across reload. `page.addInitScript` can replace `AudioContext` with a counter stub.

---

## 2. Game loop

### 2.1 Fixed timestep with accumulator and interpolation

Glenn Fiedler's "Fix Your Timestep" ([article](https://gafferongames.com/post/fix_your_timestep/)) [cited]: the renderer
"produces time" and the simulation "consumes it" in fixed-size steps; leftover time stays in an accumulator; render
interpolates between the previous and current state with `alpha = accumulator / dt`; clamp the frame time so a stall
cannot cause a spiral of death; leave headroom or cap steps per frame. MDN's "Anatomy of a video game" agrees: use the
`requestAnimationFrame` timestamp (a `DOMHighResTimeStamp`), never `Date`, and a fixed-timestep loop keeps simulation
speed identical across 30/60/75/120/144 Hz displays
([MDN Games/Anatomy](https://developer.mozilla.org/en-US/docs/Games/Anatomy)) [cited].

```ts
const DT_MS = 1000 / 60;      // the Game Boy Color ran at about 59.73 Hz; 60 is close enough and tidy
const MAX_FRAME_MS = 100;     // spiral-of-death clamp: never owe more than 6 steps; extra time is DROPPED

function frame(now: number) {
  raf = requestAnimationFrame(frame);          // schedule first (MDN)
  let elapsed = Math.min(now - last, MAX_FRAME_MS) * speedScale; // speedScale = accessibility "game speed" (section 7)
  last = now;
  acc += elapsed;
  while (acc >= DT_MS) {
    prev = cur;
    cur = step(cur, sampleInput());            // pure engine call; returns { state, events }
    acc -= DT_MS;
  }
  draw(prev, cur, acc / DT_MS);
}
```

- **120/144 Hz [derived].** At 60 Hz logic on a 144 Hz display the loop runs 0 or 1 step per frame (2.4 frames per step),
  so a "draw the latest state" renderer would repeat frames unevenly and judder. Interpolating positions with `alpha`
  gives an even cadence. Snap the interpolated position to whole internal pixels before drawing, so the retro look stays
  crisp. **Do not interpolate across a tunnel wrap** (if `|dx|` exceeds half the maze width, draw the current position). Animation
  frames (tail swish, chomp) key off the logic tick, never the render time.
- **Spiral of death.** The simulation is tiny, so the clamp is insurance for tab-resume and slow phones. Dropping time
  beyond 100 ms is correct for a single-player arcade game.
- **Allocations.** Do not deep-copy state per tick. Use copy-on-write for the large arrays (dot grid copied only on the tick
  a dot is eaten) so 60 Hz does not produce GC spikes. The Risk engine has a `perf.test.ts` precedent: add a loose
  "10,000 ticks under N ms" guard.
- **Game speed setting.** Multiplying `elapsed` by `speedScale` slows wall-clock time without changing tick counts, so
  determinism and replays are unaffected.

### 2.2 Pausing

- `visibilitychange` to `hidden`: pause the sim, `ctx.suspend()`, stop the music scheduler. The browser may already be
  sleeping or slowing `requestAnimationFrame`, which would otherwise give a huge gap on return
  ([MDN Games/Anatomy](https://developer.mozilla.org/en-US/docs/Games/Anatomy), [MDN `visibilitychange`](https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event)) [cited]. MDN calls the `hidden` transition the last event reliably observable.
- Also pause on window `blur` (desktop alt-tab; `visibilitychange` does not fire when a window loses focus but stays
  visible [general]). Do not auto-resume: show "PAUSED, press any key / tap to resume", reset `last = performance.now()`,
  and zero the accumulator on resume.
- React StrictMode double-invokes effects in dev (`reactStrictMode: true` is the repo convention). Start and stop of the
  loop and listeners must be idempotent and fully cleaned up in the effect cleanup.
- Run the loop in a plain class (`GameRuntime`) created in `useEffect`. React state is touched only on coarse events
  (score, lives, level, phase) via a tiny external store, never per frame.

### 2.3 Deterministic simulation and the seeded PRNG

- Engine signature: `step(state, input) -> { state, events }`. All randomness is data: the PRNG state is a field of
  `state`. This mirrors the repo's strongest precedent: the Risk README says "the engine contains no randomness at all"
  and that "a layering test reads `src/engine` off disk and fails the build on `Math.random`, a clock, or a React import"
  (`Risk/README.md`; test at `Risk/src/engine/layering.test.ts`) [cited, local]. Copy that test: forbid `Math.random`,
  `Date`, `performance`, `setTimeout`, `window`, `document`, `react`, `next` inside `src/engine`.
- **Integer fixed point.** Store positions as integers in sub-tile units (for example 8 or 16 sub-units per tile) and use
  integer arithmetic. JS number add, subtract and multiply are IEEE-754 and reproducible; `Math.sin/cos/pow` results can
  differ between engines [general]. A maze chase needs none of them.
- **PRNG choice.** `mulberry32` is a 5-line, single-`u32`-state generator but Bryc's PRNG survey says it skips about a third
  of 32-bit values and recommends `splitmix32` for single-word state, or `sfc32` (128-bit state, passes PractRand and BigCrush) for quality
  ([bryc PRNGs](https://github.com/bryc/code/blob/master/jshash/PRNGs.md)) [cited]. For us the PRNG is used rarely
  (frightened-shark random turns, treasure choice), so either is fine. Recommendation: `splitmix32`, written as a pure
  function so state is data:

```ts
// rng.ts: pure. state is a u32 stored in GameState.
export function nextU32(s: number): [value: number, next: number] {
  const next = (s + 0x9e3779b9) | 0;
  let t = next ^ (next >>> 16);
  t = Math.imul(t, 0x21f0aaad);
  t = t ^ (t >>> 15);
  t = Math.imul(t, 0x735a2d97);
  t = t ^ (t >>> 15);
  return [t >>> 0, next];
}
export const randInt = (s: number, n: number): [number, number] => { const [v, nx] = nextU32(s); return [v % n, nx]; };
```
  Seed from a string or number with a hash (`xmur3` in the same survey) at the shell, never in the engine.
- **Shark AI should be deterministic.** Classic chase AI targets tiles by rule and uses RNG only when frightened. That
  keeps winnability analysis (section 6) sound.
- **Replays.** A run is `{ version, seed, inputs: [tick, dirBits][] }`. Replaying must reproduce a state hash at every
  N ticks. That is the first end-to-end test, as in Risk's action-log replay.

---

## 3. Input

### 3.1 Keyboard

- Use `KeyboardEvent.code` (physical key), not `key`, so WASD stays WASD on AZERTY and Dvorak
  ([MDN `KeyboardEvent.code`](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/code)) [cited]. Bind
  `ArrowUp/Down/Left/Right` and `KeyW/A/S/D` to the same four intents, plus `Escape`/`KeyP` for pause and
  `Enter`/`Space` for confirm.
- `preventDefault()` on arrow keys and Space (otherwise the page scrolls) but only while the game surface is active, and
  never on Tab, F-keys or Ctrl/Meta combos. Track a `Set` of held codes; clear it on `blur` and on `visibilitychange` or
  keys get stuck.
- MDN's game example starts motion on `keydown` and stops on `keyup` instead of relying on key repeat; ignore
  `event.repeat` for discrete actions [cited].
- **Direction intent = last pressed wins.** Keep a small ordered stack of held directions; intent is the top of the stack.
  Releasing the top falls back to the next held key, which feels right for rolling thumbs.

### 3.2 Buffering turns (cornering)

Players press a turn early. The Pac-Man Dossier documents the arcade's tolerance: the player can pre-turn a few pixels
before the tile centre (3 to 4 px depending on approach direction) or post-turn just after it, while ghosts must wait for the
centre ([Pac-Man Dossier](https://pacman.holenet.info/)) [cited]. It does not describe input buffering itself; that is
design territory:

- The engine keeps `wantedDir` (the latest intent) separately from `dir` (current movement). Each tick: if `wantedDir` is
  legal from the current position (including within the pre/post-turn window), take it. Otherwise keep going.
- A held key or a swipe sets `wantedDir` and it **persists** until accepted or replaced. For momentary inputs (a tap on the
  D-pad, a swipe) expire it after about 250 ms (15 ticks) so a stale buffered turn does not fire late [general recommendation].
- Reversal is always allowed immediately.
- Sample input once per logic tick (not once per frame): this keeps replays exact and 144 Hz screens identical to 60 Hz.

### 3.3 Gamepad

Poll `navigator.getGamepads()` once per frame inside the loop, not from events, and re-read it every frame
([MDN Using the Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API)) [cited].
`gamepadconnected` fires when the user presses or moves something; Firefox exposes gamepads only after user interaction
(anti-fingerprinting) [cited]. Show a "Controller connected" toast. In the W3C "standard" mapping buttons 12/13/14/15 are
D-pad up/down/left/right, button 0 is the bottom face button, 9 is the right centre button (Start) and axes 0/1 are the
left stick ([W3C Gamepad spec](https://w3c.github.io/gamepad/#remapping); positions are physical locations in the table,
the numbering of 12 to 15 as the D-pad is the standard layout) [cited/general]. Check `gamepad.mapping === "standard"`;
otherwise offer no remap in v1 (or show "unsupported controller").

```ts
// Stick to a 4-way intent with a radial deadzone and axis-dominance hysteresis.
function stickDir(x: number, y: number, prev: Dir | null): Dir | null {
  const m = Math.hypot(x, y);
  if (m < 0.5) return null;                       // deadzone (tune 0.4..0.6)
  const horiz = Math.abs(x) > Math.abs(y) * (prev && isHoriz(prev) ? 0.8 : 1.25); // hysteresis avoids flicker on diagonals
  return horiz ? (x > 0 ? "R" : "L") : (y > 0 ? "D" : "U");
}
```
D-pad buttons override the stick. Merge keyboard, pad and touch by "most recent change wins". One public Pac-Man web port
documents the failure mode of conflicting devices: its keyboard became less responsive while a controller was connected
([itch.io devlog](https://itch.io/devlog/520494/control-bugs.amp)) [cited]. Test the merge explicitly.

### 3.4 Touch: swipe vs on-screen D-pad (the evidence)

**There is no rigorous maze-game study.** My searches found anecdotal and industry opinion only. What exists:

- Reviews of Pac-Man ports repeatedly favour swipe over a virtual joystick: one iPhone review says swiping "allows for quick and
  precise turns", a Windows Phone review found swipe more forgiving, and several describe an on-screen stick as nearly unusable
  when timing is tight [search; I did not open each review. Starting points: [Windows Central](https://windowscentral.com/pac-man-review),
  [Pocket Gamer iPhone](https://www.pocketgamer.com/pac-man-iphone/review/), [Pocket Gamer Android](https://www.pocketgamer.com/pac-man-android/review/)].
- Swipe has its own known failure modes: unreliable recognition (App Store complaints that one direction fails), and
  **latency when the game waits for the finger to lift**. A web Pac-Man port's devlog states the swipe scheme "has input
  delay, due to it not registering any inputs until your finger's been lifted"
  ([itch.io devlog](https://itch.io/devlog/550689/this-is-awkward.amp)) [cited].
- A game-design essay argues D-pads are poor on touchscreens for twitch games and recommends swipes plus mechanics that
  limit the number of choices (no instant reversal in its example)
  ([Game Developer: "Nimble Quest vs. the D-pads"](https://gamedeveloper.com/design/nimble-quest-vs-the-d-pads), 2013, one designer's opinion) [cited].

**Recommendation [derived from the above, to be playtested]:**

1. **Default: floating swipe zone.** Pointer events on a touch layer covering the lower part of the screen (portrait) or both
   sides (landscape). Direction fires on `pointermove` once the drag exceeds a threshold (`max(10 px, 3 % of the short viewport edge)`),
   using the dominant axis; then **re-anchor the origin to the current point** so one continuous drag can issue consecutive
   turns without lifting. Releasing does nothing: the cat keeps swimming.
2. **Optional on-screen D-pad** in Settings (fixed position, 56+ px buttons, left or right handed) for players who dislike
   swiping. Both modes share the same `wantedDir` plumbing.
3. A tap on the maze starts or resumes. Never wait for `pointerup` to emit a direction.

```ts
// swipe.ts: pure recogniser. Feed pointer samples, get an optional direction. Unit and property testable.
export interface SwipeState { ax: number; ay: number; active: boolean }
export function swipeDown(x: number, y: number): SwipeState { return { ax: x, ay: y, active: true }; }
export function swipeMove(s: SwipeState, x: number, y: number, thresholdPx: number): [SwipeState, Dir | null] {
  if (!s.active) return [s, null];
  const dx = x - s.ax, dy = y - s.ay;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < thresholdPx) return [s, null];
  const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "R" : "L") : (dy > 0 ? "D" : "U");
  return [{ ax: x, ay: y, active: true }, dir];     // re-anchor
}
```

### 3.5 Browser behaviour on touch devices

- `touch-action: none` on the game surface stops the browser claiming the gesture for pan/zoom; otherwise it fires
  `pointercancel` and your drag dies. Treat `pointercancel` as a release. Use `setPointerCapture` so a drag that leaves the
  element keeps reporting ([MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action),
  [MDN Pointer events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events)) [cited].
- **Accessibility caveat:** MDN warns `touch-action: none` can stop low-vision users zooming. Apply it to the game surface
  only, not to menus or settings [cited]. `touch-action: manipulation` on `body` removes the double-tap-to-zoom wait and the
  click delay [cited].
- **iOS ignores `user-scalable=no`** (and min/max scale) since iOS 10, so the viewport meta tag cannot block zoom
  ([WebKit: New Interaction Behaviors in iOS 10](https://webkit.org/?p=7367)) [search]. WebKit also notes
  `touch-action: manipulation` opts a subtree into immediate taps ([WebKit: More Responsive Tapping](https://webkit.org/blog/5610/more-responsive-tapping-on-iOS/)) [search]. caniuse shows `touch-action` fully supported from iOS Safari 13 ([caniuse](https://caniuse.com/css-touch-action)) [cited]; some reports of double-tap zoom surviving on certain elements, so [verify-on-device].
- **Pull-to-refresh and rubber banding.** `overscroll-behavior: none` on `html` and `body` is the standard fix
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/overscroll-behavior)) [cited], but WebKit bugs
  [275947](https://bugs.webkit.org/show_bug.cgi?id=275947) and [176454](https://bugs.webkit.org/show_bug.cgi?id=176454) report it
  does not reliably stop pull-to-refresh on iOS [search]. Belt and braces: `overscroll-behavior: none`,
  `touch-action: none` on the game surface, a non-passive `touchmove` listener on the surface calling `preventDefault()`,
  and `position: fixed; inset: 0` with `overflow: hidden` on the play shell. [verify-on-device]
- Also set `user-select: none; -webkit-user-select: none; -webkit-touch-callout: none` and `contextmenu` `preventDefault()`
  on the game surface to stop the long-press menu.

### 3.6 Haptics

`navigator.vibrate()` needs sticky user activation and returns a boolean
([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate)) [cited]. Support (caniuse, fetched today):
Chrome for Android and Samsung Internet yes; **Safari on iOS and macOS no** (versions through 27.x); Firefox for Android
"partial" ([caniuse](https://caniuse.com/mdn-api_navigator_vibrate)) [cited]. The W3C implementation report says Firefox for Android has the API present but
vibration disabled since version 79 and that WebKit never shipped it ([W3C report](https://w3c.github.io/vibration/reports/implementation.html)) [cited].
So haptics are a Chromium-Android progressive enhancement only. Cheap to add (`catDied` `[60,40,120]`, `sharkEaten` `25`,
`powerEaten` `15`), but invisible to iPhone players. Provide a Settings toggle, default on, feature-detected.

### 3.7 Orientation and fullscreen

`screen.orientation.lock()` is not supported on iOS Safari (caniuse through 26.3), and a WebKit thread says iPhone lacks the
HTML Fullscreen API that lock depends on ([caniuse](https://caniuse.com/mdn-api_screenorientation_lock), [WebKit 257695](https://bugs.webkit.org/show_bug.cgi?id=257695)) [search]. Do not attempt a lock.
Design the layout to work in both orientations (portrait: maze on top, controls below; landscape: maze centred, HUD and
controls on the sides).

---

## 4. Rendering performance

### 4.1 Internal resolution and scaling

- Decide the logical canvas as `tiles * tileSize` (for example 20 x 22 tiles at 8 px = 160 x 176, close to a 160 x 144
  Game Boy Color screen; the maze design lane owns the exact figure).
- **Integer scaling.** MDN: scale a small canvas up rather than draw a large one, and prefer not to scale at all; CSS
  `image-rendering: pixelated` gives nearest-neighbour scaling for pixel art, Baseline widely available since January 2020
  ([MDN optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas),
  [MDN `image-rendering`](https://developer.mozilla.org/en-US/docs/Web/CSS/image-rendering)) [cited]. Fractional device
  pixel ratios (1.25, 1.5, 2.625 on many Androids) give uneven pixel sizes. To avoid it, size the backing store to an exact
  integer multiple of the logical size in **device** pixels:

```ts
export function fit(cssW: number, cssH: number, dpr: number, W: number, H: number) {
  const k = Math.max(1, Math.floor(Math.min((cssW * dpr) / W, (cssH * dpr) / H))); // integer scale in device px
  return { backingW: W * k, backingH: H * k, cssW: (W * k) / dpr, cssH: (H * k) / dpr, k };
}
// canvas.width = backingW; canvas.height = backingH; canvas.style.width/height = css px; ctx.imageSmoothingEnabled = false;
// ctx.setTransform(k, 0, 0, k, 0, 0) so the game draws in logical units. Letterbox with page background.
```
- Re-run `fit` from a `ResizeObserver` and when DPR changes (a `matchMedia("(resolution: Ndppx)")` listener that is
  re-armed after each change, per [MDN `devicePixelRatio`](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio)) [cited].
  Read `getBoundingClientRect` only in these handlers, never per frame (no layout thrash).
- `getContext("2d", { alpha: false })` lets the browser skip compositing transparency [cited, MDN optimizing canvas]. Use
  integer destination coordinates: fractional ones trigger sub-pixel anti-aliasing work [cited].

### 4.2 Static layer and sprite atlas

- **Draw the maze once** into an offscreen canvas (`OffscreenCanvas` or a detached `<canvas>`), then `drawImage` it each
  frame (one call). Dots are the only part that changes: either redraw them each frame (a couple of hundred 2 x 2 rects
  is cheap; measure before optimising) or erase a dot's tile on the offscreen layer when eaten.
- **Bake sprites from code at startup.** Define each sprite as a string grid with a palette letter per pixel, rasterise all
  frames into one atlas canvas, then `createImageBitmap(atlas)`; MDN notes ImageBitmaps draw faster because they cannot change, and
  `ImageBitmap.close()` frees them [cited]. Recoloured variants (frightened sharks, flash frames) are extra atlas rows
  baked at startup, so there is no per-frame tinting.
- **No scaling inside `drawImage`**, and no `shadowBlur` or canvas text in the hot path (MDN lists both as costly) [cited].
  HUD and menus live in the DOM (also better for accessibility), with a pixel font via `next/font`, which self-hosts
  at build time with no request to Google ([Vercel docs on `next/font`](https://vercel.com/docs/frameworks/full-stack/nextjs)) [cited].
  Font choice and licence are an open question (section 9).
- Budget: this is a ~30-sprite scene at 160 x 176; even a low-end phone should sit far inside 16.6 ms. Add an engine
  `perf.test.ts` and a manual "6x CPU throttle" check in Chrome DevTools rather than building a profiler.

### 4.3 Reduced motion and flashing

- `prefers-reduced-motion: reduce` is Baseline widely available; read it with `matchMedia` and listen for `change`
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)) [cited]. MDN names scaling and
  panning of large objects as typical triggers. Our candidates: screen shake on death (omit entirely when reduced),
  full-screen colour flash on level clear (replace with a static tint), animated sea background (freeze), camera-like zooms.
- **Flashing.** WCAG 2.3.1 (Level A): nothing may flash more than three times per second unless below the general and red
  flash thresholds; the area exemption is a flash occupying no more than about 25 % of a 10 degree visual field
  ([WCAG 2.3.1 understanding doc](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)) [cited].
  The "sharks about to stop fleeing" blink is gameplay information, so keep it but cap at 3 Hz and make it a **shape/pattern
  change as well as a colour change** (see section 7). Provide a Settings "Reduce effects" switch defaulting from the media query.

---

## 5. Deploying on Vercel Hobby

### 5.1 Static export vs the default build

Setting `output: "export"` makes `next build` emit a plain `out/` folder (HTML, JS, CSS) that "can be deployed and hosted on any
web server that can serve HTML/CSS/JS static assets"; with it there is no Next.js server at request time. Unsupported
under export: dynamic routes without `generateStaticParams`, request-dependent route handlers, cookies, rewrites,
redirects, `headers()` config, Proxy, ISR, default image optimisation, Draft Mode, Server Actions, intercepting routes
([Next.js static exports](https://nextjs.org/docs/app/guides/static-exports), docs last updated 2026-12-02) [cited].
A pure client game uses none of it.

**Recommendation: use `output: "export"`.** Reasons:

1. It is a **guardrail**: the build fails the moment anyone adds a server feature, so we cannot accidentally create
   function invocations. A default build with all-static pages also serves from the CDN, but nothing prevents drift.
2. Hobby's function allowances (1,000,000 invocations, 4 CPU-hours, 360 GB-hours memory) are irrelevant to a static site,
   and the image-optimisation allowances (5,000 transformations) never come into play because we use no `next/image`
   ([Vercel Hobby plan](https://vercel.com/docs/plans/hobby)) [cited].
3. Precedent in the repo: `Notion` and `super-smash` use `output: "export"` in `next.config.ts` [cited, local]. (`super-smash`
   deploys the export to Cloudflare Workers static assets; the other siblings are default builds on Vercel with a per-project
   `.vercel/project.json`.)

Caveats and how to handle them:

- **`next start` does not apply to an export.** The sibling Playwright configs use `pnpm run build && pnpm exec next start`
  (`island-empire/playwright.config.ts`). For us, serve `out/` with a static server (a 20-line `scripts/serve-out.mjs`
  using `node:http`, or the `serve` package as a devDependency; adding a dependency is David's call) [general; verify
  `next start` behaviour on first run]. Optionally also run `next dev` for fast local iteration.
- **Headers must move to `vercel.json`.** `headers()` in `next.config.ts` is unsupported under export, but
  `vercel.json` `headers` apply to static files ([vercel.json reference](https://vercel.com/docs/project-configuration/vercel-json)) [cited].
- **Detection of `out/` on Vercel.** I could not find a Vercel page that states how the Next.js preset treats
  `output: "export"`; a 2022 forum build log showed `out` with `Serverless Functions: 0` [search]. **Verify on the first
  preview deploy** (build log should show zero functions). If Vercel does not pick up `out`, set `"outputDirectory": "out"`
  in `vercel.json` ([reference](https://vercel.com/docs/project-configuration/vercel-json)) [cited].
- A new Vercel project must be created and linked for `catfish-caper/` (each sibling has its own `.vercel/project.json`);
  that needs David's Vercel auth.

### 5.2 Hobby limits that matter for a static game (as of 2026-12-18)

From [Vercel limits](https://vercel.com/docs/limits), [Hobby plan](https://vercel.com/docs/plans/hobby),
[fair-use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) [cited]:

| Limit | Hobby | Relevance |
|---|---|---|
| Fast Data Transfer | first 100 GB per month | A ~0.5 MB first load fits ~200,000 loads. Not the constraint. |
| CDN Requests | first 1,000,000 per month | **The binding limit.** About 6 to 10 requests per cold load (HTML, JS chunks, CSS, font, manifest, icons) means roughly 100,000 to 170,000 cold loads per month [derived]. Return visits hit browser cache. |
| Function invocations, Active CPU, memory | 1,000,000, 4 CPU-hours, 360 GB-hours | Zero with a static export. |
| Deployments per day | 100 | Fine. |
| Build time per deployment | 45 min | Fine (build is well under a minute). |
| Static file uploads (CLI) | 100 MB source | Our code-drawn art means the source is tiny. |
| Concurrent deployments | 1 | Fine. |
| Over-limit behaviour | The team can be paused; usually a 30-day wait before the feature works again and a paused team "doesn't resume on its own" | Reason to keep requests lean and to not put an analytics beacon on every frame. |
| Commercial use | **Hobby is for personal, non-commercial use only** per Vercel's terms | A free hobby game is fine. No ads or paid features while on Hobby. [search: [Terms](https://vercel.com/terms)] |

To spend fewer requests: few JS chunks (one route, no dynamic imports for the game), no image files (art is code), one
font file (or none), and inline the manifest via `app/manifest.ts` (generated at build). Web Analytics (50,000 events
per month on Hobby) and Speed Insights (10,000 events) are optional; skip for v1 unless David wants them.

### 5.3 Caching headers

Vercel's default for static responses is `cache-control: public, max-age=0, must-revalidate`; Next.js hashed assets under
`/_next/static/` get `max-age=31536000, immutable` automatically
([Vercel Cache-Control docs](https://vercel.com/docs/caching/cache-control-headers)) [cited]. So the default behaviour is
already right: HTML revalidates on every load (so a new deploy is picked up immediately) and hashed bundles are cached forever.
Add `vercel.json` only for (a) a short browser TTL on unhashed files in `public/` (icons, manifest) and (b) a few hardening
headers:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "headers": [
    { "source": "/(.*)", "headers": [
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" }
    ] },
    { "source": "/icons/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=86400" }] }
  ]
}
```
A strict CSP is deliberately omitted (Next injects inline scripts; a nonce-based CSP needs a server). Note each `headers`
entry counts toward the 2,048 "routes per deployment" limit; we use a handful [cited, limits page].

### 5.4 PWA and offline: is it worth it?

- **Manifest and icons: yes, cheap.** Next supports `app/manifest.ts` ([manifest docs](https://nextjs.org/docs/app/api-reference/file-conventions/metadata/manifest)); the file is a Route Handler cached by default, so it should prerender under export,
  but I did not confirm under `output: "export"` [verify at first build]. Use `display: "fullscreen"`: MDN documents the fallback
  chain fullscreen to standalone to minimal-ui to browser ([MDN display](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/display)) [cited]. Provide 192 and 512 px icons (one maskable) plus an `apple-touch-icon`, and `theme_color`.
- **Do not set `orientation`** (and never call `lock()`): see 3.7. Let the layout adapt.
- **Install prompt:** Next's PWA guide itself advises against a custom `beforeinstallprompt` button because it does not work
  on Safari iOS ([guide](https://nextjs.org/docs/app/guides/progressive-web-apps)) [cited]. Skip it. iOS 26 treats Home Screen
  sites as web apps anyway [search].
- **Service worker and offline: not worth it for v1.** Upside: play on a plane. Costs: cache-invalidation bugs against a
  game that redeploys often, a new library (Next's guide points at Serwist) and, per the WebKit reports in 1.6, iOS audio
  already misbehaves after backgrounding. It is a good "v1.1" feature and the static export makes it easy later.

---

## 6. Testing a canvas game

### 6.1 Unit and property tests (Vitest + fast-check)

The repo standard is Vitest `^4.1.10` with jsdom and `fast-check ^4.3.0` (see `super-smash/package.json`, and
`island-empire/research/00-repo-conventions.md`). Run engine tests under `// @vitest-environment node` so any accidental
DOM use fails immediately. Put pure engine code in `src/engine`, a layering test beside it, and shared
`assertInvariants(state)` that both tests and the debug handle call.

Properties to write (each is a one-liner with `fc.assert(fc.property(...))`; fast-check shrinks failures to a minimal input
sequence and prints a seed and path for replay, per
[fast-check model-based docs](https://fast-check.dev/docs/advanced/model-based-testing/)) [cited]:

1. **No actor inside a wall** after every tick, for any seed and any input array (`fc.array(fc.constantFrom(null, "U","D","L","R"), { maxLength: 3000 })`).
2. **Dots monotonic:** `dotsRemaining` never increases; it equals the count of dot cells; score never decreases.
3. **Lives:** never negative; increases only on the tick that emits `lifeGained`.
4. **Determinism:** same `(seed, inputs)` gives the same final state hash; running in one batch equals running tick by tick.
5. **Bounds and tunnel:** positions always inside the maze; an actor moves at most one speed-step per tick except across a tunnel wrap.
6. **No teleport** into a wall via a buffered turn (the cornering logic is the classic bug source).
7. **Mode timers** (chase/scatter/flee) only advance while `phase === "playing"`.
8. **Pause is a no-op:** ticks while paused never change game state.
9. **Seed isolation:** the PRNG in the state is the only source; stripping it makes frightened-shark movement deterministic.

Use `fc.commands` (model-based testing) for the shell-level state machine: commands `Press(dir)`, `Tick(n)`, `Pause`, `Resume`,
`Restart`; a trivial model of "phase and tick count"; `check()` gates illegal commands; `run()` asserts engine invariants
[cited concept: commands implement `check/run/toString`; runners `modelRun` and `asyncModelRun`].

Also unit-test the pure helpers: `swipe.ts`, `fit()`, `songEvents`, `stickDir`, `audioDirector`, `rng.ts` (known vectors),
and a "golden" test for the pixel-art atlas builder (hash of the rasterised RGBA).

### 6.2 "A bot plays a level" (proving levels are winnable)

Two complementary mechanisms, both pure Vitest, no browser:

1. **Static reachability.** BFS from the spawn proves every dot, power item and the cat's start are in one connected
   component, and tunnels link correctly. This catches level-data bugs in milliseconds and needs no simulation.
2. **Dynamic proof by search, then freeze it as a fixture.** Because shark AI is deterministic (RNG only when fleeing), the
   game from a given seed is a deterministic puzzle. A bot (BFS to the nearest dot with a danger heuristic, using power items
   when cornered, or a beam search over input sequences) finds a winning input log per shipped level. A script commits the
   **winning replay** (`{ seed, inputs }`) as JSON; the unit test replays it and asserts `phase === "levelCleared"` and the
   final state hash. Any engine change that breaks winnability, or changes behaviour at all, fails CI; an intentional change
   regenerates fixtures with a script. A second bot test runs a simple "greedy cautious" bot across 50 seeds with sharks
   disabled and requires clearing within a tick budget (checks pathing and the win condition). This mirrors the repo's
   `Risk/src/engine/bots` precedent.

### 6.3 Playwright end-to-end

Sibling precedents to reuse: a **debug handle** on `window` enabled by `?debug=1` or a build-time env flag
(`island-empire/src/game/debug.ts`: `window.__islandDebug`, `NEXT_PUBLIC_ISLAND_DEBUG=1` inlined at build) and a
**touch spec** that dispatches CDP `Input.dispatchTouchEvent` for drags (`island-empire/e2e/touch.spec.ts`) [cited, local]. Playwright's own
`page.touchscreen` only taps; swipes need dispatched touch events or CDP ([Playwright touch events](https://playwright.dev/docs/touch-events)) [search].

Debug handle (production-safe: only installed when flagged):

```ts
window.__catfishDebug = {
  getState: () => structuredClone(snapshot(cur)),   // plain data: phase, tick, score, lives, dotsLeft, actors
  hash: () => stateHash(cur),
  pause: () => runtime.pause(), resume: () => runtime.resume(),
  step: (n = 1, input?: Dir | null) => { runtime.stepSync(n, input); },   // runs n engine ticks, draws once, loop paused
  seed: (s: number) => runtime.restart({ seed: s }),
  audio: () => ({ state: audioCtx?.state ?? "none", muted }),
  setReducedMotion: (v: boolean) => settings.set({ reduceEffects: v }),
};
```

- **Deterministic stepping.** Primary method: `step(n)` with the real loop paused. Playwright's `page.clock`
  (`install`, `pauseAt`, `runFor`) also fires animation frames and timers
  ([Playwright clock](https://playwright.dev/docs/clock)) [cited], but the page does not say whether `performance.now`
  is controlled, so do not depend on it for the loop [verify]. Keep `clock` for testing real-time features (pause on blur).
- **Flows:** title to start; keyboard moves the cat (assert the tile changed via `getState`); eat a power item and assert sharks
  flee (state flag); death consumes a life; pause on `visibilitychange` (dispatch the event after overriding
  `document.visibilityState`); mute persists across reload (`localStorage`); mobile project swipes issue turns; gamepad via
  `page.addInitScript` stubbing `navigator.getGamepads`.
- **Screenshots.** `await expect(page).toHaveScreenshot()` with `maxDiffPixels`; Playwright baselines are per OS and
  browser (`chromium-darwin`), must be generated in the same environment, and live in a committed `-snapshots` folder
  ([Playwright snapshots](https://playwright.dev/docs/test-snapshots)) [cited]. Canvas output is deterministic if
  smoothing is off, text is DOM (masked), and the sim is stepped to a fixed tick under a fixed seed. The same spec can write the README
  screenshots into `docs/screenshots`, as `island-empire/e2e/screenshots.spec.ts` does.
- **Projects:** `desktop-chrome` and `mobile-chrome` (Pixel 7) as in the sibling config. Honour a `PORT` env var (the
  sibling config explains why stray `next dev` servers collide on :3000).
- **Artifact to test:** serve the exported `out/` so the suite tests exactly what deploys (the sibling config makes the
  same argument for a production build over `next dev`).
- Real audio, real haptics, and real iOS behaviour cannot be automated here: they stay on a manual device checklist
  (section 9, open question list, and the QA step in the build phase).

---

## 7. Accessibility (what is reasonable for an arcade game)

Reference: [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/full-list/) (Basic tier items relevant here) [cited].

- **Colour is never the only signal** (GAG basic). Make each shark identifiable by silhouette (fin shape, stripes, eyes) and
  position as well as hue; make "frightened" a different sprite (wide eyes, droopy fin, sweat drop), not just blue. The
  University of Cologne Color Universal Design guide: do not convey information in colour alone, use redundant coding
  (shape, pattern, position), keep brightness contrast, be careful with red on dark backgrounds
  ([guide](https://jfly.uni-koeln.de/color/)) [cited]. Take hues from the Okabe-Ito colour-blind-safe palette (orange
  `#E69F00`, sky blue `#56B4E9`, bluish green `#009E73`, yellow `#F0E442`, blue `#0072B2`, vermilion `#D55E00`, reddish
  purple `#CC79A7`) [general; those hex values are widely published but the page I opened only shows them as an image].
  Keep cat vs maze vs sharks distinct in **luminance**, not only hue. Check sprites with a colour-vision-deficiency
  simulator (Chrome DevTools Rendering panel has one) [general].
- **Pause** exists on keyboard (`Esc`/`P`), gamepad (Start), touch (a visible pause button, 44+ px) and auto-pauses on hidden or blurred (section 2.2).
- **Remappable keys** (GAG basic): a small settings list for the four directions and pause, stored by `event.code`. WASD and arrows
  both bound by default. Keep gamepad fixed to the standard mapping in v1.
- **Game speed option** (GAG basic: "include an option to adjust the game speed"): 75 / 100 / 125 % via `speedScale` (section 2.1). Cheap and determinism-safe. Optionally a difficulty
  selector (lives, shark speed) in engine config.
- **Separate volume or mutes** for music and effects (GAG basic). Do not carry essential information in sound alone (GAG basic): every audio cue
  (flee ending, life lost) has a visual twin.
- **Reduced motion and flashing** (section 4.3). A "Reduce effects" setting, defaulting to the OS preference, off-switch for shake and flashes, flash rate 3 Hz or less, and a small blinking area.
- **Text.** Use at least 16 CSS px for body text, HUD at 16 to 24 px (a pixel font drawn at 8 px design size times integer scale),
  4.5:1 contrast against the background [general; WCAG 1.4.3], no text baked into the canvas that is not mirrored in the DOM.
- **Screen readers.** Reflex gameplay on a maze is not meaningfully playable by a screen reader and we should say so
  plainly. Reasonable scope: canvas gets `role="img"` with an `aria-label` summarising the game; HUD values are real DOM text;
  a visually hidden `role="status"` (implicit polite) region announces milestones only: "Life lost, 2 left", "Level 3 clear",
  "Extra life", "Game over, score 5400". MDN's guidance: create the live region empty in the initial markup, use `polite`,
  and avoid rapid-fire updates ("so rapid as to be annoying"), so **do not announce each dot or each score tick**
  ([MDN live regions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions)) [cited].
  Menus and settings are normal focusable DOM controls with visible focus.
- **Touch targets** 44 x 44 CSS px or larger [general; Apple HIG, WCAG 2.5.5 AAA, 2.5.8 AA is 24 px]. Left- or right-handed D-pad option.
- **Do not trap the keyboard:** only handle keys while the game surface is focused or active; never swallow Tab, F-keys or modifier combos.

---

## 8. Repo conventions to match (observed)

From `island-empire`, `Risk`, `super-smash`, `Linear`, and `island-empire/research/00-repo-conventions.md` [cited, local]:

- **Stack and pins:** `next 16.3.0`, `react 19.2.8`, `react-dom 19.2.8`, `typescript ^5`, `tailwindcss ^4` +
  `@tailwindcss/postcss`, `vitest ^4.1.10`, `@vitest/coverage-v8`, `@playwright/test ^1.56.1`, `fast-check ^4.3.0`,
  `jsdom`, `@testing-library/*`, `eslint ^9` + `eslint-config-next 16.3.0`; **pnpm** (`pnpm-lock.yaml`, `pnpm-workspace.yaml`).
- **Scripts:** `dev`, `build`, `start`, `lint` (`eslint .`), `test` (`vitest run`), `test:watch`, `test:e2e`, `test:e2e:ui`, `typecheck` (`tsc --noEmit`), `verify` (typecheck, lint, test).
- **`next.config.ts`:** `reactStrictMode: true`, `devIndicators: false`, `agentRules: false`, and
  `turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) }` (comment explains why: sibling lockfile confusion);
  plus `output: "export"` for ours.
- **Docs per project:** `README.md` (with screenshots in `docs/screenshots`), `SPEC.md`, `DECISIONS.md`, `research/NN-topic.md`, `e2e/`,
  `src/engine` with a layering test, `vitest.config.mts`, `vitest.setup.ts` (shims for `matchMedia`, `ResizeObserver`, etc.).
  For a canvas game also stub `HTMLCanvasElement.getContext` and `AudioContext` in `vitest.setup.ts`.
- **Gotcha called out in the siblings:** the repo path contains a space, so use `fileURLToPath(new URL(...))`, not `URL.pathname`.
- **Playwright:** configurable `PORT`, `workers: 1`, `retries` only in CI, projects `desktop-chrome` + `mobile-chrome` (Pixel 7),
  tests the production artifact, debug flag inlined at build time.

---

## 9. What our spec should say (checklist)

**Audio**
1. All sound is synthesised in code; no audio files. Voice set: pulse at 12.5/25/50/75 % (via `PeriodicWave`), 32-step wave voice, LFSR noise (15 and 7 bit). Per-duty loudness trim.
2. The engine emits typed `GameEvent`s; an `audioDirector` maps events to SFX ids; a `synth` module owns the `AudioContext`. No audio import inside `src/engine`.
3. SFX set: `munch` A/B alternating, `pearl` + flee loop (+ faster gate when ending), `eatShark` with chain pitch, `death`, `ready`, `levelClear`, `extraLife`, `bonus`, `sonar`, UI ticks. Three music tracks (title, in-game low mix, game over). All original.
4. Music via a pure `songEvents` plus the 25 ms / 100 ms lookahead scheduler. SFX one-shots start at `currentTime`.
5. Unlock on the first gesture from the title screen. Any state but `running` shows a "Tap for sound" chip. `recoverAudio()` rebuilds the context after iOS interruptions. No `webkitAudioContext` shim.
6. Master gain with click-free fades; separate Music and SFX volume plus a mute, persisted in `localStorage` (`catfish-caper:v1:settings`), read in an effect. `ctx.suspend()` when muted or hidden.
7. iOS silent switch: default respects it, with a hint; `audioSession.type = "playback"` is a feature-detected option (pending David).

**Loop and engine**
8. Fixed 60 Hz step, accumulator, 100 ms frame clamp (extra time dropped), interpolated render snapped to whole pixels, no interpolation across tunnel wraps, animation frames driven by tick count.
9. Pause on `visibilitychange` hidden and on blur; no auto-resume; accumulator reset on resume; StrictMode-safe start/stop.
10. Engine: pure `step(state, input) -> { state, events }`, integer fixed-point positions, PRNG state inside `state` (`splitmix32`), deterministic shark AI, copy-on-write dot grid, layering test banning `Math.random`, clocks, DOM, React.
11. Runs are replayable as `{ version, seed, inputs }`; state hash exposed for tests.

**Input**
12. Keyboard by `event.code` (arrows + WASD), held-key stack, `preventDefault` only for arrows/space while active, clear keys on blur.
13. `wantedDir` buffer with pre/post-turn window; momentary inputs expire after ~250 ms; reversal immediate; input sampled once per tick.
14. Gamepad polled in the loop, standard mapping only, 0.5 radial deadzone with axis hysteresis, D-pad overrides stick, Start pauses.
15. Touch default = floating swipe zone that fires on `pointermove` past a ~10 px threshold and re-anchors; optional fixed on-screen D-pad in Settings; `pointercancel` treated as release.
16. Play shell: `touch-action: none` on the game surface only, `overscroll-behavior: none`, a non-passive `touchmove` guard, `user-select: none`, no orientation lock, layouts for portrait and landscape. Haptics via `navigator.vibrate` (Chromium Android only), toggleable.

**Rendering**
17. Logical resolution is small (about 160 x 176); integer-scale backing store in device pixels; `image-rendering: pixelated`; `alpha: false`; resize and DPR listeners; no layout reads per frame.
18. Maze pre-rendered once; sprites defined as code-drawn pixel grids baked into one atlas at startup (`createImageBitmap`); recoloured variants baked, not tinted live. HUD, menus and dialogs are DOM.
19. Reduced motion: "Reduce effects" setting defaulting to `prefers-reduced-motion`; no shake; no full-screen flashes; blink at 3 Hz or less with a shape change too.

**Deployment**
20. `output: "export"`, no functions, no `next/image`, no server features; `next.config.ts` keeps `reactStrictMode`, `devIndicators: false`, `agentRules: false`, pinned `turbopack.root`.
21. `vercel.json` carries the headers (hardening plus a short TTL on unhashed `public/` files); `outputDirectory: "out"` only if the first preview deploy does not detect it; confirm zero functions in the build log.
22. Hobby budget documented: CDN requests (1M per month) is the binding limit; no per-frame network calls, no analytics in v1; personal, non-commercial use only.
23. PWA: manifest (`display: fullscreen`), icons, `apple-touch-icon`, theme colour. No service worker and no orientation lock in v1. High scores in `localStorage` only (versioned, validated on read, capped list).

**Testing**
24. Vitest and fast-check on the engine (properties 1 to 9 in section 6.1) plus model-based commands for the shell state machine; unit tests for `swipe`, `fit`, `songEvents`, `audioDirector`, `rng`, `stickDir`.
25. Level proof: BFS reachability plus committed winning-replay fixtures per level (found by a bot or search) replayed in CI; a regeneration script.
26. Playwright (desktop-chrome + mobile-chrome): `window.__catfishDebug` behind `NEXT_PUBLIC_CATFISH_DEBUG=1` or `?debug=1`; step-driven determinism; keyboard, CDP swipe, pause-on-hidden, mute persistence, screenshots of fixed ticks; run against the exported `out/`.
27. A written manual device checklist (real iPhone and Android): audio unlock, silent switch, app-switch recovery, pull-to-refresh, double-tap zoom, swipe feel, orientation change, notch/safe areas.

**Accessibility**
28. Shape and luminance differ per actor in addition to colour (Okabe-Ito hues); frightened state has its own sprite; every audio cue has a visual twin.
29. Pause everywhere; remappable keys; game-speed option (75/100/125 %); separate music/SFX volume; 16 px+ text; polite `aria-live` status for milestones only; focus is never trapped.

### Open questions (for David / the spec lane)

1. **iOS silent switch:** respect it (my default) or force `audioSession.type = "playback"` so sound always plays (it can interrupt the user's music)?
2. **Touch default:** are you happy with floating swipe as default and an optional D-pad? (Evidence is anecdotal. I recommend a quick playtest on a real phone before locking it.)
3. **In-game music:** ship a gameplay loop (more Pokémon-like, costs composition time) or only title/jingles plus the ambient sonar?
4. **Pixel font:** a web font such as "Press Start 2P" via `next/font` (I believe it is SIL OFL but did not verify the licence) or a code-drawn bitmap font like the sprites (zero dependencies, consistent with the brief, more work)?
5. **Vercel project:** a new project must be created and linked for `catfish-caper/` (needs your Vercel auth); also confirm static export detection on the first preview deploy.
6. **`next start` with export:** confirm the e2e server approach (tiny `node:http` script vs `serve` devDependency; a new dependency is your call).
7. **Haptics:** worth including given it only works on Chromium Android?
8. **Offline/PWA:** manifest-only for v1 (my recommendation) or also a service worker via Serwist?
9. **Leaderboard:** `localStorage` only is assumed. A global board would need a function and a database (still feasible on Hobby, as the Neon-backed siblings show) but breaks the "pure static, zero invocations" property.
10. **Shark AI determinism:** are you OK with fully deterministic chasers (only frightened movement random)? It enables the winning-replay proof but makes the level learnable (arguably classic).

---

## 10. Sources

**Audio**
- Game Boy hardware: [Pan Docs, Audio](https://gbdev.io/pandocs/Audio.html), [Audio registers](https://gbdev.io/pandocs/Audio_Registers.html), [Audio details](https://gbdev.io/pandocs/Audio_details.html). Secondary: [GB APU deep dive](https://aidanvidal.github.io/posts/GameBoy_Dev_APU.html) (its duty diagram labels disagree with the Pan Docs; I used the Pan Docs and the Fourier formulas).
- Web Audio: [MDN createPeriodicWave](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/createPeriodicWave), [MDN Best practices](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices), [MDN AudioContext constructor](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/AudioContext), [web.dev: scheduling web audio with precision (A Tale of Two Clocks)](https://web.dev/articles/audio-scheduling), [Chrome autoplay policy](https://developer.chrome.com/blog/autoplay), [caniuse Web Audio](https://caniuse.com/audio-api).
- iOS: [MDN AudioSession.type](https://developer.mozilla.org/en-US/docs/Web/API/AudioSession/type), WebKit bugs [273511](https://bugs.webkit.org/show_bug.cgi?id=273511), [276016](https://bugs.webkit.org/show_bug.cgi?id=276016), [264473](https://bugs.webkit.org/show_bug.cgi?id=264473), [237322](https://auto-bugs.webkit.org/show_bug.cgi?id=237322), [heise: iOS 26 Home Screen web apps](https://heise.de/-10749652), [WebKit: Safari 26.0 features](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/).
- Prior art: [ZzFX](https://github.com/KilledByAPixel/ZzFX) (MIT), [`apu` npm](https://www.npmjs.com/package/apu).

**Game loop, determinism, input**
- [Fix Your Timestep](https://gafferongames.com/post/fix_your_timestep/), [MDN Anatomy of a video game](https://developer.mozilla.org/en-US/docs/Games/Anatomy), [MDN visibilitychange](https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event), [bryc PRNGs](https://github.com/bryc/code/blob/master/jshash/PRNGs.md).
- [MDN KeyboardEvent.code](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/code), [MDN Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API), [W3C Gamepad standard mapping](https://w3c.github.io/gamepad/#remapping), [MDN Pointer events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events), [MDN touch-action](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action), [MDN overscroll-behavior](https://developer.mozilla.org/en-US/docs/Web/CSS/overscroll-behavior), [caniuse touch-action](https://caniuse.com/css-touch-action), WebKit [iOS 10 interaction changes](https://webkit.org/?p=7367), [responsive tapping](https://webkit.org/blog/5610/more-responsive-tapping-on-iOS/), bugs [275947](https://bugs.webkit.org/show_bug.cgi?id=275947), [176454](https://bugs.webkit.org/show_bug.cgi?id=176454).
- Pac-Man control feel: [Pac-Man Dossier](https://pacman.holenet.info/), [Game Developer: Nimble Quest vs. the D-pads](https://gamedeveloper.com/design/nimble-quest-vs-the-d-pads), [itch.io devlog: swipe delay](https://itch.io/devlog/550689/this-is-awkward.amp), [itch.io devlog: keyboard vs controller](https://itch.io/devlog/520494/control-bugs.amp), reviews [Windows Central](https://windowscentral.com/pac-man-review), [Pocket Gamer iPhone](https://www.pocketgamer.com/pac-man-iphone/review/), [Pocket Gamer Android](https://www.pocketgamer.com/pac-man-android/review/).
- Haptics and orientation: [MDN vibrate](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate), [caniuse vibrate](https://caniuse.com/mdn-api_navigator_vibrate), [W3C Vibration implementation report](https://w3c.github.io/vibration/reports/implementation.html), [caniuse orientation lock](https://caniuse.com/mdn-api_screenorientation_lock), [WebKit 257695](https://bugs.webkit.org/show_bug.cgi?id=257695).

**Rendering and accessibility**
- [MDN optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas), [MDN devicePixelRatio](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio), [MDN image-rendering](https://developer.mozilla.org/en-US/docs/Web/CSS/image-rendering), [MDN prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion).
- [WCAG 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html), [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/full-list/), [Color Universal Design (Univ. of Cologne)](https://jfly.uni-koeln.de/color/), [MDN ARIA live regions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions).

**Deployment**
- [Next.js static exports](https://nextjs.org/docs/app/guides/static-exports), [Next.js PWA guide](https://nextjs.org/docs/app/guides/progressive-web-apps), [Next.js manifest](https://nextjs.org/docs/app/api-reference/file-conventions/metadata/manifest), [MDN manifest display](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/display).
- [Vercel limits](https://vercel.com/docs/limits), [Vercel Hobby plan](https://vercel.com/docs/plans/hobby), [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines), [Vercel Cache-Control headers](https://vercel.com/docs/caching/cache-control-headers), [vercel.json reference](https://vercel.com/docs/project-configuration/vercel-json), [Vercel Next.js docs](https://vercel.com/docs/frameworks/full-stack/nextjs), [Vercel Terms](https://vercel.com/terms).

**Testing**
- [Playwright snapshots](https://playwright.dev/docs/test-snapshots), [Playwright clock](https://playwright.dev/docs/clock), [Playwright touch events](https://playwright.dev/docs/touch-events), [fast-check model-based testing](https://fast-check.dev/docs/advanced/model-based-testing/), [fast-check intro](https://fast-check.dev/docs/introduction/).

**Local (this repo)**
- `Risk/README.md` and `Risk/src/engine/layering.test.ts` (pure engine plus layering test), `island-empire/playwright.config.ts`, `island-empire/e2e/touch.spec.ts`, `island-empire/src/game/debug.ts`, `island-empire/research/00-repo-conventions.md`, `super-smash/package.json` and `super-smash/next.config.ts` (static export), `island-empire/vercel.json`.
