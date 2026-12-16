import { FIELD_CONDITION } from "./field.js";
import { FOLLOWS_CONDITION } from "./follows.js";
import { MINE_CONDITION } from "./mine.js";
import { TIME_CONDITION } from "./time.js";
import type { SightCondition } from "./types.js";
import { VIA_OWN_CONDITION } from "./via-own.js";

/**
 * EVERY CONDITION A SIGHT MAY CARRY (Graview HQ
 * feature:f-sights-say-a-control-plane), in the order a judgment asks
 * them: the record's own fields first, then the clock, what it names, and
 * whose it is. `sees`, `scopedSight`, the served log's re-judging and the
 * sight clock each read this list, so a condition is added here once and
 * every one of them knows it (`every-sight-condition-says-what-moves-it`).
 */
export const SIGHT_CONDITIONS: readonly SightCondition[] = [FIELD_CONDITION, TIME_CONDITION, FOLLOWS_CONDITION, MINE_CONDITION, VIA_OWN_CONDITION];

export type { Judging, Joined, SeesOptions, SightCondition } from "./types.js";
