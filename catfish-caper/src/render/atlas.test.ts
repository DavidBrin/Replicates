import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { SHARK_ORDER } from "@/engine";

import { SPRITE_KINDS, allSpriteKeys, atlasSize, paintSprite, sprite, spriteKeyString, type SpriteKey } from "./atlas";
import { CAT_BODY, CAT_TAIL, DAZED, INK, LOGO, SHARK_PALETTE, onLattice } from "./palette";
import { coloursOf, setCanvasFactory } from "./pixels";
import { noCanvasFactory, rasterFactory } from "./testing/rasterContext";

const KEYS = allSpriteKeys();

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
    expect(spriteKeyString({ kind: "shark", palette: "hunter", dir: "up", frame: 2 })).toBe("shark|hunter|up|2");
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

  it("draws actors on a 16×16 canvas and tiles on 8×8", () => {
    for (const key of KEYS) {
      const buf = paintSprite(key);
      if (["cat", "catFaint", "catCheer", "shark", "dazed", "dazedWarn", "returning", "bubble", "treasure"].includes(key.kind)) {
        expect([buf.w, buf.h], spriteKeyString(key)).toEqual([16, 16]);
      }
      if (["crumb", "catnip", "ink", "lifeIcon", "inkIcon"].includes(key.kind)) {
        expect([buf.w, buf.h], spriteKeyString(key)).toEqual([8, 8]);
      }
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
    // Exceptions, each documented: Tidbit is two OBJ palettes (body + tail, lane
    // 02 §3.2) checked below; the logo is title art, a 4-colour BG palette.
    for (const key of KEYS) {
      if (key.kind === "cat" || key.kind === "catFaint" || key.kind === "catCheer" || key.kind === "logo") continue;
      expect(coloursOf(paintSprite(key)).size, spriteKeyString(key)).toBeLessThanOrEqual(3);
    }
  });

  it("builds Tidbit from exactly two 3-colour palettes that share the ink", () => {
    const body = new Set([INK, CAT_BODY.base, CAT_BODY.light]);
    const tail = new Set([INK, CAT_TAIL.base, CAT_TAIL.light]);
    for (const key of KEYS.filter((k) => k.kind === "cat" || k.kind === "catFaint" || k.kind === "catCheer")) {
      for (const c of coloursOf(paintSprite(key))) expect(body.has(c) || tail.has(c), `${spriteKeyString(key)} ${c}`).toBe(true);
    }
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

  it("gives the four sharks four different silhouettes in every view", () => {
    for (const dir of ["right", "up", "down"] as const) {
      const shapes = SHARK_ORDER.map((shark) =>
        paintSprite({ kind: "shark", palette: shark, dir })
          .data.map((c) => (c === null ? "." : "#"))
          .join(""),
      );
      expect(new Set(shapes).size, dir).toBe(4);
    }
  });
});
