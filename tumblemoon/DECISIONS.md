# Tumblemoon: decision log

## D1: An original game in a known genre
**Decision.** The one-button momentum-hill mechanic is the genre's. The hero, name,
world, art, sound, rules for dawn, water and the leap, and every number are ours.
**Why.** Mechanics are not protected expression; art, audio and characters are.

## D2: The look is a hand-pulled linocut
**Decision.** Few flat inks per land, tone only from tapered gouge marks, a constant
misregistration, ink salt. No gradients, no blur, no glow.
**Why.** A limited technique followed strictly looks deliberate, it can be drawn
entirely in code, and it shares nothing with catfish-caper's pixel art.

## D3: Dawn is the chaser and is drawn, not metered
**Decision.** Dawn is a position in the world that gains on the pangolin. The player
reads it as a cut sunburst sliding in from the left, not as a bar.
**Why.** The threat is also the most beautiful thing on the screen.

## D4: Nothing on the hills stops you dead
**Decision.** A thud keeps at least half the speed, and holding uphill slows to a crawl
but never to a stop. Water is the exception since D12.
**Why.** The genre's best-known frustration is one bad tap ending all momentum.

## D5: Tuning was simulated before anything was drawn
**Decision.** `scripts/simulate.ts` plays eight kinds of player over forty seeds.
**Result.** Median run since D13: never pressing 15 s, always pressing 16 s, novice 21 s,
casual 31 s, good 72 s, perfect 129 s. Before it: 37, 45, 89, 120, 157 and 233 s.

## D6: Vite and TypeScript, no framework
**Decision.** This folder does not use Next.js as its siblings do.
**Why.** There is no server, no route and no data. One canvas and a few HTML panels
do not need React, and a static single-file build can be opened or hosted anywhere.

## D7: Menus are HTML, the world is canvas
**Why.** Real buttons bring focus, keyboard, screen readers and scaling for free.

## D8: Tonight's trail ignores the multiplier
**Decision.** The daily seed comes from the player's local date and is scored at x1.
**Why.** A daily score must compare like with like.

## D9: The ghost is an input log
**Decision.** The best run of the day is stored as the ticks where the button changed,
and replayed through the same deterministic engine.
**Why.** It costs a few hundred numbers and cannot drift from the rules.

## D10: What the spec review changed
**Decision.** The experience review measured the first draft and most of it was adopted:
a calm coach policy (the raw autopilot switched about 196 times in 30 s), fixed gentle
opening hills, dawn easing off during a swim (undone by D12), a double outline, a dark-skied negative, a
paper label for the HUD, and the rules against mud. Goals went from eight pages to four
and inks from six to four, on one screen.
**Not adopted.** Dropping the ghost: it is a dozen lines on a deterministic engine.

## D11: What the code reviews changed, and what they did not
**Changed.** Goals announced mid-run are kept when a run is left early. A trail left early
sets no daily best, because its ghost would have no ending. Keys and gamepad buttons held
across a menu must be let go before they count. Erasing progress also discards the run in
play. The coach never goes quiet while it is set to On.
**Declined.** Trimming land data behind the player: an hour of Stroll measured 9.1 MB of
heap against 7.8 MB at twenty minutes. Splitting `draw()` into update and draw: it takes a
time step by design, and the rule that drawing changes nothing is for the painters below it.

## D12: Runs end sooner, and the water is planned
**Why.** The first person to play it said that most people would roll forever, and that the
water had no plan: it should cost real momentum, always be clearable, and end the run for
anyone who arrives without speed.
**Dawn.** It starts closer, can never fall more than 130 m behind, and gains 7 units a
second every second with no top speed. The old one levelled off below what a good player
averages. It no longer slows for a swimmer.
**Water.** Every land now ends in the same long slide and ramp. A test takes players of five
kinds to each slide, and one standing still at the top, and searches for a moment to press
and a fifth of a second in which letting go clears the water. One always exists. In a wider
measurement of 670 arrivals none was impossible: the window was usually over half a second,
half a second from a standstill, and a tenth of a second in the tightest single case.
Falling short with speed keeps 40% of it. Falling short without it ends the run.
**Telling people.** A signpost at the top of each slide, a warning and the coach's words until
the first leap, and a result line that says why. A simulated newcomer who follows the coach
a fifth of a second late clears the first water in 60 runs of 60. Getting there exposed
faults in the coach: it ignored drag, and it took the cliff behind the ramp for a slope to
roll down and land on, so it said "Hold" just where to let go.
**Review.** A Claude review found that last fault and a worse one: about one take-off in a
hundred was not seen as a leap, because the tick ended a hair past the lip, and a fast
pangolin could drown. Crossing the lip is now always a take-off, with a test for each.
**Kept out.** Stroll has no end, so there the water only slows the pangolin.
**Saved games.** Goals that shorter runs put out of reach were lowered, and whoever had met
the old one keeps it. Records from the old rules are dropped, since they could not be beaten.

## D13: Height buys time, and the tempo climbs
**Why.** After D12 the same player liked how dawn picks up the tempo and wanted more of it, but
not to fall asleep in mid-air: going above the clouds should push the sun back, so that
height keeps a run alive.
**Tempo.** The engine's time step grows through a run, so everything quickens together while
every hill, flight and leap keeps its shape. What could be cleared still can, with less time
to react. The music follows. Clocks a player reads, such as moonstruck's, stay in real time.
**Clouds.** The line came down from 640 to 470 units above the middle ground, because a good
player used to reach it once in three runs and now does about eight times in one. Knocking
dawn back was not enough: measured, it added two seconds, since dawn is usually as far
behind as it can be. So each climb also takes a second and a half off the clock that speeds
dawn up. A perfect player lives 129 s instead of 93; dawn still always wins.
**Mid-air.** Dawn can draw level with a flight but only ends a run on the ground.

## D14: Wide on a phone, and nothing printed on the pangolin
**Why.** The same player asked for the game to lie horizontally on a phone, and for the text not
to cover the character.
**Wide.** An upright phone shows little of the hill ahead, which is what the game is about. iPhones
do not let a page lock its orientation, and many phones have rotation locked, so the page does not
ask or wait: on an upright touch screen the whole stage lies on its side and fills it. Turn the
phone and it is upright; if the phone turns its own screen, the stage stands straight. Everything
is laid out against the stage with container queries, so neither case needs its own layout. A
narrow window on a computer is left alone.
**Nothing on the pangolin.** One module, `src/render/keepout.ts`, knows where the pangolin and the
labels are. The pangolin's outline is measured every frame, since its tail swings farther than
any fixed box would allow. Score words and the coach go above it, or ahead of it on a high
flight when there is no room above. The camera keeps it below the score label. Notices moved to its
right. The pause and result panels leave its side of the screen free, and once asleep it moves over
before the result opens. The label on a low screen is two short rows.
**Held by tests.** One plays ten runs at five screen sizes and fails if any word touches the
pangolin; another does the same in the browser for labels, notices and panels.
