/**
 * The four mazes, one per zone, in play order (SPEC §3.9). Each lives in its
 * own file as ASCII rows; `mazes.test.ts` parses and validates every one.
 *
 * All four are original layouts (D1, D14): none follows the arcade's or its
 * sequels' corridor skeletons, den surroundings or power-item positions.
 */
import type { MazeDef } from "@/engine";

import { KELP } from "./kelp";
import { SHALLOWS } from "./shallows";
import { TRENCH } from "./trench";
import { WRECK } from "./wreck";

export const MAZES: readonly MazeDef[] = [SHALLOWS, KELP, WRECK, TRENCH];
