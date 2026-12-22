import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { SHARK_ORDER } from "@/engine";

import { SPRITE_KINDS, allSpriteKeys, atlasSize, paintSprite, sprite, spriteKeyString, type SpriteKey, type SpriteKind } from "./atlas";
import { CAT_BLUSH, CAT_BODY, CAT_TAIL, DAZED, INK, LOGO, SHARK_PALETTE, onLattice } from "./palette";
import { coloursOf, setCanvasFactory } from "./pixels";
import { noCanvasFactory, rasterFactory } from "./testing/rasterContext";

const KEYS = allSpriteKeys();
/** Tidbit's sprites: the swim, faint and cheer frames, her head on the HUD, and the title mascot. */
const TIDBIT_KINDS: readonly SpriteKind[] = ["cat", "catFaint", "catCheer", "lifeIcon", "mascot"];

describe("the sprite atlas (SPEC §10, §11)", () => {
  beforeEach(() => setCanvasFactory(rasterFactory));
  afterEach(() => setCanvasFactory(null));

  it("has a painter, and at least one key, for every sprite kind", () => {
    for (const kind of SPRITE_KINDS) {
      const keys = KEYS.filter((k) => k.kind === kind);
      expect(keys.length, kind).toBeGreaterThan(0);
      for (const key of keys) expect(coloursOf(paintSprite(key)).size, spriteKeyString(key)).toBeGreaterThan(0);
    }
  });

  it("keys every sprite uniquely by kind|palette|dir|frame", () => {
    const strings = KEYS.map(spriteKeyString);
    expect(new Set(strings).size).toBe(strings.length);
    expect(spriteKeyString({ kind: "shark", palette: "hunter", dir: "right", frame: 2 })).toBe("shark|hunter|right|2");
    expect(spriteKeyString({ kind: "shark", palette: "hunter", dir: "left", frame: 2, tilt: "up" })).toBe("shark|hunter|left|2|up");
  });

  it("paints lazily and caches each key once", () => {
    const before = atlasSize();
    const key: SpriteKey = { kind: "treasure", palette: "crab" };
    const a = sprite(key);
    const b = sprite(key);
    expect(a).toBe(b);
    expect(atlasSize()).toBe(before + 1);
  });

  it("still yields drawable runs when no canvas exists", () => {
    setCanvasFactory(noCanvasFactory);
    const s = sprite({ kind: "cat", dir: "right", frame: 0 });
    expect(s.canvas).toBeNull();
    expect(s.runs.length).toBeGreaterThan(10);
  });

  it("draws actors on a 16×16 canvas, tiles on 8×8 and the catnip sprig on 10×10", () => {
    for (const key of KEYS) {
      const buf = paintSprite(key);
      if (["cat", "catFaint", "catCheer", "shark", "dazed", "dazedWarn", "returning", "bubble", "treasure"].includes(key.kind)) {
        expect([buf.w, buf.h], spriteKeyString(key)).toEqual([16, 16]);
      }
      if (["crumb", "ink", "lifeIcon", "inkIcon"].includes(key.kind)) {
        expect([buf.w, buf.h], spriteKeyString(key)).toEqual([8, 8]);
      }
      // The catnip sprig is 10×10, drawn a pixel up and left so it stands out of its tile.
      if (key.kind === "catnip") expect([buf.w, buf.h], spriteKeyString(key)).toEqual([10, 10]);
    }
  });

  it("generates the left-facing frames as mirrors of the right", () => {
    for (const shark of SHARK_ORDER) {
      const right = paintSprite({ kind: "shark", palette: shark, dir: "right" });
      const left = paintSprite({ kind: "shark", palette: shark, dir: "left" });
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) expect(left.data[y * 16 + x]).toBe(right.data[y * 16 + (15 - x)]);
      }
    }
  });
});

describe("sprite colours (SPEC §8.2)", () => {
  it("puts every painted pixel on the RGB555 lattice", () => {
    for (const key of KEYS) {
      for (const c of coloursOf(paintSprite(key))) expect(onLattice(c), `${spriteKeyString(key)} ${c}`).toBe(true);
    }
  });

  it("gives every sprite at most 3 visible colours plus transparent", () => {
    // Exceptions, each documented: Tidbit (her HUD head and title mascot too) is three OBJ
    // palettes sharing the ink (body, tail, blush; lane 02 §3.2), checked
    // below; the logo is title art, a 4-colour BG palette.
    for (const key of KEYS) {
      if (TIDBIT_KINDS.includes(key.kind) || key.kind === "logo") continue;
      expect(coloursOf(paintSprite(key)).size, spriteKeyString(key)).toBeLessThanOrEqual(3);
    }
  });

  it("builds Tidbit and her mascot from three 3-colour palettes (body, tail, blush) that share the ink", () => {
    const allowed = new Set([INK, CAT_BODY.base, CAT_BODY.light, CAT_TAIL.base, CAT_TAIL.light, CAT_BLUSH.base, CAT_BLUSH.light]);
    const keys = KEYS.filter((k) => TIDBIT_KINDS.includes(k.kind));
    expect(keys.some((k) => k.kind === "mascot")).toBe(true);
    for (const key of keys) {
      for (const c of coloursOf(paintSprite(key))) expect(allowed.has(c), `${spriteKeyString(key)} ${c}`).toBe(true);
    }
  });

  it("draws the title mascot as its own larger sprite, not a scale-up of the 16×16 Tidbit", () => {
    for (const frame of [0, 1]) {
      const buf = paintSprite({ kind: "mascot", frame });
      expect(buf.w).toBeGreaterThanOrEqual(40);
      expect(buf.h).toBeGreaterThanOrEqual(40);
      const colours = coloursOf(buf);
      for (const c of [CAT_BODY.base, CAT_TAIL.base, CAT_BLUSH.base, CAT_BLUSH.light]) expect(colours.has(c), c).toBe(true);
    }
    // Frame 1 flicks the fluke: the two frames differ.
    expect(paintSprite({ kind: "mascot", frame: 1 }).data).not.toEqual(paintSprite({ kind: "mascot", frame: 0 }).data);
  });

  it("keeps each logo word to one 4-colour background palette", () => {
    for (const word of ["CATFISH", "CAPER"]) {
      const colours = coloursOf(paintSprite({ kind: "logo", palette: word }));
      expect(colours.size).toBeLessThanOrEqual(4);
      expect(colours.has(LOGO.outline)).toBe(true);
    }
  });

  it("shows a dazed shark in seafoam (D19), and its warning in the shark's own colours", () => {
    for (const shark of SHARK_ORDER) {
      const dazed = coloursOf(paintSprite({ kind: "dazed", palette: shark, dir: "right" }));
      expect([...dazed].sort()).toEqual([DAZED.base, DAZED.light, INK].sort());
      const warn = coloursOf(paintSprite({ kind: "dazedWarn", palette: shark, dir: "right" }));
      expect(warn.has(SHARK_PALETTE[shark].base)).toBe(true);
    }
  });

  it("gives the four sharks four different silhouettes, level and tilted", () => {
    for (const tilt of [undefined, "up", "down"] as const) {
      const shapes = SHARK_ORDER.map((shark) =>
        paintSprite({ kind: "shark", palette: shark, dir: "right", tilt })
          .data.map((c) => (c === null ? "." : "#"))
          .join(""),
      );
      expect(new Set(shapes).size, tilt ?? "level").toBe(4);
    }
  });

  it("draws sharks only in side profile: every shark key faces right or left (D21)", () => {
    for (const key of KEYS.filter((k) => ["shark", "dazed", "dazedWarn", "returning"].includes(k.kind))) {
      expect(["right", "left"], spriteKeyString(key)).toContain(key.dir);
    }
  });

  it("tilts a shark nose-up or nose-down rather than turning it to face the viewer", () => {
    for (const shark of SHARK_ORDER) {
      const top = (tilt?: "up" | "down") => {
        const buf = paintSprite({ kind: "shark", palette: shark, dir: "right", tilt });
        // The topmost opaque row in the front quarter (the head) and the back quarter (the tail).
        const rowOf = (x0: number, x1: number) => {
          for (let y = 0; y < 16; y++) for (let x = x0; x < x1; x++) if (buf.data[y * 16 + x] !== null) return y;
          return 16;
        };
        return { head: rowOf(11, 16), tail: rowOf(0, 5) };
      };
      const level = top();
      const up = top("up");
      const down = top("down");
      expect(up.head, `${shark} nose up`).toBeLessThan(level.head);
      expect(down.head, `${shark} nose down`).toBeGreaterThan(level.head);
      expect(up.tail, `${shark} tail drops`).toBeGreaterThanOrEqual(level.tail);
    }
  });
});
