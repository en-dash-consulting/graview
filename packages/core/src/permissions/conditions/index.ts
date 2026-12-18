import { CREDENTIAL_CONDITION, CREDENTIAL_SAID } from "./credential.js";
import { FIELD_CONDITION, FIELD_SAID } from "./field.js";
import { FOLLOWS_CONDITION, FOLLOWS_SAID } from "./follows.js";
import { HELD_IN_CONDITION, HELD_IN_SAID } from "./held-in.js";
import { MINE_CONDITION, MINE_SAID } from "./mine.js";
import { REACHED_FROM_CONDITION, REACHED_FROM_SAID } from "./reached-from.js";
import { TIME_CONDITION, TIME_SAID } from "./time.js";
import type { SightCondition, SightConditionSaid } from "./types.js";
import { VIA_OWN_CONDITION, VIA_OWN_SAID } from "./via-own.js";

/**
 * EVERY CONDITION A SIGHT MAY CARRY (Graview HQ
 * feature:f-sights-say-a-control-plane), in the order a judgment asks
 * them: the record's own fields first, then the clock, what it names, what
 * names it, whose it is, and the roles the seat holds in it. `sees`, `scopedSight`, the served log's re-judging and the
 * sight clock each read this list, so a condition is added here once and
 * every one of them knows it (`every-sight-condition-says-what-moves-it`).
 */
export const SIGHT_CONDITIONS: readonly SightCondition[] = [FIELD_CONDITION, TIME_CONDITION, FOLLOWS_CONDITION, REACHED_FROM_CONDITION, MINE_CONDITION, VIA_OWN_CONDITION, HELD_IN_CONDITION, CREDENTIAL_CONDITION];

/** The same conditions, in the same order, as each says what it is without judging a record (`SightConditionSaid`): what telling one sight from another reads. */
export const SIGHT_CONDITIONS_SAID: readonly SightConditionSaid[] = [FIELD_SAID, TIME_SAID, FOLLOWS_SAID, REACHED_FROM_SAID, MINE_SAID, VIA_OWN_SAID, HELD_IN_SAID, CREDENTIAL_SAID];

export type { Judging, Joined, SeesOptions, SightCondition, SightConditionSaid } from "./types.js";
