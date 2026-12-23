import { capitalize, listed } from "../capital.js";
import { ARCHIVED } from "../graph/archived.js";
import { CREATED_AT, CREATED_BY, UPDATED_AT, UPDATED_BY } from "../graph/touched.js";
import { valueSaid } from "../mutations/derive-edits.js";
import { changeWords } from "./change-words.js";
import { isPlaceless } from "../rooms/kind.js";
import { fieldInPassing, humanizeField, labelOf, nounOf } from "../schema/define-node.js";
import type { AnySchema } from "../schema/schema.js";
import type { AnyNodeDefinition, EdgeDeclaration } from "../schema/types.js";
import type { Store } from "../store.js";
import type { Batch, Operation } from "./types.js";
import { isWithheld } from "./withheld.js";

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
 *
 * A RECORD TAKEN OUT OF THE COUNTS IS SAID AS SUCH (Graview HQ
 * feature:f-activity-reads-as-sentences): a merge as "Merged “APT-1” into
 * “APT1”", never as the field it is kept in ("marked $archived"), an
 * archive, a bringing back and a removal each by its own verb; and in a
 * batch of acts on several records, each of them is named, the rest
 * counted. Activity says each row this way, as the toast said it. An op
 * this reader may not see is not said, nor the batch's own words when one
 * of its ops is kept from them: those may name what it touched.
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

/** How many records taken out of the counts a batch on several says by name before it counts the rest. */
const OUT_NAMED = 4;

/** Keys every record keeps that are no change a person made. */
const QUIET = new Set(["id", "kind", CREATED_AT, CREATED_BY, UPDATED_AT, UPDATED_BY]);

type Node = { readonly id: string; readonly kind: string } & Record<string, unknown>;

/** A gesture's change, said as a statement about the record it was to (`ChangeStatement`). */
export function changeStatement<S extends AnySchema>(store: Store<S>, batch: string | Batch): ChangeStatement {
  // Given whole, it is not looked for: Activity says each of its rows from the batches it has read.
  const found = typeof batch === "string" ? store.batches().find((one) => one.id === batch) : batch;
  if (!found) return { sentence: "" };
  const ops = found.ops.filter((op) => !isWithheld(op));
  // A batch part of which is kept from this reader is said by the ops it is served, as Activity has said it.
  const intent = ops.length === found.ops.length ? found.intent : [...new Set(ops.map((op) => op.intent))].join("; ");
  /*
   * A change that took another back says so in its own words ("Undo: Finish
   * …"): its primitives are the other's, inverted, and no act of the
   * reader's. So does one no act made — a migration ("Every garden adopts
   * the agreement"), a sync — which says what it was for better than what
   * it touched.
   */
  if (ops.length > 0 && ops.every((op) => op.undoes !== undefined || !op.mutation)) return { sentence: intent };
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
  /* What each op took out of the counts, or put back: a merge, a removal, an archive, a bringing back. */
  const outOf = (op: Operation): { readonly id: string; readonly said: string; readonly into?: string } | undefined => {
    if (op.undoes !== undefined) return undefined;
    for (const one of op.primitives) {
      if (one.op === "remove-node" && store.graph.getNode(one.node.id) === undefined) return { id: one.node.id, said: `removed “${nameOf(one.node.id)}”` };
      if (one.op !== "patch-node" || !(ARCHIVED in one.after)) continue;
      if (op.mergedInto !== undefined && one.after[ARCHIVED] === true) {
        const into = store.graph.getNode(op.mergedInto) !== undefined ? op.mergedInto : undefined;
        return { id: one.id, said: into ? `merged “${nameOf(one.id)}” into “${nameOf(into)}”` : `merged “${nameOf(one.id)}”`, ...(into ? { into } : {}) };
      }
      if (one.after[ARCHIVED] === true && one.before[ARCHIVED] !== true) return { id: one.id, said: `archived “${nameOf(one.id)}”` };
      if (one.after[ARCHIVED] !== true && one.before[ARCHIVED] === true) return { id: one.id, said: `brought back “${nameOf(one.id)}”` };
    }
    return undefined;
  };
  const outs = ops.map(outOf).filter((one) => one !== undefined);
  // One act on several records ("Mark it done" on three tasks) was to no one record: said by what it did, counted in the app's words.
  // So is a batch of several acts that took a record out of the counts, whether or not its acts name what they are on.
  if (subjects.size > 1 || (outs.length > 0 && ops.length > 1)) {
    if (outs.length === 0) return { sentence: changeWords(primitives, { schema: store.schema as never, node: (id) => nodeOf(id) }).line };
    // Each record it took out of the counts named, the first few, and the rest of what it did counted.
    const named = outs.slice(0, OUT_NAMED).map((one) => one.said);
    const rest = ops.length - named.length;
    return { sentence: capitalize(`${listed(named)}${rest > 0 ? `, and ${rest} more ${rest === 1 ? "change" : "changes"}` : ""}`) };
  }
  let subject: string | undefined = [...subjects][0];
  subject ??= primitives.map((one) => (one.op === "add-node" || one.op === "remove-node" ? one.node.id : one.op === "patch-node" || one.op === "splice-text" ? one.id : one.edge.from)).find((id) => nodeOf(id) !== undefined);
  const node = subject === undefined ? undefined : nodeOf(subject);
  if (subject === undefined || !node) return { sentence: intent };
  const def = definition(node.kind);
  const name = nameOf(subject);
  const shown = store.graph.getNode(subject) !== undefined && def !== undefined && !isPlaceless(def);
  const record = shown ? { record: { id: subject, kind: node.kind, name } } : {};
  const recordOf = (id: string) => {
    const there = store.graph.getNode(id) as Node | undefined;
    const kind = there ? definition(there.kind) : undefined;
    return there && kind && !isPlaceless(kind) ? { record: { id, kind: there.kind, name: nameOf(id) } } : {};
  };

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
  // Merged, archived or brought back: said by its verb, and a merge goes to the record that stays.
  const out = outs.find((one) => one.id === subject);
  if (out) return { sentence: capitalize(`${out.said}${more}`), ...(out.into !== undefined ? recordOf(out.into) : record) };
  if (added) return { sentence: `Added “${name}”${more}`, ...record };
  /*
   * A RECORD ADDED TO ANOTHER: an act on a list that adds a task to it
   * ("Add a task" to Today) was said as the list linked to the task, "and 1
   * more record" — the task itself. Said as what it was: "Added “Label the
   * boxes” to “Today”", going to the record it added. Only where the act
   * did nothing else to the record it was on.
   */
  const made = primitives.flatMap((one) => (one.op === "add-node" && one.node.id !== subject && store.graph.getNode(one.node.id) !== undefined ? [one.node.id] : []));
  const onlyLinked = primitives.every((one) =>
    one.op === "add-node" ? one.node.id !== subject : one.op === "add-edge" ? made.includes(one.edge.from) || made.includes(one.edge.to) : one.op === "patch-node" || one.op === "splice-text" ? one.id !== subject : false,
  );
  if (made.length > 0 && onlyLinked && primitives.some((one) => one.op === "add-edge" && (one.edge.from === subject || one.edge.to === subject))) {
    const rest = others.size - 1;
    return { sentence: `Added “${nameOf(made[0]!)}” to “${name}”${rest > 0 ? `, and ${rest} more ${rest === 1 ? "record" : "records"}` : ""}`, ...recordOf(made[0]!) };
  }

  const parts: string[] = [];
  /* Its fields, each as it is now: the last value the change wrote. */
  const shape = (def?.fields as { shape?: Record<string, unknown> } | undefined)?.shape ?? {};
  const written = new Map<string, unknown>();
  const was = new Map<string, unknown>();
  const typed = new Set<string>();
  for (const one of primitives) {
    if (one.op === "patch-node" && one.id === subject)
      for (const [key, value] of Object.entries(one.after)) {
        // The framework's own keys ($archived) are no field a person reads.
        if (QUIET.has(key) || key.startsWith("$")) continue;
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
    // What the change named it, not what it is called now: Activity says older changes too, and a later rename is its own row.
    let after = name;
    try {
      after = labelOf(def as never, { ...node, ...Object.fromEntries(written) } as never);
    } catch {
      after = name;
    }
    if (before !== undefined && before.trim() !== "" && before !== after) {
      renamed = `Renamed “${before}” to “${after}”`;
      // The fields the name is read from are said by the rename.
      for (const [key, value] of [...written]) if (typeof value === "string" && value !== "" && after.includes(value)) written.delete(key);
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
