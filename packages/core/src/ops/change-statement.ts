import { listed } from "../capital.js";
import { CREATED_AT, CREATED_BY, UPDATED_AT, UPDATED_BY } from "../graph/touched.js";
import { valueSaid } from "../mutations/derive-edits.js";
import { changeWords } from "./change-words.js";
import { isPlaceless } from "../rooms/kind.js";
import { fieldInPassing, humanizeField, labelOf, nounOf } from "../schema/define-node.js";
import type { AnySchema } from "../schema/schema.js";
import type { AnyNodeDefinition, EdgeDeclaration } from "../schema/types.js";
import type { Store } from "../store.js";

/*
 * A CHANGE SAID AS WHAT HAPPENED, NOT AS WHAT TO DO (Graview HQ
 * feature:f-change-toast-view-and-undo). After an act the notice read
 * `Take back “Set the person of Ron's adjustable seat to Ron”` — the act's
 * own sentence, an order, inside another order — and a person read it as
 * the way to the record that changed. Here the change is said as a
 * statement about the record it was to: its name, then what is so now,
 * "Ron's adjustable seat: person is now Ron". Fields by their labels and
 * values as the record page says them; a link by the far record's name.
 * Where the change was to no one record, or did nothing that can be said
 * that way, it is said in the act's own words.
 */

/** A change said as a statement, and the record it was to when this reader can go to it. */
export interface ChangeStatement {
  /** The whole statement: "Ron's adjustable seat: person is now Ron", "Added “Call the plumber”". */
  readonly sentence: string;
  /**
   * The record the change was to, when it is there now for whoever reads
   * the store (a seat's view of it sees only what it may) and is one of the
   * app's own kinds: what a notice's View goes to. Absent for a record the
   * change removed, one this reader cannot see, or a change to no one record.
   */
  readonly record?: { readonly id: string; readonly kind: string; readonly name: string };
}

/** Keys every record keeps that are no change a person made. */
const QUIET = new Set(["id", "kind", CREATED_AT, CREATED_BY, UPDATED_AT, UPDATED_BY]);

type Node = { readonly id: string; readonly kind: string } & Record<string, unknown>;

/** A gesture's change, said as a statement about the record it was to (`ChangeStatement`). */
export function changeStatement<S extends AnySchema>(store: Store<S>, batch: string): ChangeStatement {
  const found = store.batches().find((one) => one.id === batch);
  const intent = found?.intent ?? "";
  if (!found) return { sentence: intent };
  const ops = found.ops;
  const primitives = ops.flatMap((op) => op.primitives);
  const definition = (kind: string) => store.schema.tryDefinition(kind) as AnyNodeDefinition | undefined;
  // The record as the change held it, else as the graph holds it now.
  const held = new Map<string, Node>();
  for (const one of primitives) if (one.op === "add-node" || one.op === "remove-node") held.set(one.node.id, one.node as Node);
  const nodeOf = (id: string): Node | undefined => (store.graph.getNode(id) as Node | undefined) ?? held.get(id);
  const nameOf = (id: string): string => {
    const node = nodeOf(id);
    if (!node) return "a record";
    try {
      return labelOf(definition(node.kind) as never, node as never);
    } catch {
      return "a record";
    }
  };

  /* The record it was to: the act's own subject, else the first record it added, changed or linked from. */
  const subjects = new Set<string>();
  for (const op of ops) {
    const act = op.mutation ? store.declaredAct(op.mutation.name) : undefined;
    const arg = act?.subject?.arg;
    const id = arg ? (op.mutation?.args as Record<string, unknown> | undefined)?.[arg] : undefined;
    if (typeof id === "string" && nodeOf(id)) subjects.add(id);
  }
  // One act on several records ("Mark it done" on three tasks) was to no one record: said by what it did, counted in the app's words.
  if (subjects.size > 1) return { sentence: changeWords(primitives, { schema: store.schema as never, node: (id) => nodeOf(id) }).line };
  let subject: string | undefined = [...subjects][0];
  subject ??= primitives.map((one) => (one.op === "add-node" || one.op === "remove-node" ? one.node.id : one.op === "patch-node" || one.op === "splice-text" ? one.id : one.edge.from)).find((id) => nodeOf(id) !== undefined);
  const node = subject === undefined ? undefined : nodeOf(subject);
  if (subject === undefined || !node) return { sentence: intent };
  const def = definition(node.kind);
  const name = nameOf(subject);
  const shown = store.graph.getNode(subject) !== undefined && def !== undefined && !isPlaceless(def);
  const record = shown ? { record: { id: subject, kind: node.kind, name } } : {};

  const added = primitives.some((one) => one.op === "add-node" && one.node.id === subject);
  const removed = primitives.some((one) => one.op === "remove-node" && one.node.id === subject) && store.graph.getNode(subject) === undefined;
  // The other records it touched, beside the subject and the far ends of its links.
  const others = new Set<string>();
  for (const one of primitives) {
    const id = one.op === "add-node" || one.op === "remove-node" ? one.node.id : one.op === "patch-node" || one.op === "splice-text" ? one.id : undefined;
    if (id !== undefined && id !== subject) others.add(id);
  }
  const more = others.size === 0 ? "" : `, and ${others.size} more ${others.size === 1 ? "record" : "records"}`;
  if (removed) return { sentence: `Removed “${name}”${more}` };
  if (added) return { sentence: `Added “${name}”${more}`, ...record };

  const parts: string[] = [];
  /* Its fields, each as it is now: the last value the change wrote. */
  const shape = (def?.fields as { shape?: Record<string, unknown> } | undefined)?.shape ?? {};
  const written = new Map<string, unknown>();
  const was = new Map<string, unknown>();
  const typed = new Set<string>();
  for (const one of primitives) {
    if (one.op === "patch-node" && one.id === subject)
      for (const [key, value] of Object.entries(one.after)) {
        if (QUIET.has(key)) continue;
        written.set(key, value);
        if (!was.has(key)) was.set(key, one.before[key]);
      }
    if (one.op === "splice-text" && one.id === subject) typed.add(one.field);
  }
  /* A change to what the record is called is said as a rename: "Renamed “Pay the deposit” to “Pay the deposit for now”". */
  let renamed: string | undefined;
  if (was.size > 0) {
    let before: string | undefined;
    try {
      before = labelOf(def as never, { ...node, ...Object.fromEntries(was) } as never);
    } catch {
      before = undefined;
    }
    if (before !== undefined && before.trim() !== "" && before !== name) {
      renamed = `Renamed “${before}” to “${name}”`;
      // The fields the name is read from are said by the rename.
      for (const [key, value] of [...written]) if (typeof value === "string" && value !== "" && name.includes(value)) written.delete(key);
    }
  }
  for (const [key, value] of written) {
    const field = fieldInPassing(def as never, key);
    if (value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) parts.push(`${field} cleared`);
    else if (typeof value === "boolean") parts.push(value ? `marked ${field}` : `no longer ${field}`);
    // A field that holds another record's id (who resolved a thread, a ref) says that record by its name, never the id.
    else if (typeof value === "string" && value !== subject && store.graph.getNode(value) !== undefined) parts.push(`${field} is now ${nameOf(value)}`);
    else parts.push(`${field} is now ${def ? valueSaid(def, shape[key], key, value) : String(value)}`);
  }
  for (const key of typed) if (!written.has(key)) parts.push(`${fieldInPassing(def as never, key)} edited`);

  /* Its links: a relation that holds one said as what it is now; one that holds many, as linked and unlinked. */
  const edges = (def?.edges ?? {}) as Readonly<Record<string, EdgeDeclaration>>;
  const relationSaid = (relation: string, edge: EdgeDeclaration | undefined): string => {
    const reaches = (spec: EdgeDeclaration) => (spec.to === "*" ? "record" : spec.to.map((target) => nounOf(definition(target) as never, target)).join(" or "));
    if (!edge) return humanizeField(relation).toLowerCase();
    // The far kind's noun, unless another relation of this kind reaches the same kinds: then its own words.
    const shared = Object.entries(edges).some(([other, spec]) => other !== relation && reaches(spec) === reaches(edge));
    return shared || edge.to === "*" ? humanizeField(relation).toLowerCase() : reaches(edge).toLowerCase();
  };
  const linkedTo = new Map<string, string[]>();
  const unlinkedFrom = new Map<string, string[]>();
  for (const one of primitives) {
    if (one.op !== "add-edge" && one.op !== "remove-edge") continue;
    const from = one.edge.from === subject;
    if (!from && one.edge.to !== subject) continue;
    const far = from ? one.edge.to : one.edge.from;
    const key = `${from ? "out" : "in"}:${one.edge.kind}`;
    const into = one.op === "add-edge" ? linkedTo : unlinkedFrom;
    into.set(key, [...(into.get(key) ?? []), far]);
  }
  for (const [key, ids] of linkedTo) {
    const [direction, relation] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
    const edge = direction === "out" ? edges[relation] : undefined;
    if (edge?.cardinality === "one") parts.push(`${relationSaid(relation, edge)} is now ${nameOf(ids.at(-1)!)}`);
    else parts.push(`linked to ${listed(ids.map(nameOf))}`);
  }
  for (const [key, ids] of unlinkedFrom) {
    if (linkedTo.has(key) && key.startsWith("out:") && edges[key.slice(4)]?.cardinality === "one") continue;
    const [direction, relation] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
    const edge = direction === "out" ? edges[relation] : undefined;
    if (edge?.cardinality === "one") parts.push(`${relationSaid(relation, edge)} cleared`);
    else parts.push(`unlinked from ${listed(ids.map(nameOf))}`);
  }

  if (renamed) return { sentence: `${renamed}${parts.length > 0 ? `; ${listed(parts)}` : ""}${more}`, ...record };
  // Nothing that can be said as what is so now: the act's own words, beside the record they were about.
  if (parts.length === 0) return { sentence: intent, ...record };
  return { sentence: `${name}: ${listed(parts)}${more}`, ...record };
}
