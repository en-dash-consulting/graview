import { fieldOf } from "../../document/field-spec.js";
import { UNIQUE_TYPES } from "../../document/schema.js";
import { derivedVia } from "../../mutations/derive-edits.js";
import type { AnyMutationDefinition } from "../../mutations/types.js";
import { OFFERED, permits, rolesOf } from "../../permissions/policy.js";
import { scopedSight, sightReaches } from "../../permissions/sight.js";
import type { Sight } from "../../permissions/types.js";
import { humanizeField, nounOf } from "../../schema/define-node.js";
import type { AnySchema } from "../../schema/schema.js";
import { relationWithin, uniqueFieldsOf } from "../../unique.js";
import type { CheckContext } from "./context.js";
import { THEMSELVES } from "./people.js";
import { makesOrRestores, writesOn } from "./widens-sight.js";

/*
 * A FIELD HELD UNIQUE (docs/larger-apps.md, D11): it names one of the
 * kind's own fields, and one that holds a single text, number or date — a
 * list, a choice of several, a yes or no, a file or a place has no one value
 * to hold alone. Records that already share a value are the stored data's
 * to say (`unique-shared`, `validateGraph`), and a migration's preview says
 * them too: the checker reads the declaration, not the records. Held
 * within a relation, it names one of the kind's own relations; "app" and
 * "sight" are read as themselves, so a relation of the kind by either name
 * is said, as the one the field can't be held within.
 */
export function checkUniqueFields<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, add } = ctx;
  for (const definition of app.schema.definitions) {
    const shape = definition.fields.shape as Record<string, unknown>;
    const declared = Object.keys((definition as { readonly unique?: Readonly<Record<string, unknown>> }).unique ?? {});
    const read = new Map(uniqueFieldsOf(definition as never).map((one) => [one.field, one]));
    const relations = Object.keys((definition as { readonly edges?: Readonly<Record<string, unknown>> }).edges ?? {});
    for (const field of declared) {
      const where = `defineNode("${definition.kind}").unique.${field}`;
      const held = read.get(field);
      if (!held) {
        add({ severity: "error", code: "unique-shape", where, message: `Says "${field}" is unique with neither true nor an object of asWritten: true and within: "app", "sight" or one of the kind's relations.`, fix: `Write { ${field}: true } to compare it as a name, { ${field}: { asWritten: true } } to compare it as written, or add within: "sight", within: "app" or within: "<relation>" to say where it is held.` });
        continue;
      }
      const relation = relationWithin(held.within);
      if (relation !== undefined && !relations.includes(relation)) {
        add({
          severity: "error",
          code: "unique-within-unknown-relation",
          where,
          message: `Holds "${field}" unique within "${relation}", which is not one of this kind's relations.`,
          fix: relations.length > 0 ? `Point within at one of: ${relations.map((one) => `"${one}"`).join(", ")}, or at "app" or "sight".` : `Declare the relation on this kind, or hold "${field}" within "app" or "sight".`,
        });
        continue;
      }
      if (relation === undefined && held.within !== undefined && relations.includes(held.within)) {
        add({
          severity: "warning",
          code: "unique-within-names-a-keyword",
          where,
          message: `Holds "${field}" unique within "${held.within}", which is read as ${held.within === "app" ? "across the app" : "within the writer's sight"}, not as this kind's relation of that name.`,
          fix: `Rename the relation to hold "${field}" unique within it, or keep within: "${held.within}" as it reads.`,
        });
      }
      if (!Object.hasOwn(shape, field) || field === "id" || field === "kind") {
        add({ severity: "error", code: "unique-unknown-field", where, message: `Holds "${field}" unique, which is not in this kind's fields.`, fix: `Point it at one of: ${Object.keys(shape).filter((name) => name !== "id" && name !== "kind").join(", ")}.` });
        continue;
      }
      const spec = fieldOf(shape[field]);
      if ("spec" in spec && (UNIQUE_TYPES as readonly string[]).includes(spec.spec.type) && !spec.spec.multiple) {
        besideANarrowSight(ctx, definition.kind, field);
        continue;
      }
      add({
        severity: "error",
        code: "unique-not-one-value",
        where,
        message: `Holds "${field}" unique, and it is ${"spec" in spec ? (spec.spec.multiple ? "a choice of several" : `a ${spec.spec.type}`) : "a field of no one text, number or date"}: only a field that holds one text, number or date can be unique.`,
        fix: `Hold another field unique, or drop "${field}" from unique.`,
      });
    }
  }
}

/*
 * A FIELD HELD UNIQUE ACROSS THE APP, WRITTEN BY A SEAT THAT SEES ONLY PART
 * OF IT. A value is held unique across every record of the kind, so a
 * refusal tells whoever wrote it that the value is taken. Where a seat
 * that sees only part of the kind, or not the field, may write it, the
 * author says where it is held:
 * `within: "sight"` holds it unique among what each writer sees,
 * `within: "app"` keeps it across the app and says so, or only seats that
 * see every record and the field may write it. A warning, naming the roles.
 * Writing it is making a record of the kind, bringing one back, setting one
 * aside or removing it (its undo brings it back), or setting the field.
 * Held within sight where every seat that writes it sees every record and
 * the field, it is held as across the app, and a note says so. Held within
 * a relation, a value is answered from every record of the scope, so a
 * writer that sees only some of the kind is warned alike; only seats that
 * see every record and the field answer it, or `within: "sight"`.
 */
/** Whether an act sets aside or removes a record of `kind`: its undo brings the record back, holding its value. */
const takesAway = (act: AnyMutationDefinition<AnySchema>, kind: string): boolean => act.derived?.kind === kind && (act.derived.act === "archive" || act.derived.act === "remove");

function besideANarrowSight<S extends AnySchema>(ctx: CheckContext<S>, kind: string, field: string): void {
  const { app, mutations, declaredMutations, add } = ctx;
  const policy = app.policy;
  const sights = policy?.sees ?? [];
  const held = uniqueFieldsOf(app.schema.tryDefinition(kind) as never).find((one) => one.field === field);
  if (!held || held.within === "app") return;
  // Held within a relation, a value is answered from every record of the scope, including ones the writer cannot see: said as across the app is.
  const relation = relationWithin(held.within);
  const noun = nounOf(app.schema.tryDefinition(kind) as never, kind);
  const where = `defineNode("${kind}").unique.${field}`;
  // Held within sight where every writer sees every record and the field: held as across the app, but records that come to share a value are never said.
  const seenWhole = () =>
    add({
      severity: "note",
      code: "unique-within-sight-seen-whole",
      where,
      message: `Holds "${field}" unique within what each writer sees, and every seat that may write it sees every ${noun} and its "${field}": it is held as within: "app" holds it, except that ${noun} records that come to share a ${humanizeField(field).toLowerCase()} are not reported.`,
      fix: `Write { ${field}: { ${held.asWritten ? "asWritten: true, " : ""}within: "app" } } to have shared values reported, or keep "sight" for a narrower seat to come.`,
    });
  if (!policy || sights.length === 0) {
    if (held.within === "sight") seenWhole();
    return;
  }
  const schema = app.schema as AnySchema;
  const shows = (sight: Sight) => (sight.fields === undefined || sight.fields.includes(field)) && !(sight.hide ?? []).includes(field);
  // Each role, and a seat that holds none (a grant to everyone reaches it).
  const roles: (string | undefined)[] = [...[...new Set([...rolesOf(policy), ...sights.flatMap((sight) => (sight.roles === "*" ? [] : sight.roles))])].sort(), undefined];
  const seatOf = (role: string | undefined) => ({ kind: "human" as const, id: "themselves", roles: role === undefined ? [] : [role] });
  const narrow = roles.filter((role) => {
    const seat = seatOf(role);
    return !sights.some((sight) => sight.kinds.includes(kind) && sightReaches(policy, sight, seat, kind) && !sight.own && !sight.via && !scopedSight(sight) && shows(sight));
  });
  if (narrow.length === 0) {
    if (held.within === "sight") seenWhole();
    return;
  }
  const writers = narrow.filter((role) => {
    const seat = seatOf(role);
    for (const mutation of mutations.values()) {
      const act = mutation as AnyMutationDefinition<AnySchema>;
      if (!makesOrRestores(act, kind) && !takesAway(act, kind) && !writesOn(schema, act, kind, new Set([field]))) continue;
      const subjectKinds = mutation.subject && mutation.subject.kinds !== "*" ? (mutation.subject.kinds as readonly string[]) : [undefined];
      const via = derivedVia(app.schema, declaredMutations, mutation);
      if (subjectKinds.some((subject) => permits(policy, seat, mutation.name, subject, via, "themselves", undefined, THEMSELVES, undefined, undefined, mutation.subject ? OFFERED : undefined).ok)) return true;
    }
    return false;
  });
  if (held.within === "sight") {
    if (writers.length === 0) seenWhole();
    return;
  }
  if (writers.length === 0) return;
  const named = writers.map((role) => (role === undefined ? "a seat with no role" : `"${role}"`)).join(", ");
  const how = held.asWritten ? "asWritten: true, " : "";
  const value = humanizeField(field).toLowerCase();
  if (relation !== undefined) {
    const scope = humanizeField(relation).toLowerCase();
    add({
      severity: "warning",
      code: "unique-beside-a-narrow-sight",
      where,
      message: `Holds "${field}" unique within each ${scope}, and ${named} may write it while seeing only some ${noun} records or not their "${field}". Whether a ${value} is taken in a ${scope} is answered from every ${noun} linked to it, including ones they cannot see.`,
      fix: `Let only roles that see every ${noun} and its "${field}" write it, or write { ${field}: { ${how}within: "sight" } } to hold it unique among the ${noun} records each writer sees.`,
    });
    return;
  }
  add({
    severity: "warning",
    code: "unique-beside-a-narrow-sight",
    where,
    message: `Holds "${field}" unique across every ${noun}, and ${named} may write it while seeing only some ${noun} records or not their "${field}". Whether a ${value} is taken is answered from every ${noun}, including ones they cannot see. Say where it must be unique.`,
    fix: `Write { ${field}: { ${how}within: "sight" } } to hold it unique among the ${noun} records each writer sees, { ${field}: { ${how}within: "app" } } to keep it unique across the app, or let only roles that see every ${noun} and its "${field}" write it.`,
  });
}
