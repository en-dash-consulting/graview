import type { AnySchema, GraviewApp, MigrationDeclaration } from "@graview/core";
import { stepsMigration, type MigrationStep } from "@graview/ship/browser";
import { declarationToGraph } from "./from-declaration.js";
import type { FieldType } from "./meta.js";
import { defaultFor, type Reading } from "./to-declaration.js";

/*
 * WHAT A STORED GRAPH NEEDS when the declaration moves. Compared as two
 * readings of the studio's own graph, so the difference is the same graph
 * difference the studio shows: a kind gone, a field gone, an edge gone or
 * moved, a required field arrived. The steps are data — `@graview/ship`
 * turns them into primitives against the stored graph when it runs — so
 * the studio can say them before Apply and write them into the app after.
 */

export type { MigrationStep } from "@graview/ship/browser";

type Node = { readonly id: string; readonly kind: string } & Record<string, unknown>;
const ofKind = (reading: Reading, kind: string) => reading.nodes.filter((node) => node.kind === kind) as Node[];
const label = (node: Node) => String(node["label"] ?? node.id);
const targetsOf = (reading: Reading, from: string, kind: string) =>
  reading.edges.filter((edge) => edge.from === from && edge.kind === kind).map((edge) => edge.to);

/**
 * The steps between two declarations' graphs; empty when the stored graph
 * needs nothing. `timeZone` is the app's (`brand.timeZone`): a field retyped
 * into a date or a date and time carries it, so a value written with no
 * zone reads the same instant wherever the step runs, as `planMigration`
 * reads it.
 */
export function migrationSteps(before: Reading, after: Reading, options: { readonly timeZone?: string | undefined } = {}): MigrationStep[] {
  const steps: MigrationStep[] = [];
  const zone = options.timeZone;
  const beforeKinds = new Map(ofKind(before, "kind").map((node) => [node.id, node]));
  const afterKinds = new Map(ofKind(after, "kind").map((node) => [node.id, node]));
  for (const [id, node] of beforeKinds) {
    const after = afterKinds.get(id);
    if (!after) steps.push({ what: "remove-kind", kind: label(node) });
    // The same declaration, called something else: its records carry the new name.
    else if (label(after) !== label(node)) steps.push({ what: "rename-kind", kind: label(node), to: label(after) });
  }

  const fieldKey = (reading: Reading, field: Node) => {
    const kindId = targetsOf(reading, field.id, "of")[0];
    return kindId ? `${kindId}::${label(field)}` : null;
  };
  /*
   * THE SAME FIELD, BY ITS NODE (FR-22). A field the studio renamed or
   * retyped kept its node's id, so it is the same field: its values move to
   * the new name, and a new type keeps what converts. Matched by name alone,
   * a rename read as one field dropped and another arrived — every value lost.
   */
  const afterById = new Map(ofKind(after, "field").map((node) => [node.id, node]));
  const continued = new Set<string>();
  for (const node of ofKind(before, "field")) {
    const later = afterById.get(node.id);
    const kindId = targetsOf(before, node.id, "of")[0];
    const kindNode = kindId ? afterKinds.get(kindId) : undefined;
    if (!later || !kindNode || targetsOf(after, later.id, "of")[0] !== kindId) continue;
    continued.add(node.id);
    if (label(later) !== label(node)) steps.push({ what: "rename-field", kind: label(kindNode), field: label(node), to: label(later) });
    const was = (node["type"] as FieldType) ?? "string";
    const now = (later["type"] as FieldType) ?? "string";
    const options = Array.isArray(later["options"]) ? (later["options"] as unknown[]).map(String) : undefined;
    const optionsChanged = JSON.stringify(node["options"] ?? null) !== JSON.stringify(later["options"] ?? null);
    // A choice that comes to take several of its options, or one again (FR-233), is coerced like a retype: a value becomes a list of one, a list its first.
    const several = later["multiple"] === true;
    const multipleChanged = several !== (node["multiple"] === true);
    if (was !== now || (now === "enum" && (optionsChanged || multipleChanged))) {
      const dated = now === "date" || now === "datetime";
      steps.push({
        what: "coerce-field",
        kind: label(kindNode),
        field: label(later),
        from: was,
        to: { type: now, ...(options ? { options } : {}), ...(several ? { multiple: true } : {}) },
        ...(dated && zone !== undefined ? { timeZone: zone } : {}),
      });
    }
  }
  const beforeFields = new Map(ofKind(before, "field").filter((node) => !continued.has(node.id)).map((node) => [fieldKey(before, node), node]));
  const afterFields = new Map(ofKind(after, "field").filter((node) => !continued.has(node.id)).map((node) => [fieldKey(after, node), node]));
  for (const [key, node] of beforeFields) {
    if (!key || afterFields.has(key)) continue;
    const kindId = key.split("::")[0]!;
    const kindNode = afterKinds.get(kindId);
    if (!kindNode) continue; // the whole kind goes; its fields go with it
    steps.push({ what: "remove-field", kind: label(kindNode), field: label(node) });
  }
  for (const [key, node] of afterFields) {
    if (!key || beforeFields.has(key) || node["required"] !== true) continue;
    const kindId = key.split("::")[0]!;
    if (!beforeKinds.has(kindId)) continue; // a new kind has no stored records
    const kindNode = afterKinds.get(kindId)!;
    const options = Array.isArray(node["options"]) ? (node["options"] as unknown[]).map(String) : undefined;
    steps.push({ what: "start-field", kind: label(kindNode), field: label(node), value: defaultFor((node["type"] as FieldType) ?? "string", options) });
  }

  const edgeKey = (reading: Reading, edge: Node) => {
    const kindId = targetsOf(reading, edge.id, "from-kind")[0];
    return kindId ? `${kindId}::${label(edge)}` : null;
  };
  // The same relation by its node, called something else: its links move, on every kind (a relation's name is app-wide).
  const afterEdgesById = new Map(ofKind(after, "edge").map((node) => [node.id, node]));
  const renamedEdges = new Set<string>();
  for (const node of ofKind(before, "edge")) {
    const later = afterEdgesById.get(node.id);
    if (!later || label(later) === label(node)) continue;
    renamedEdges.add(node.id);
    if (!steps.some((step) => step.what === "rename-edge" && step.edge === label(node))) steps.push({ what: "rename-edge", edge: label(node), to: label(later) });
  }
  const beforeEdges = new Map(ofKind(before, "edge").filter((node) => !renamedEdges.has(node.id)).map((node) => [edgeKey(before, node), node]));
  const afterEdges = new Map(ofKind(after, "edge").filter((node) => !renamedEdges.has(node.id)).map((node) => [edgeKey(after, node), node]));
  // By name as well, so the same relation declared on another kind is seen as MOVED.
  const afterByName = new Map([...afterEdges].flatMap(([key, node]) => (key ? [[label(node), key.split("::")[0]!]] : [])));
  for (const [key, node] of beforeEdges) {
    if (!key || afterEdges.has(key)) continue;
    const kindId = key.split("::")[0]!;
    const kindNode = afterKinds.get(kindId);
    if (!kindNode) continue;
    const movedTo = afterByName.get(label(node));
    const heir = movedTo ? afterKinds.get(movedTo) : undefined;
    steps.push(
      heir
        ? { what: "move-edge", kind: label(kindNode), edge: label(node), to: label(heir) }
        : { what: "remove-edge", kind: label(kindNode), edge: label(node) },
    );
  }
  return steps;
}

/**
 * The migration from one declaration to the next, or null when a stored
 * graph shaped like the old one is already a graph shaped like the new.
 * Given the studio's own graph as `after`, a renamed kind is seen as a
 * rename — its node kept its id — where two declarations read separately
 * would show one kind gone and another arrived.
 */
export function migrationBetween<S extends AnySchema>(before: GraviewApp<S>, after: GraviewApp<AnySchema> | Reading): MigrationDeclaration | null {
  // The zone the declaration after the change says, as `planMigration` reads it; the studio's own graph cannot change the brand's, so it keeps the one before.
  const timeZone = "nodes" in after ? before.brand?.timeZone : after.brand?.timeZone;
  const steps = migrationSteps(declarationToGraph(before), "nodes" in after ? after : declarationToGraph(after), { timeZone });
  if (steps.length === 0) return null;
  const from = before.version ?? 1;
  return stepsMigration({ from, to: from + 1, steps });
}
