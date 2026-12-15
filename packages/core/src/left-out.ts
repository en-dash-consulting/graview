import { MARKS } from "./graph/archived.js";
import { isBounded, unbounded } from "./permissions/policy.js";
import type { Principal } from "./permissions/types.js";
import { seenBy, type Viewed } from "./seen.js";

/*
 * WHETHER A BOUNDED SEAT WAS SERVED LESS THAN THE SEAT ALONE (Graview HQ
 * feature:f-seat-bounded-by-another-seat). A file of its own, on
 * `@graview/core/seat`: the host asks it as it serves a bounded seat, and
 * says the answer on the wire (`servedLeftOut`), so no page judges it.
 */

/** What `leftOut` answered of a store, seat by seat, while the store stands where it did. */
const ANSWERED = new WeakMap<object, Map<string, { readonly at: string; readonly out: boolean }>>();

/** Each record a view serves, as its id and the fields it is served (the marks aside, which no face shows). */
function shape(view: Viewed): Map<string, string> {
  const out = new Map<string, string>();
  for (const node of view.graph.snapshot().nodes) {
    out.set(
      node.id,
      Object.keys(node)
        .filter((field) => !MARKS.has(field))
        .sort()
        .join("\u0000"),
    );
  }
  return out;
}

/**
 * WHETHER ANYTHING WAS LEFT OUT of what a seat bounded by another's sight
 * (`Principal.boundBy`) is served: a record, a link or a field the seat
 * alone would be served and the bounded seat is not. Yes or no — never how
 * many, which, or of what kind, since that would say what is kept from the
 * bound. False for a seat bounded by nobody. Judged as the store stands
 * now, so it follows records and sights as they change.
 */
export function leftOut(store: Viewed, principal: Principal): boolean {
  if (!isBounded(principal)) return false;
  const at = `${String((store as { readonly version?: unknown }).version)}:${(store.log as { readonly length?: number }).length ?? store.log.all().length}`;
  const bounded = seenBy(store, principal);
  const alone = seenBy(store, unbounded(principal));
  const key = JSON.stringify(principal);
  let answered = ANSWERED.get(store);
  if (!answered) ANSWERED.set(store, (answered = new Map()));
  const held = answered.get(key);
  if (held?.at === at) return held.out;
  const within = shape(bounded);
  const seat = shape(alone);
  let out = false;
  for (const [id, fields] of seat) {
    if (within.get(id) !== fields) {
      out = true;
      break;
    }
  }
  if (!out) out = alone.graph.snapshot().edges.length > bounded.graph.snapshot().edges.length;
  if (answered.size >= 64) answered.clear();
  answered.set(key, { at, out });
  return out;
}
