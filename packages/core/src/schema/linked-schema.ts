import * as z from "./zod.js";
import { isAnyRecordRelation, linkedRefOf, linkedValueWords, markLinked, type LinkedRelation } from "./linked.js";

/** The schema a relation to another app is kept in, in zod/mini: `kind:id` (a record named whole, `@<address>/<kind>:<id>`, where it goes to any app), or a list of them. */
export function linkedSchema(relation: LinkedRelation): z.ZodMiniType {
  const one = z.string().check(
    z.maxLength(isAnyRecordRelation(relation) ? 600 : 300),
    z.refine((value: string) => linkedRefOf(value, relation) !== undefined, linkedValueWords(relation)),
  );
  const schema: z.ZodMiniType = relation.cardinality === "one" ? one : z.array(one).check(z.maxLength(200));
  return markLinked(relation.description ? schema.check(z.describe(relation.description)) : schema, relation);
}
