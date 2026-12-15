import * as z from "zod";
import { ANY_RECORD_TARGET, anyRecordRelation, isAnyRecordRelation, linkedRefOf, linkedValueWords, markLinked, parseLinkedTarget, type LinkedRelation } from "./linked.js";

/*
 * A DECLARATION'S RELATION TO ANOTHER APP'S KIND (FR-171), in the classic
 * zod a product writes its kinds in. A relation to another app is kept on
 * the record that links, so in TypeScript it is a field:
 *
 *   fields: z.object({
 *     name: z.string(),
 *     forHouse: linkedRecordField("@nick/house/house").optional(),
 *   })
 *
 * A document says the same as a relation, `"forHouse": { "to":
 * ["@nick/house/house"], "cardinality": "one" }`. Its value is `house:<id>`
 * (or a list of them, `{ cardinality: "many" }`); the host's
 * `linkedRecords` says what that record is, as the viewer.
 *
 * `linkedRecordField("@*")` goes to ANY record in any app (Graview HQ
 * feature:f-any-record-reference): its value names the record whole,
 * `@nick/house/house:h1` — the app's address, the kind and the id.
 */
export function linkedRecordField(target: string | readonly string[], options: { readonly cardinality?: "one" | "many"; readonly description?: string } = {}): z.ZodString | z.ZodArray<z.ZodString> {
  const targets = [target].flat();
  if (targets.includes(ANY_RECORD_TARGET)) {
    if (targets.length > 1) throw new Error(`linkedRecordField(${JSON.stringify(target)}): "@*" goes to any record in any app, so it stands alone`);
    return linkedZod(anyRecordRelation({ cardinality: options.cardinality ?? "one", ...(options.description ? { description: options.description } : {}) }));
  }
  const parsed = targets.map((one) => parseLinkedTarget(one));
  if (parsed.length === 0 || parsed.some((one) => !one)) throw new Error(`linkedRecordField(${JSON.stringify(target)}): a target is "@", the app's address, "/" and the kind, like "@nick/house/house"`);
  const address = parsed[0]!.address;
  if (parsed.some((one) => one!.address !== address)) throw new Error(`linkedRecordField(${JSON.stringify(target)}): a relation reaches one app`);
  return linkedZod({ address, kinds: [...new Set(parsed.map((one) => one!.kind))], cardinality: options.cardinality ?? "one", ...(options.description ? { description: options.description } : {}) });
}

function linkedZod(relation: LinkedRelation): z.ZodString | z.ZodArray<z.ZodString> {
  const one = z
    .string()
    .max(isAnyRecordRelation(relation) ? 600 : 300)
    .refine((value) => linkedRefOf(value, relation) !== undefined, linkedValueWords(relation));
  const schema = relation.cardinality === "one" ? one : z.array(one).max(200);
  return markLinked(relation.description ? schema.describe(relation.description) : schema, relation);
}
