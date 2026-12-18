import { fieldsWrittenBy } from "../../mutations/derive-edits.js";
import type { AnyMutationDefinition } from "../../mutations/types.js";
import { followsOf } from "../../permissions/conditions/follows.js";
import { testsOf } from "../../permissions/conditions/types.js";
import type { Sight } from "../../permissions/types.js";
import type { AnySchema } from "../../schema/schema.js";

/*
 * WHAT AN ACT CAN DO TO A RECORD ANOTHER SIGHT READS (Graview HQ
 * feature:f-sight-sharp-edges-after-0-3-4). A sight that shows a record
 * while another record reaches it, or while a membership names the seat,
 * is widened by whoever may write that other record: make one, bring one
 * back, link it, or change what its own sight reads. The checker's warnings
 * name exactly those acts, read from what each declares, and never one
 * that only shares a relation's name with another kind.
 */

type Act = AnyMutationDefinition<AnySchema>;

const edgesOf = (schema: AnySchema, kind: string): Readonly<Record<string, unknown>> => ((schema.tryDefinition(kind) as { edges?: Record<string, unknown> } | undefined)?.edges ?? {});

/** The kinds an act's subject may be, or undefined where it takes any or none. */
const subjectsOf = (act: Act): readonly string[] | undefined => (act.subject && act.subject.kinds !== "*" ? (act.subject.kinds as readonly string[]) : undefined);

/**
 * WHETHER AN ACT CAN LINK A RECORD OF `kind` BY ITS RELATION `relation`: a
 * derived link of that kind's relation, or a declared act that says it
 * connects a relation of that name — unless its subject is a kind of its
 * own that declares a relation of that name, which is the one it links.
 * An act on any kind, or on none, may link it.
 */
export function linksOn(schema: AnySchema, act: Act, kind: string, relation: string): boolean {
  if (!Object.hasOwn(edgesOf(schema, kind), relation)) return false;
  if (act.derived !== undefined) return act.derived.act === "connect" && act.derived.kind === kind && act.derived.relation === relation;
  if (!(act.connects ?? []).includes(relation)) return false;
  const subjects = subjectsOf(act);
  if (subjects === undefined || subjects.includes(kind)) return true;
  return !subjects.every((subject) => Object.hasOwn(edgesOf(schema, subject), relation));
}

/** Whether an act writes any of these fields of a record of `kind`: on its subject, or on another record it sets (`writesOther`). */
export function writesOn(schema: AnySchema, act: Act, kind: string, fields: ReadonlySet<string>): boolean {
  if (fields.size === 0) return false;
  if ((act.writesOther?.[kind] ?? []).some((field) => fields.has(field))) return true;
  const subjects = subjectsOf(act);
  if (subjects !== undefined && !subjects.includes(kind)) return false;
  const definition = schema.tryDefinition(kind);
  return definition !== undefined && fieldsWrittenBy(act as never, definition as never).some((field) => fields.has(field));
}

/** Whether an act makes a record of `kind`, brings one back, or folds one into another (which hands it the other's links). */
export function makesOrRestores(act: Act, kind: string): boolean {
  if (((act.creates ?? []) as readonly string[]).includes(kind)) return true;
  return act.derived?.kind === kind && (act.derived.act === "unarchive" || act.derived.act === "merge");
}

/** What a record's own sights read of it: the fields their tests and what they name read, and the relations they read. */
export function readBy(sights: readonly Sight[], schema: AnySchema, kind: string): { readonly fields: ReadonlySet<string>; readonly relations: ReadonlySet<string> } {
  const fields = new Set<string>();
  const relations = new Set<string>();
  const edges = edgesOf(schema, kind);
  // A name a sight reads is a relation where the kind declares one, else a field.
  const name = (said: unknown) => {
    if (typeof said !== "string" || said === "") return;
    if (Object.hasOwn(edges, said)) relations.add(said);
    else fields.add(said);
  };
  for (const sight of sights) {
    for (const test of [...testsOf(sight.where), ...testsOf(sight.unless)]) if (typeof test?.field === "string") fields.add(test.field);
    name(followsOf(sight)?.relation);
    name(sight.mine);
    if (typeof sight.via === "string") relations.add(sight.via);
    if (typeof sight.heldIn?.through === "string") relations.add(sight.heldIn.through);
  }
  return { fields, relations };
}

