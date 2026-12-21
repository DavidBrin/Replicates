/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";

import { LATTICE, fadeHex, onLattice, snapChannel, INK, WHITE } from "./palette";
import paletteSource from "./palette.ts?raw";

/**
 * SPEC §8.2: every hex sits on the RGB555 lattice, and `palette.ts` is the
 * only file in `src/render` that spells one.
 */
const HEX = /#[0-9a-fA-F]{6}\b/g;

const sources = import.meta.glob(["./**/*.ts", "./**/*.tsx", "!./**/*.test.ts", "!./palette.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

describe("the palette (SPEC §8.2)", () => {
  const hexes = Array.from(new Set(paletteSource.match(HEX) ?? []));

  it("spells a sensible number of colours", () => {
    expect(hexes.length).toBeGreaterThan(40);
  });

  it.each(hexes)("%s sits on the RGB555 lattice", (hex) => {
    expect(onLattice(hex)).toBe(true);
  });

  it("writes every hex in lower case", () => {
    for (const hex of hexes) expect(hex).toBe(hex.toLowerCase());
  });

  it("uses a dark-violet ink, never pure black", () => {
    expect(INK).toBe("#181039");
    expect(hexes).not.toContain("#000000");
  });

  it("is the only render file that spells a hex", () => {
    const offenders = Object.entries(sources)
      .filter(([, text]) => /#[0-9a-fA-F]{6}\b/.test(text))
      .map(([path]) => path);
    expect(Object.keys(sources).length).toBeGreaterThan(10);
    expect(offenders).toEqual([]);
  });
});

describe("the lattice helpers", () => {
  it("has 32 values per channel from 0 to 255", () => {
    expect(LATTICE).toHaveLength(32);
    expect(LATTICE[0]).toBe(0);
    expect(LATTICE[31]).toBe(255);
    LATTICE.forEach((v, c5) => expect(v).toBe((c5 << 3) | (c5 >> 2)));
  });

  it("is the bit-replication lattice every SPEC colour uses, not round(c5·255/31)", () => {
    // SPEC §8.2's prose formula differs from lane 02's `from5` at four values
    // (c5 = 3, 7, 24, 28), and the SPEC's own colours — the ink #181039, the
    // tail #39c6b5 — sit on bit replication. The colours win; the prose is
    // the thing to fix.
    const differ = LATTICE.map((v, c5) => [c5, v, Math.round((c5 * 255) / 31)] as const).filter(([, a, b]) => a !== b);
    expect(differ.map(([c5]) => c5)).toEqual([3, 7, 24, 28]);
    expect(onLattice("#181039")).toBe(true);
    expect(onLattice("#39c6b5")).toBe(true);
  });

  it("snaps any channel to the nearest lattice value", () => {
    for (let c = 0; c < 256; c++) expect(LATTICE).toContain(snapChannel(c));
  });

  it("refuses hexes off the lattice or badly formed", () => {
    expect(onLattice("#123456")).toBe(false);
    expect(onLattice("#ff9c3")).toBe(false);
  });

  it("fades in four snapped steps and lands exactly on the target", () => {
    expect(fadeHex("#ef6b7b", WHITE, 0)).toBe("#ef6b7b");
    expect(fadeHex("#ef6b7b", WHITE, 4)).toBe(WHITE);
    for (let s = 0; s <= 4; s++) expect(onLattice(fadeHex("#296bbd", WHITE, s))).toBe(true);
  });
});
