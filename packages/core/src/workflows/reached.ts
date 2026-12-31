import { isUnset, type Primitive } from "../graph/primitives.js";
import { isHostRelation, linkedRelations, linkedRefsOf, type LinkedRecordRef } from "../schema/linked.js";
import type { AnySchema } from "../schema/schema.js";

/*
 * WHAT A STEP'S CHANGE REACHES IN ANOTHER APP, read off the writes it would
 * make: every record of another app a relation's value would newly link,
 * named by the address the value holds as the step worked it out — a
 * literal, a field, a computed value, another record's. A run judges each
 * against who set the workflow as the step runs (`workflowSetterRefusal`'s
 * `reached`).
 */

/** The records of other apps a change's writes newly link, and whether a value it writes into such a relation names nothing that can be judged. */
export interface ReachedByWrites {
  readonly records: readonly LinkedRecordRef[];
  /** A value written into a relation to another app that names no record: what cannot be judged is not let through. */
  readonly unjudged: boolean;
}

/** Whether any kind of a schema keeps a relation to another app (the host's records aside): one with none reaches no other app by what it writes. */
export const linksAnotherApp = (schema: AnySchema): boolean =>
  (schema.kinds as readonly string[]).some((kind) => [...linkedRelations(schema.tryDefinition(kind) as never).values()].some((relation) => !isHostRelation(relation)));

/** The values a relation holds: none where it is cleared. */
const elementsOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : value === null || isUnset(value) ? [] : [value]);

/**
 * THE RECORDS OF OTHER APPS THESE WRITES LINK THAT THEIR RECORD DID NOT
 * ALREADY: a record's relation to another app (`schema/linked.ts`), on a
 * record made or changed, each value it holds after and did not before.
 * `kindOf` says the kind of a record a change patches.
 */
export function reachedByWrites(schema: AnySchema, primitives: readonly Primitive[], kindOf: (id: string) => string | undefined): ReachedByWrites {
  const records: LinkedRecordRef[] = [];
  let unjudged = false;
  // A record the same change makes and then changes is of the kind it was made as.
  const made = new Map<string, string>();
  for (const one of primitives) if (one.op === "add-node") made.set(one.node.id, one.node.kind as string);
  for (const one of primitives) {
    const written = one.op === "add-node" ? one.node : one.op === "patch-node" ? one.after : undefined;
    const kind = one.op === "add-node" ? (one.node.kind as string) : one.op === "patch-node" ? (made.get(one.id) ?? kindOf(one.id)) : undefined;
    if (!written || kind === undefined) continue;
    for (const [field, relation] of linkedRelations(schema.tryDefinition(kind) as never)) {
      if (isHostRelation(relation) || !Object.hasOwn(written, field)) continue;
      const before = one.op === "patch-node" ? new Set(elementsOf(one.before[field]).map((value) => JSON.stringify(value))) : new Set<string>();
      for (const value of elementsOf((written as Record<string, unknown>)[field])) {
        if (before.has(JSON.stringify(value))) continue;
        const [ref] = linkedRefsOf(value, relation);
        if (ref) records.push(ref);
        else unjudged = true;
      }
    }
  }
  return { records, unjudged };
}
