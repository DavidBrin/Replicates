/**
 * Every line of text the game shows outside the HUD (SPEC §7). Text boxes
 * hold at most 2 lines of 24 characters; `text.test.ts` enforces it, because
 * the renderer clips rather than wraps. The font is upper case only and
 * covers A–Z, 0–9, `!?.,'-:/%×`, `♥ ★ ▶ ▼ ◀` and space (SPEC §8.5), so every
 * line here keeps to that set; the same test checks every character.
 *
 * All of it is our own writing (D1).
 */
import type { SharkKind, ZoneId } from "@/engine";

/** A subject of the Field Guide (how-to-play) pages. */
export type GuideSubject = "cat" | "food" | "catnip" | "ink" | "bonus" | "current" | SharkKind;

export interface GuidePage {
  readonly subject: GuideSubject;
  /** Upper case, at most 14 characters. */
  readonly title: string;
  /** One or more text-box pages of up to 2 lines × 24 characters. */
  readonly boxes: readonly (readonly string[])[];
}

/** Text-box limits (SPEC §8.5). */
export const BOX_LINES = 2;
export const BOX_LINE_CHARS = 24;
/** Titles, zone names and maze names (`MazeDef.name`). */
export const TITLE_CHARS = 14;

/** The opening story: text-box pages of up to 2 lines × 24 characters. */
export const STORY_PAGES: readonly (readonly string[])[] = [
  ["FAR BELOW THE WAVES", "LIVES TIDBIT THE MERCAT."],
  ["HALF TABBY, HALF FISH,", "ALL APPETITE FOR KRILL!"],
  ["BUT FOUR SHARKS PROWL", "THE REEF: GNASH, MALLET,"],
  ["JAG AND LITTLE NUB.", "THEY FANCY A CAT SNACK!"],
  ["LUCKILY, ONE SNIFF OF", "CATNIP MAKES THEM WOOZY!"],
  ["EAT EVERY KRILL, TIDBIT,", "AND MIND THOSE FINS!"],
];

/**
 * The Field Guide, one page per subject. The controls page has no sprite of
 * its own, so it shows Tidbit (subject `cat`): the buttons are hers.
 */
export const GUIDE_PAGES: readonly GuidePage[] = [
  {
    subject: "cat",
    title: "TIDBIT",
    boxes: [
      ["THIS IS TIDBIT, A", "MERCAT WITH BIG DREAMS."],
      ["SWIM THE MAZE AND EAT", "EVERY KRILL TO CLEAR IT."],
      ["NINE LIVES? NOT HERE.", "YOU START WITH THREE."],
    ],
  },
  {
    subject: "cat",
    title: "CONTROLS",
    boxes: [
      ["ARROWS OR WASD TO SWIM.", "TAP A TURN BEFORE A GAP!"],
      ["A: SPACE, X OR J.", "B: Z, K OR BACKSPACE."],
      ["START: ENTER, ESC OR P.", "IT PAUSES THE GAME TOO."],
      ["ON A PHONE, USE THE", "D-PAD OR SWIPE TO SWIM."],
      ["GAMEPADS WORK TOO:", "D-PAD OR STICK, A AND B."],
    ],
  },
  {
    subject: "food",
    title: "KRILL",
    boxes: [
      ["KRILL! TINY, PINK AND", "10 POINTS A MOUTHFUL."],
      ["EAT THEM ALL TO CLEAR", "THE MAZE. THEN DIVE ON!"],
    ],
  },
  {
    subject: "catnip",
    title: "CATNIP",
    boxes: [
      ["A SPRIG OF SEA CATNIP.", "ONE SNIFF AND SHARKS"],
      ["GO WOOZY AND SEAFOAM.", "NOW YOU CAN EAT THEM!"],
      ["SHARKS IN A ROW: 100,", "200, 400, 800 POINTS!"],
      ["CATCH ALL FOUR FOR A", "1000 POINT SWEEP! ★"],
      ["WHEN THEY START TO", "FLASH, IT'S WEARING OFF!"],
    ],
  },
  {
    subject: "hunter",
    title: "GNASH",
    boxes: [
      ["GNASH, A GREAT WHITE.", "HE CHASES YOU HEAD-ON."],
      ["WHEN THE KRILL RUN LOW,", "HE GETS FASTER. HURRY!"],
    ],
  },
  {
    subject: "ambusher",
    title: "MALLET",
    boxes: [
      ["MALLET THE HAMMERHEAD", "LIKES TO CUT YOU OFF."],
      ["SHE AIMS A FEW TILES", "AHEAD OF YOUR NOSE."],
    ],
  },
  {
    subject: "pincer",
    title: "JAG",
    boxes: [
      ["JAG, A TIGER SHARK.", "SLY AND STRIPY."],
      ["JAG TEAMS UP WITH GNASH", "TO BOX YOU IN. SNEAKY!"],
    ],
  },
  {
    subject: "shy",
    title: "NUB",
    boxes: [
      ["NUB, A NURSE SHARK.", "SHY, BUT STILL A SHARK."],
      ["NUB CHASES FROM AFAR,", "THEN LOSES NERVE CLOSE."],
    ],
  },
  {
    subject: "ink",
    title: "INK CLOUD",
    boxes: [
      ["PRESS A TO PUFF A CLOUD", "OF INK. ONE PER LIFE."],
      ["SHARKS IN THE INK SWIM", "SLOWLY AND LOSE YOU."],
      ["BLIND SHARKS STILL BITE!", "CATNIP REFILLS YOUR INK."],
    ],
  },
  {
    subject: "current",
    title: "CURRENTS",
    boxes: [
      ["CHEVRONS MARK CURRENTS.", "SWIM WITH ONE TO SPEED"],
      ["UP, AGAINST IT TO SLOW.", "SHARKS FEEL THEM TOO!"],
    ],
  },
  {
    subject: "bonus",
    title: "TREASURE",
    boxes: [
      ["A BUBBLE DRIFTS BY WITH", "TREASURE INSIDE. GRAB IT"],
      ["BEFORE IT POPS! DEEPER", "LEVELS, BIGGER LOOT."],
    ],
  },
];

/** Upper case, at most 14 characters: shown on the zone card. */
export const ZONE_NAMES: Readonly<Record<ZoneId, string>> = {
  shallows: "SHALLOWS",
  kelp: "KELP FOREST",
  wreck: "SHIPWRECK",
  trench: "TRENCH",
};

/** One of these is shown (by level, cycling) in the text box after a clear. */
export const LEVEL_CLEAR_LINES: readonly (readonly string[])[] = [
  ["CLEAN PLATE! TIDBIT", "PURRS HAPPILY."],
  ["BURP! EXCUSE ME.", "ON TO THE NEXT REEF!"],
  ["NOT A KRILL LEFT!", "THE SHARKS LOOK GLUM."],
  ["TIDBIT LICKS HER PAWS.", "MORE, PLEASE!"],
  ["GNASH GNASHES HIS TEETH.", "TOO SLOW, GNASH!"],
  ["THE REEF IS SPOTLESS.", "DEEPER WE GO..."],
  ["PURR-FECT SWIMMING!", "KEEP IT UP, TIDBIT!"],
  ["SPLENDID! NUB CLAPS", "HIS LITTLE FINS."],
];
