import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createPlayback, createRecorder } from "./inputLog.ts";

describe("input log", () => {
  it("round trips any sequence of holds", () => {
    fc.assert(fc.property(fc.array(fc.boolean(), { maxLength: 500 }), (holds) => {
      const recorder = createRecorder();
      holds.forEach((h, tick) => recorder.note(tick, h));
      const play = createPlayback(recorder.log);
      expect(holds.map((_, tick) => play(tick))).toEqual(holds);
    }));
  });

  it("stores only the changes", () => {
    const recorder = createRecorder();
    [false, true, true, false].forEach((h, tick) => recorder.note(tick, h));
    expect(recorder.log).toEqual([1, 3]);
  });
});
