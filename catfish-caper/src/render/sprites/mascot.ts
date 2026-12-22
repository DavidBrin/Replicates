/**
 * The title mascot (D24): Tidbit drawn large and front-on for the title and
 * story screens — a sprite of its own, not a scale-up of the 16×16 swim
 * frames. A round head with cheeks wider than the jaw, big shiny eyes, a pink
 * nose over a small "w" mouth, three tabby stripes on the forehead, pink
 * inner ears and blush, a cream bib with paws held in front, and a scaled
 * teal fish tail that curls round to one side and up into a forked fluke.
 * Frame 1 flicks the fluke.
 *
 * Three palettes share the ink, as the 16×16 Tidbit does: the tabby body,
 * the fish tail and the blush (nose, ears, cheeks, eye shine).
 *
 * Legend: o orange · c cream · k ink detail · t teal · f foam (scale arcs and
 * fin rays) · p pink · w white (eye shine) · h whisker (cream, painted past
 * the outline).
 */
import { CAT_BLUSH, CAT_BODY, CAT_TAIL, INK } from "../palette";
import type { PixelBuffer } from "../pixels";
import { buildMap, type MapStyle, type Rows } from "./build";

const STYLE: MapStyle = {
  legend: {
    o: CAT_BODY.base,
    c: CAT_BODY.light,
    k: INK,
    t: CAT_TAIL.base,
    f: CAT_TAIL.light,
    p: CAT_BLUSH.base,
    w: CAT_BLUSH.light,
    h: CAT_BODY.light,
  },
  outline: INK,
  overlay: "h",
};

const MASCOT_A: Rows = [
  "........o......................o................",
  "........ooo..................ooo................",
  "........ooooo..............ooooo................",
  "........oopoooo..........oooopoo................",
  "........oopppoooo......oooopppoo................",
  ".........oppppooooooooooooppppo.................",
  ".........oppppoooookkoooooppppo.................",
  ".........oppooookookkookooooppo.................",
  ".........oooooookookkookooooooo.................",
  ".........ooooooooookkoooooooooo.................",
  "........oooooooooooooooooooooooo................",
  "........ooookkkooooooooookkkoooo................",
  ".......kkookwwkkooooooookwwkkookk...............",
  ".......ooookwkkkooooooookwkkkoooo...............",
  ".......kkookkkkkooooooookkkkkookk...............",
  "......oooookkkwkooooooookkkwkooooo..............",
  "..hh...oooookkkooooooooookkkooooo...hh..........",
  "....hhooooooooooccccccccoooooooooohh............",
  "......ooopppooocccppppcccooopppooo..............",
  ".hhhhooooooooooccccppccccoooooooooohhhh.........",
  "......ooooooooocckckkckccooooooooo..............",
  "....hh.ooooooooccckcckcccoooooooo.hh............",
  "..hh......ooooooccccccccoooooo......hhttt.......",
  "...........oooooooooooooooooo........tftttttttt.",
  ".............oooooooooooooo.........ttfftttttft.",
  "...............oooooooooo...........tttfttttfttt",
  "..............ooocccccccoo...........ttffttffttt",
  ".............ooooocccccoooo..........tttfttfttt.",
  ".............oooooocccooooo...........tttttfttt.",
  "............ooookkkooookkkoo...........ttttttt..",
  ".............ookccckookccck.............tttt....",
  ".............oocccccooccccc.............tttt....",
  "..............occcccooccccc............ttfft....",
  "...............okckooookcktt...........ttttt....",
  "...............ttooooootttftttt......ttttttt....",
  "................ttoffotffttffttttttttttfftt.....",
  ".................tttttttttttttttttttttttttt.....",
  "..................ttftttftttftttftttfttttt......",
  "...................tttfttffttffttffttfftt.......",
  ".....................ttttttttttttttttttt........",
  ".......................tttttttftttftttt.........",
  "..........................ttttttttttt...........",
];

const MASCOT_B: Rows = [
  "........o......................o................",
  "........ooo..................ooo................",
  "........ooooo..............ooooo................",
  "........oopoooo..........oooopoo................",
  "........oopppoooo......oooopppoo................",
  ".........oppppooooooooooooppppo.................",
  ".........oppppoooookkoooooppppo.................",
  ".........oppooookookkookooooppo.................",
  ".........oooooookookkookooooooo.................",
  ".........ooooooooookkoooooooooo.................",
  "........oooooooooooooooooooooooo................",
  "........ooookkkooooooooookkkoooo................",
  ".......kkookwwkkooooooookwwkkookk...............",
  ".......ooookwkkkooooooookwkkkoooo...............",
  ".......kkookkkkkooooooookkkkkookk...............",
  "......oooookkkwkooooooookkkwkooooo..............",
  "..hh...oooookkkooooooooookkkooooo...hh..........",
  "....hhooooooooooccccccccoooooooooohh............",
  "......ooopppooocccppppcccooopppooo..............",
  ".hhhhooooooooooccccppccccoooooooooohhhh.........",
  "......ooooooooocckckkckccooooooooo..............",
  "....hh.ooooooooccckcckcccoooooooo.hh....ttt.....",
  "..hh......ooooooccccccccoooooo......hh.ttftt....",
  "...........oooooooooooooooooo..........ttftttttt",
  ".............oooooooooooooo............ttftttttt",
  "...............oooooooooo.............tttftttttf",
  "..............ooocccccccoo.............ttfftttft",
  ".............ooooocccccoooo............tttfttftt",
  ".............oooooocccooooo.............ttttfttt",
  "............ooookkkooookkkoo............tttttttt",
  ".............ookccckookccck..............tttttt.",
  ".............oocccccooccccc..............tttt...",
  "..............occcccooccccc.............ttftt...",
  "...............okckooookckttt...........ttttt...",
  "...............ttooooootttftttt.......ttttftt...",
  "................ttoffotffttffttttttttttffttt....",
  ".................ttttttttttttttttttttttttttt....",
  "..................ttttttftttftttftttftttftt.....",
  "....................ttfttffttffttffttffttt......",
  ".....................tttttttttttttttttttt.......",
  ".......................tttttttftttfttttt........",
  "..........................ttttttttttt...........",
];

export const MASCOT_FRAMES = 2;
/** The canvas: the 48×42 map with a pixel of room on every side for the outline. */
export const MASCOT_W = 50;
export const MASCOT_H = 44;

export function paintMascot(frame: number): PixelBuffer {
  return buildMap(frame % 2 === 1 ? MASCOT_B : MASCOT_A, STYLE, { w: MASCOT_W, h: MASCOT_H, x: 1, y: 1 });
}
