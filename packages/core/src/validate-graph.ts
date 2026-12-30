import { PERSON_SEAT } from "./graph/archived.js";
import { Graph, misfit } from "./graph/graph.js";
import { UNSET, type Primitive } from "./graph/primitives.js";
import { edgeId, type AnyGraphNode, type GraphEdge, type GraphSnapshot } from "./graph/types.js";
import { evaluate } from "./invariants/engine.js";
import type { EvaluateOptions, InvariantDefinition } from "./invariants/types.js";
import { humanizeField, labelOf, nounOf } from "./schema/define-node.js";
import { sharedValues } from "./unique.js";
import { keepsLinked, outOfStep } from "./keep-linked.js";
import type { AnySchema } from "./schema/schema.js";
import { own } from "./own.js";
import { checksMoment, momentFromBefore } from "./moment-from-before.js";

/**
 * STORED DATA, CHECKED AGAINST ITS DECLARATION (FR-21).
 *
 * A declaration changes; what was stored under the old one stays. A host
 * that holds thousands of stored apps needs to ask each one what no longer
 * fits — in codes a program can count, about ids a program can find — and
 * to fix it as an ordinary change that somebody made and somebody can take
 * back.
 *
 * THE CODES ARE A STABILITY SURFACE (docs/stability.md §4): a code never
 * changes meaning. A new one may appear.
 *
 *   node-shape       a record's fields do not fit its kind's declaration
 *   kind-unknown     a record of a kind the declaration no longer has
 *   edge-dangling    a link to or from a record that is not there
 *   edge-disallowed  a link the declaration does not allow between those kinds
 *   rule-error       a rule threw rather than judged (`could-not-judge`)
 *   rule-budget      a rule would have read more than its budget (`over-budget`)
 *   derived-out-of-step  a record that follows another (`derives`) says other than its source works out
 *   person-seat-shared  two people are bound to one account, so neither is its record (Roadmap f-invite-binds-existing-person)
 *   unique-shared    records of a kind share a value the kind holds `unique`, near duplicates included (`unique.ts`)
 *   moment-from-before  a date and time an earlier version took and this one reads as none: kept as stored, not a misfit (`moment-from-before.ts`)
 */
export type GraphFindingCode =
  | "node-shape"
  | "kind-unknown"
  | "edge-dangling"
  | "edge-disallowed"
  | "rule-error"
  | "rule-budget"
  | "derived-out-of-step"
  | "person-seat-shared"
  | "unique-shared"
  | "moment-from-before";

/** Every code, in the order findings are reported. */
export const GRAPH_FINDING_CODES: readonly GraphFindingCode[] = [
  "kind-unknown",
  "node-shape",
  "edge-dangling",
  "edge-disallowed",
  "rule-error",
  "rule-budget",
  "derived-out-of-step",
  "person-seat-shared",
  "unique-shared",
  "moment-from-before",
];

/**
 * The smallest fix for one finding. `drop` removes the record (with its
 * links first, so the undo puts them back) or the link; `clear` unsets an
 * optional field; `coerce` sets a required field to its declared default —
 * a zod `.default()`, or the kind's `defaults` (a document's).
 */
export interface FindingRepair {
  readonly action: "drop" | "clear" | "coerce";
  readonly primitives: readonly Primitive[];
}

export interface GraphFinding {
  readonly code: GraphFindingCode;
  /**
   * What it is about, by id: the record's id, a link as `kind:from->to`
   * (as `health()` names a dangling one), or a rule's subject (the rule's
   * own name for a graph-wide rule).
   */
  readonly id: string;
  /** The field (`node-shape`) or the rule (`rule-*`) concerned. A name, never a value. */
  readonly detail?: string;
  /** The finding in words, for a person. */
  readonly message: string;
  /** Absent for a rule finding: a rule that cannot judge is the declaration's to fix. Absent too for a required date and time an earlier version took (`moment-from-before`): it is kept, and a person sets it again. */
  readonly repair?: FindingRepair;
}

/** What `validateGraph` reads of an app: its schema and its rules. */
export interface ValidatedApp<S extends AnySchema = AnySchema> {
  readonly schema: S;
  readonly invariants?: readonly InvariantDefinition<S>[];
}

export interface ValidateGraphOptions<S extends AnySchema = AnySchema> {
  /** Passed to the rules, as a store passes its own (`today` pins the horizon). */
  readonly invariantOptions?: EvaluateOptions<S>;
  /**
   * A field a record may be held without (Graview HQ
   * feature:f-sights-say-a-control-plane): in a store that holds what its
   * host served one seat, a field the seat's sight kept. Not holding it is
   * no misfit; a value it does hold is judged as ever.
   */
  readonly mayLack?: (kind: string, field: string) => boolean;
}

/** A stored node's fields that do not fit: undefined when it fits, [] when the failure names no field. */
function failingFields(schema: AnySchema, node: unknown): string[] | undefined {
  const failing = misfit(schema, node);
  return failing && [...failing.fields].filter(Boolean);
}

/** The declared field schema, when the kind's fields are an object of them. */
function fieldSchema(schema: AnySchema, kind: string, field: string): { safeParse(value: unknown): { success: boolean; data?: unknown } } | undefined {
  const shape = (schema.tryDefinition(kind)?.fields as { shape?: Record<string, unknown> } | undefined)?.shape;
  return own(shape, field) as never;
}

function named(schema: AnySchema, node: AnyGraphNode): string {
  try {
    return labelOf(schema.tryDefinition(node.kind), node as never);
  } catch {
    return typeof node["label"] === "string" ? (node["label"] as string) : "A record";
  }
}

/** A link named the way `health()` names one: `kind:from->to`. */
const linkId = (edge: GraphEdge): string => `${edge.kind}:${edge.from}->${edge.to}`;

const byString = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * What in a stored graph no longer fits its declaration, each with its
 * smallest repair. Reads the snapshot as it is: nothing is parsed into it,
 * coerced or stripped. A clean graph has no findings.
 */
export function validateGraph<S extends AnySchema>(
  app: ValidatedApp<S>,
  snapshot: GraphSnapshot,
  options: ValidateGraphOptions<S> = {},
): GraphFinding[] {
  const { schema } = app;
  const findings: GraphFinding[] = [];
  const nodes = new Map<string, AnyGraphNode>();
  for (const node of snapshot.nodes) if (!nodes.has(node.id)) nodes.set(node.id, node);
  const edgesOf = (id: string): GraphEdge[] => snapshot.edges.filter((edge) => edge.from === id || edge.to === id);
  const drop = (node: AnyGraphNode): FindingRepair => ({
    action: "drop",
    primitives: [
      ...edgesOf(node.id)
        .filter((edge) => nodes.has(edge.from) && nodes.has(edge.to))
        .map((edge): Primitive => ({ op: "remove-edge", edge })),
      { op: "remove-node", node },
    ],
  });

  const unknownKind = new Set<string>();
  for (const node of [...nodes.values()].sort((a, b) => byString(a.id, b.id))) {
    if (!schema.tryDefinition(node.kind)) {
      unknownKind.add(node.id);
      findings.push({
        code: "kind-unknown",
        id: node.id,
        message: `${named(schema, node)} is a kind of record this app no longer has`,
        repair: drop(node),
      });
      continue;
    }
    /*
     * A DATE AND TIME AN EARLIER VERSION TOOK (`moment-from-before.ts`):
     * kept as stored and read as none, so it is said apart from what does
     * not fit, and the rest of its record is judged without it.
     */
    const before = (one: AnyGraphNode, field: string): boolean => Object.hasOwn(one, field) && momentFromBefore(one[field]) && checksMoment(fieldSchema(schema, one.kind, field));
    const failingOf = (one: AnyGraphNode): string[] | undefined => {
      const all = failingFields(schema, one);
      const lacking = options.mayLack;
      if (all === undefined || all.length === 0) return all;
      const rest = all.filter((field) => !before(one, field) && (!lacking || Object.hasOwn(one, field) || !lacking(one.kind, field)));
      return rest.length === 0 ? undefined : rest;
    };
    const name = named(schema, node);
    for (const field of failingFields(schema, node) ?? []) {
      if (!before(node, field)) continue;
      const declared = fieldSchema(schema, node.kind, field);
      const optional = declared?.safeParse(undefined).success === true;
      findings.push({
        code: "moment-from-before",
        id: node.id,
        detail: field,
        message: `${name}: ${humanizeField(field)} holds a date and time as an earlier version took it, which this one does not take: set it again as a date and time`,
        ...(optional ? { repair: { action: "clear" as const, primitives: [{ op: "patch-node" as const, id: node.id, before: { [field]: node[field] }, after: { [field]: UNSET } }] } } : {}),
      });
    }
    const failing = failingOf(node);
    if (failing === undefined) continue;
    /*
     * THE SMALLEST FIX, PER FIELD: an optional field is cleared, a required
     * one with a default takes it, and otherwise the record cannot be made to
     * fit and goes. The fix must itself fit, or the record goes.
     */
    const fixes = new Map<string, { action: "clear" | "coerce"; value: unknown }>();
    let fixable = failing.length > 0;
    for (const field of failing) {
      if (field === "id" || field === "kind") {
        fixable = false;
        continue;
      }
      const declared = fieldSchema(schema, node.kind, field);
      let empty = declared ? declared.safeParse(undefined) : { success: true, data: undefined };
      /*
       * A default declared beside the schema (a document's, FR-50): the zod
       * field cannot invent it, so a required field reads it here.
       */
      const beside = schema.tryDefinition(node.kind)?.defaults;
      if (!empty.success && declared && beside && Object.hasOwn(beside, field)) empty = declared.safeParse(beside[field]);
      if (!empty.success) fixable = false;
      else if (empty.data === undefined) fixes.set(field, { action: "clear", value: UNSET });
      else fixes.set(field, { action: "coerce", value: empty.data });
    }
    if (fixable) {
      const patched: Record<string, unknown> = { ...node };
      for (const [field, fix] of fixes) {
        if (fix.value === UNSET) delete patched[field];
        else patched[field] = fix.value;
      }
      if (failingOf(patched as AnyGraphNode) !== undefined) fixable = false;
    }
    if (failing.length === 0) {
      findings.push({ code: "node-shape", id: node.id, message: `${name} does not fit what ${node.kind} declares`, repair: drop(node) });
      continue;
    }
    for (const field of failing) {
      const fix = fixes.get(field);
      const repair: FindingRepair =
        fixable && fix
          ? {
              action: fix.action,
              primitives: [
                {
                  op: "patch-node",
                  id: node.id,
                  before: { [field]: node[field] === undefined ? UNSET : node[field] },
                  after: { [field]: fix.value },
                },
              ],
            }
          : drop(node);
      findings.push({
        code: "node-shape",
        id: node.id,
        detail: field,
        message: `${name}: ${humanizeField(field)} does not fit what ${node.kind} declares`,
        repair,
      });
    }
  }

  const seenEdges = new Set<string>();
  const held: GraphEdge[] = [];
  for (const edge of [...snapshot.edges].sort((a, b) => byString(edgeId(a), edgeId(b)))) {
    if (seenEdges.has(edgeId(edge))) continue;
    seenEdges.add(edgeId(edge));
    const id = linkId(edge);
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    if (!from || !to) {
      findings.push({
        code: "edge-dangling",
        id,
        message: "A link points at a record that is not there",
        repair: { action: "drop", primitives: [{ op: "remove-edge", edge }] },
      });
      continue;
    }
    held.push(edge);
    // A link from or to a record of an unknown kind goes with its record.
    if (unknownKind.has(from.id) || unknownKind.has(to.id)) continue;
    if (!schema.edgeAllowed(edge.kind, from.kind, to.kind)) {
      findings.push({
        code: "edge-disallowed",
        id,
        message: `${named(schema, from)} → ${named(schema, to)}: this app does not allow that link between them`,
        repair: { action: "drop", primitives: [{ op: "remove-edge", edge }] },
      });
    }
  }

  /*
   * THE RULES, JUDGED OVER THE GRAPH AS STORED. Held without validation —
   * a record that does not fit is exactly what a rule may fail to judge —
   * and without the dangling links, which a graph cannot hold.
   */
  const invariants = app.invariants ?? [];
  if (invariants.length > 0) {
    const graph = Graph.from(schema, { nodes: [...nodes.values()] as never, edges: held }, { validate: false });
    const seen = new Set<string>();
    let violations;
    try {
      violations = evaluate(graph, invariants, options.invariantOptions ?? {});
    } catch {
      violations = [{ invariant: "rules", status: "could-not-judge" as const, label: "The rules", message: "The rules could not be judged", nodeIds: [], repairs: [] }];
    }
    for (const violation of violations) {
      const code = violation.status === "could-not-judge" ? "rule-error" : violation.status === "over-budget" ? "rule-budget" : undefined;
      if (!code) continue;
      const id = violation.subjectId ?? violation.invariant;
      const key = `${code}|${id}|${violation.invariant}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({ code, id, detail: violation.invariant, message: violation.message });
    }
  }

  /*
   * A RECORD THAT FOLLOWS ANOTHER (Roadmap f-keep-linked) and says other
   * than its source works out: a field worked out from the source changed
   * on its own side, which cannot go back, or a record made before the
   * kind said what it follows. Its repair sets the field again.
   */
  if (keepsLinked(schema)) {
    const graph = Graph.from(schema, { nodes: [...nodes.values()].filter((node) => !unknownKind.has(node.id)) as never, edges: held }, { validate: false });
    for (const step of outOfStep(schema, graph, nodes.values())) {
      const node = nodes.get(step.id)!;
      const source = nodes.get(step.source)!;
      findings.push({
        code: "derived-out-of-step",
        id: step.id,
        detail: step.field,
        message: `${named(schema, node)}: ${humanizeField(step.field)} says ${JSON.stringify(step.holds ?? null)}, and it follows ${named(schema, source)}, which works it out as ${JSON.stringify(step.follows ?? null)}`,
        repair: { action: "coerce", primitives: [{ op: "patch-node", id: step.id, before: { [step.field]: step.holds === undefined ? UNSET : step.holds }, after: { [step.field]: step.follows === undefined ? UNSET : step.follows } }] },
      });
    }
  }

  /*
   * TWO PEOPLE BOUND TO ONE ACCOUNT (Roadmap f-invite-binds-existing-person):
   * a restore or a host's own change put back a record bound to a seat
   * another already is. Neither is that account's record then
   * (`Graph.personBoundTo`); the fix unbinds them all, and a host binds
   * the right one again. The seat itself is never said.
   */
  const bound = new Map<string, AnyGraphNode[]>();
  for (const node of nodes.values()) {
    const seat = (node as Record<string, unknown>)[PERSON_SEAT];
    if (typeof seat !== "string" || !(schema.tryDefinition(node.kind) as { readonly people?: boolean } | undefined)?.people) continue;
    bound.set(seat, [...(bound.get(seat) ?? []), node]);
  }
  for (const shared of bound.values()) {
    if (shared.length < 2) continue;
    const others = shared.length - 1;
    for (const node of shared) {
      findings.push({
        code: "person-seat-shared",
        id: node.id,
        message: `${named(schema, node)} and ${others} other${others > 1 ? "s" : ""} are bound to one account, so none of them is that account's record until it is bound again`,
        repair: { action: "clear", primitives: shared.map((one): Primitive => ({ op: "patch-node", id: one.id, before: { [PERSON_SEAT]: (one as Record<string, unknown>)[PERSON_SEAT] }, after: { [PERSON_SEAT]: UNSET } })) },
      });
    }
  }

  /*
   * RECORDS THAT SHARE A VALUE THEIR KIND HOLDS UNIQUE (docs/larger-apps.md,
   * D10 and D11): a kind that declared `unique` over records stored before,
   * near duplicates included ("Acme" and "acme"). No act made them, and
   * none is refused for them until it gives one of them a value; which to
   * rename, merge or keep is a person's to say, so there is no repair. A
   * field held within a relation is said per scope: records linked to one
   * record through it, or to none, and each record once.
   */
  const saidShared = new Set<string>();
  for (const shared of sharedValues((kind) => schema.tryDefinition(kind) as never, schema.kinds as readonly string[], [...nodes.values()].filter((node) => !unknownKind.has(node.id)), snapshot.edges)) {
    const others = shared.ids.length - 1;
    const noun = nounOf(schema.tryDefinition(shared.kind) as never, shared.kind);
    const field = humanizeField(shared.field).toLowerCase();
    const relation = shared.within ? humanizeField(shared.within.relation).toLowerCase() : undefined;
    const scope = relation === undefined ? "" : shared.within!.scope === null ? ` in no ${relation}` : ` in the same ${relation}`;
    for (const id of shared.ids) {
      if (saidShared.has(`${id}\u0000${shared.field}`)) continue;
      saidShared.add(`${id}\u0000${shared.field}`);
      findings.push({
        code: "unique-shared",
        id,
        detail: shared.field,
        message: `${named(schema, nodes.get(id)!)} has the same ${field} as ${others} other ${noun}${others > 1 ? "s" : ""}${scope}${shared.asWritten ? "" : ", case, accents and spacing aside"}, and the ${field} is unique${relation === undefined ? "" : ` within each ${relation}`}: tell them apart, or merge them`,
      });
    }
  }

  return findings.sort(
    (a, b) =>
      GRAPH_FINDING_CODES.indexOf(a.code) - GRAPH_FINDING_CODES.indexOf(b.code) ||
      byString(a.id, b.id) ||
      byString(a.detail ?? "", b.detail ?? ""),
  );
}

export interface RepairPlan {
  /**
   * One batch: links removed first, then fields cleared or coerced, then
   * records removed — so its inverse puts the records back before their
   * links. Apply it with `store.applyPrimitives`.
   */
  readonly primitives: readonly Primitive[];
  /** The plan in words, counted ("2 fields that no longer fit would be cleared"). */
  readonly said: readonly string[];
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/**
 * The repairs of a set of findings, as one batch of primitives. A record
 * that goes takes its field fixes with it; a link two findings both remove
 * is removed once. Rule findings are left alone: they are the declaration's
 * to fix.
 */
export function repairPlan(findings: readonly GraphFinding[]): RepairPlan {
  const removedNodes = new Map<string, Primitive>();
  const removedEdges = new Map<string, Primitive>();
  const patches = new Map<string, { before: Record<string, unknown>; after: Record<string, unknown> }>();
  let unknown = 0;
  let unfit = 0;
  let cleared = 0;
  let coerced = 0;
  const dangling = new Set<string>();
  const disallowed = new Set<string>();
  let unjudged = 0;
  const derivedFields = new Set<string>();

  for (const finding of findings) {
    if (finding.code === "rule-error" || finding.code === "rule-budget") unjudged++;
    const repair = finding.repair;
    if (!repair) continue;
    for (const primitive of repair.primitives) {
      if (primitive.op === "remove-node") {
        if (!removedNodes.has(primitive.node.id)) {
          if (finding.code === "kind-unknown") unknown++;
          else unfit++;
        }
        removedNodes.set(primitive.node.id, primitive);
      } else if (primitive.op === "remove-edge") {
        const id = edgeId(primitive.edge);
        if (finding.code === "edge-dangling") dangling.add(id);
        if (finding.code === "edge-disallowed") disallowed.add(id);
        removedEdges.set(id, primitive);
      } else if (primitive.op === "patch-node") {
        if (finding.code === "derived-out-of-step") for (const field of Object.keys(primitive.after)) derivedFields.add(`${primitive.id}|${field}`);
        const patch = patches.get(primitive.id) ?? { before: {}, after: {} };
        Object.assign(patch.before, primitive.before);
        Object.assign(patch.after, primitive.after);
        patches.set(primitive.id, patch);
      }
    }
  }

  const patchPrimitives: Primitive[] = [];
  for (const [id, patch] of [...patches].sort(([a], [b]) => byString(a, b))) {
    if (removedNodes.has(id)) continue;
    for (const [field, value] of Object.entries(patch.after)) {
      // A derived field set again is said as itself, not as a default.
      if (derivedFields.has(`${id}|${field}`)) continue;
      if (value === UNSET) cleared++;
      else coerced++;
    }
    patchPrimitives.push({ op: "patch-node", id, before: patch.before, after: patch.after });
  }

  const said: string[] = [];
  if (unknown > 0) said.push(`${count(unknown, "record of a kind this app no longer has", "records of kinds this app no longer has")} would be removed, with their links`);
  if (cleared > 0) said.push(count(cleared, "field that no longer fits would be cleared", "fields that no longer fit would be cleared"));
  if (coerced > 0) said.push(count(coerced, "required field would be set to its default", "required fields would be set to their defaults"));
  if (derivedFields.size > 0) said.push(count(derivedFields.size, "field of a record that follows another would be set again from its source", "fields of records that follow another would be set again from their sources"));
  if (unfit > 0) said.push(`${count(unfit, "record that cannot be made to fit would be removed", "records that cannot be made to fit would be removed")}, with their links`);
  if (dangling.size > 0) said.push(count(dangling.size, "link to a record that is not there would be removed", "links to records that are not there would be removed"));
  if (disallowed.size > 0) said.push(count(disallowed.size, "link this app no longer allows would be removed", "links this app no longer allows would be removed"));
  if (unjudged > 0) said.push(`${count(unjudged, "rule could not be judged", "rules could not be judged")}; that is the declaration's to fix, and a repair leaves it alone`);
  if (said.length === 0) said.push("Everything fits its declaration; there is nothing to repair.");

  return {
    primitives: [...removedEdges.values(), ...patchPrimitives, ...[...removedNodes.values()]],
    said,
  };
}
