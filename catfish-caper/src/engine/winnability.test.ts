// @vitest-environment node
import { describe, expect, it } from "vitest";

import { runAutopilot } from "./testing/autopilotRun";
import { TEST_MAZES } from "./testing/fixtures";

/**
 * SPEC §11 "Winnability": on each board, the autopilot clears level 1 on at
 * least 3 of 5 committed seeds. The autopilot is deliberately simple (§3.12),
 * so this proves the board and the tuning leave a fair route, not that the
 * game is easy. The content slice re-points the same helper at the shipped
 * mazes.
 */
const SEEDS = [1, 2, 3, 4, 5];

describe("winnability (SPEC §11)", () => {
  for (const def of TEST_MAZES) {
    it(`the autopilot clears level 1 of ${def.id} on at least 3 of 5 seeds`, () => {
      const runs = SEEDS.map((seed) => runAutopilot(def, seed));
      const cleared = runs.filter((r) => r.cleared).length;
      expect(cleared, runs.map((r, i) => `seed ${SEEDS[i]}: ${r.cleared ? "cleared" : "lost"} in ${r.ticks}`).join("; ")).toBeGreaterThanOrEqual(3);
    });
  }
});
