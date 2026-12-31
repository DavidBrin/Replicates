import { describe, expect, it } from "vitest";
import { localDate, moonPhase, moonPhaseName } from "./moon.ts";

/** Days between a phase and the one wanted, the short way round. */
const daysOff = (iso: string, want: number) => {
  const d = Math.abs(moonPhase(new Date(iso)) - want);
  return Math.min(d, 1 - d) * 29.530588853;
};

describe("moon", () => {
  it.each(["2024-01-25T17:54Z", "2024-09-18T02:34Z", "2025-01-13T22:27Z", "2026-01-03T10:03Z"])("is full on %s", (iso) => {
    expect(daysOff(iso, 0.5)).toBeLessThan(1);
    expect(moonPhaseName(moonPhase(new Date(iso)))).toBe("Full moon");
  });

  it.each(["1999-12-07T22:32Z", "2024-04-08T18:21Z", "2025-01-29T12:36Z", "2026-01-18T19:52Z"])("is new on %s", (iso) => {
    expect(daysOff(iso, 0)).toBeLessThan(1);
    expect(moonPhaseName(moonPhase(new Date(iso)))).toBe("New moon");
  });

  it("names the eight phases and wraps round", () => {
    expect([0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 0.99].map(moonPhaseName)).toEqual([
      "New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon",
      "Waning gibbous", "Last quarter", "Waning crescent", "New moon",
    ]);
  });

  it("dates the player's own day", () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});
