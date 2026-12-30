import type { AnySchema } from "@graview/core";
import { computedNames, computedReach, computedSays, computedValues } from "@graview/core/blocks";
import type { ComputedOn } from "./manifest.js";

/**
 * A RECORD'S COMPUTED VALUES, AS A WORKER VIEW IS HANDED THEM (Roadmap
 * f-computed-in-views): each computed field of the record worked out over
 * the graph handed in — the viewer's, `store.seenBy(principal).graph`, never
 * the store's — beside its stored fields. A value that names a record is
 * `{ id, kind, label }`, a set a list of them; one that cannot be worked out
 * is left off, as a field with no value is; a link to another app is
 * walked through the viewer's reader. Its own module, fetched before a
 * view whose kinds have computed values starts, so registering a view
 * carries no evaluator.
 */
export function computedOn(schema: AnySchema, clock: { readonly timeZone?: string | undefined; readonly today?: () => string | undefined } = {}): ComputedOn {
  const names = new Map<string, number>();
  const on = (graph: unknown, node: unknown, linked?: Parameters<ComputedOn>[2]) => {
    const kind = (node as { readonly kind: string }).kind;
    let count = names.get(kind);
    if (count === undefined) names.set(kind, (count = computedNames(schema, kind).length));
    if (count === 0) return {};
    // The app's day and clock, as the store judges on them: a view drawn headless in Node reads what a page does.
    const today = clock.today?.();
    // A link to another app is walked through the viewer's reader, handed with the push; never one registered for another seat's graph.
    return computedValues(schema, graph as never, node as never, { timeZone: clock.timeZone, ...(today ? { today } : {}), ...(linked ? { linked } : {}) }).values;
  };
  // What they can read, so a host pushes a view again only for a change that reaches it (HQ feature:f-hq-feels-laggy).
  // What each is worked out from, so a view that lists a kind's fields is handed a value only with them (`computedRead`).
  return Object.assign(on, { reach: (kinds: Iterable<string>) => computedReach(schema, kinds), says: (kind: string, name: string) => computedSays(schema, kind, name) });
}
