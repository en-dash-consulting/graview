import type { Sight, SightTest } from "../types.js";
import { fieldOf, isEmptyValue, isTimeTest, judgedBy, testsOf, type Judging, type SightCondition, type SightConditionSaid } from "./types.js";

/**
 * A FIELD'S VALUE (Graview HQ feature:f-chat-rooms,
 * f-sights-say-a-control-plane): `where` shows a record only when every
 * test holds, `unless` keeps back a record when any test holds. A test
 * here is `is` (one of these values) or `empty` (absent, null or "");
 * the clock's tests are `time.ts`'s. Judged from the record's own fields
 * alone, so only an op touching the record moves it.
 */
const valueTests = (sight: Sight, key: "where" | "unless"): readonly SightTest[] => testsOf(sight[key]).filter((test) => !isTimeTest(test));

/** Whether a value test holds of a record; undefined for a test of neither shape, which a sight cannot judge and so shows nothing by. */
export function valueHolds(test: SightTest, node: { readonly id: string; readonly kind: string }): boolean | undefined {
  const value = fieldOf(node, test.field);
  if ("is" in test) return Array.isArray(test.is) ? test.is.includes(value) : undefined;
  if ("empty" in test) return typeof test.empty === "boolean" ? isEmptyValue(value) === test.empty : undefined;
  return undefined;
}

/** A `where` or `unless` said as a list with nothing in it: a sight declared in code that asks nothing it can judge, and so shows nothing. */
const saysNoTest = (sight: Sight): boolean => (Array.isArray(sight.where) && sight.where.length === 0) || (Array.isArray(sight.unless) && sight.unless.length === 0);

export const FIELD_SAID: SightConditionSaid = {
  name: "field",
  carried: (sight) => saysNoTest(sight) || valueTests(sight, "where").length > 0 || valueTests(sight, "unless").length > 0,
  scoped: true,
  moves: () => [],
  readsClock: false,
};

export const FIELD_CONDITION: SightCondition = /* @__PURE__ */ judgedBy(FIELD_SAID, ({ sight, node }: Judging): boolean => {
  if (saysNoTest(sight)) return false;
  // Shown only when every `where` test surely holds and every `unless` test surely does not: one that cannot be judged keeps the record back.
  for (const test of valueTests(sight, "where")) if (valueHolds(test, node) !== true) return false;
  for (const test of valueTests(sight, "unless")) if (valueHolds(test, node) !== false) return false;
  return true;
});
