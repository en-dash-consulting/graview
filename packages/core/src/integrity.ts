import { Graph } from "./graph/graph.js";
import { edgeId, type GraphSnapshot } from "./graph/types.js";
import { untouched } from "./graph/touched.js";
import { inverseOf } from "./ops/inverse.js";
import type { Operation } from "./ops/types.js";
import type { AnySchema, NodeOfSchema } from "./schema/schema.js";
import { sha256Hex } from "./sha256.js";
import { withMomentsNamed } from "./moment-from-before.js";

/**
 * A FOLD HAS A FINGERPRINT (FR-20).
 *
 * The hash must not care how a graph was built: the same records reached
 * by a fold, a hydration or a restore hash the same. So it is taken over a
 * canonical form: nodes by id, edges by their identity, every object's keys
 * sorted, and keys whose value is `undefined` dropped as JSON drops them.
 * Arrays inside a field keep their order, because order there is meaning.
 *
 * The canonical form is JSON of the graph and nothing else, so the hash
 * holds across framework versions that do not change the graph's shape.
 *
 * SYNCHRONOUS AND PORTABLE ON PURPOSE. A store verifies inside code where
 * nothing async may run, and the same function has to run in Node, in a
 * page and in a worker with no `node:` builtins. WebCrypto is async only,
 * so this is a plain SHA-256 (FIPS 180-4) over the UTF-8 bytes.
 */

/** JSON with every object's keys sorted, at every depth. `undefined` keys are dropped, as JSON.stringify would. */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? "null" : canonicalJson(v))).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}

const byKey = (a: { key: string }, b: { key: string }) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/** A link as its canonical form holds it. */
const linkValue = (edge: GraphSnapshot["edges"][number]) => ({ kind: edge.kind, from: edge.from, to: edge.to, id: edge.id, data: edge.data });

/** A record in the canonical form a fingerprint reads it in: when it was made and last touched left out. A graph's form is `{"edges":[…],"nodes":[…]}` of these, each array in `edgeId` and id order. */
export const canonicalRecord = (node: GraphSnapshot["nodes"][number]): string => canonicalJson(untouched(node));

/** A link in the canonical form a fingerprint reads it in. */
export const canonicalLink = (edge: GraphSnapshot["edges"][number]): string => canonicalJson(linkValue(edge));

/** The graph in the one form two equal graphs share. */
function canonicalSnapshot(snapshot: GraphSnapshot): string {
  // When each record was made and last touched (`touched.ts`) is left out: a graph from before they were kept hashes as the same graph folded now.
  const nodes = snapshot.nodes.map((node) => ({ key: node.id, value: untouched(node) })).sort(byKey);
  const edges = snapshot.edges
    // A link's own id and data (reserved) count when it carries them; a graph without them hashes as it always did.
    .map((edge) => ({ key: edgeId(edge), value: linkValue(edge) }))
    .sort(byKey);
  return canonicalJson({ nodes: nodes.map((n) => n.value), edges: edges.map((e) => e.value) });
}

/**
 * WHETHER TWO SNAPSHOTS ARE ONE GRAPH, as their `snapshotHash`es would say:
 * the same records by id and links by where they stand, each the same in
 * its canonical form. A record or link both hold is the same without a
 * look, so a store comparing the fold of its log with the graph it holds
 * reads only what differs in identity, not every byte of the graph.
 */
export function sameSnapshot(a: GraphSnapshot, b: GraphSnapshot): boolean {
  if (a.nodes.length !== b.nodes.length || a.edges.length !== b.edges.length) return false;
  const nodes = new Map(b.nodes.map((node) => [node.id, node]));
  for (const node of a.nodes) {
    const other = nodes.get(node.id);
    if (other === undefined) return false;
    if (other !== node && canonicalJson(untouched(node)) !== canonicalJson(untouched(other))) return false;
  }
  const edges = new Map(b.edges.map((edge) => [edgeId(edge), edge]));
  for (const edge of a.edges) {
    const other = edges.get(edgeId(edge));
    if (other === undefined) return false;
    if (other !== edge && canonicalJson(linkValue(edge)) !== canonicalJson(linkValue(other))) return false;
  }
  return true;
}

/**
 * WHAT A CHECKPOINT HOLDS OTHERWISE THAN THE ONE BEFORE IT, record by record
 * (Graview HQ feature:f-core-checkpoint-says-what-changed), so a host that
 * keeps a checkpoint as a row a record rewrites only those rows: the old rows
 * with `upserted` written as the new checkpoint holds them, and `removed`
 * taken out, are the new checkpoint.
 */
export interface CheckpointChanges {
  /**
   * Each record the new checkpoint holds that the old one did not, or held
   * otherwise — a field written, archived or brought back, when it was
   * touched — and each record at either end of a link made, taken out or
   * changed between them, so the rows its links are kept with are rewritten
   * too. Links count by record, never by an id of their own. In the order
   * the new checkpoint holds them.
   */
  readonly upserted: readonly string[];
  /** Each record the old checkpoint held and the new one does not, in the order the old one held them. */
  readonly removed: readonly string[];
}

/**
 * What `after` holds otherwise than `before` (`CheckpointChanges`): every
 * record of `after` when there is no `before`, a first checkpoint. A record
 * or link both hold as the same object is the same without a look, so a
 * store's own checkpoints, which share what a fold did not write, compare
 * only what was written; one read back from storage is compared in its
 * canonical form, so it is said changed only where it is.
 */
export function checkpointChanges(before: GraphSnapshot | undefined, after: GraphSnapshot): CheckpointChanges {
  const was = new Map((before?.nodes ?? []).map((node) => [node.id, node]));
  const now = new Set(after.nodes.map((node) => node.id));
  const upserted = new Set<string>();
  for (const node of after.nodes) {
    const old = was.get(node.id);
    if (old !== node && (old === undefined || canonicalJson(old) !== canonicalJson(node))) upserted.add(node.id);
  }
  const linkedBefore = new Map((before?.edges ?? []).map((edge) => [edgeId(edge), edge]));
  const linkedAfter = new Map(after.edges.map((edge) => [edgeId(edge), edge]));
  const ends = (edge: GraphSnapshot["edges"][number]) => {
    for (const end of [edge.from, edge.to]) if (now.has(end)) upserted.add(end);
  };
  for (const [id, edge] of linkedAfter) {
    const old = linkedBefore.get(id);
    if (old !== edge && (old === undefined || canonicalJson(linkValue(old)) !== canonicalJson(linkValue(edge)))) ends(edge);
  }
  for (const [id, edge] of linkedBefore) if (!linkedAfter.has(id)) ends(edge);
  return { upserted: after.nodes.flatMap((node) => (upserted.has(node.id) ? [node.id] : [])), removed: [...was.keys()].filter((id) => !now.has(id)) };
}

/**
 * The fingerprint of a graph: `sha256:<hex>` of its canonical form.
 *
 * Two snapshots of the same graph hash the same whatever order their nodes,
 * edges or fields are in; a graph that differs in any record does not.
 */
/** The fingerprint of a graph held whole, as `snapshotHash` takes it of its snapshot: the one whole read of a graph a fingerprint makes. */
export function graphHash(graph: { snapshot(): GraphSnapshot }): string {
  return snapshotHash(graph.snapshot());
}

export function snapshotHash(snapshot: GraphSnapshot): string {
  return `sha256:${sha256Hex(canonicalSnapshot(snapshot))}`;
}

/** What `store.verify()` found: the graph agrees with the fold of its log, or where they part. */
export type VerifyResult =
  | { readonly ok: true; readonly hash: string }
  | {
      readonly ok: false;
      /** The hash of what the log folds to. */
      readonly expected: string;
      /** The hash of the graph the store holds. */
      readonly actual: string;
      /**
       * The op after which the two first disagree. Absent when they
       * disagree before any op: the base itself does not match.
       */
      readonly divergedAfter?: string;
      /** The finding in a sentence. */
      readonly reason: string;
    };

export interface VerifyOptions {
  /** Validate nodes on the way in, as the store did. */
  readonly validate?: boolean;
  /** The graph the ops fold onto. Empty when absent. */
  readonly base?: GraphSnapshot;
}

/**
 * Folds `ops` onto a base and compares the result with `current`.
 *
 * When they disagree, the op after which they part is found by bisection:
 * the fold after op k is compared with `current` unwound by the inverses of
 * every op after k. A state the unwinding cannot reach (an inverse that
 * does not apply to what is held) counts as not yet diverged.
 */
export function verifyFold<S extends AnySchema>(
  schema: S,
  ops: readonly Operation[],
  current: GraphSnapshot,
  options: VerifyOptions = {},
): VerifyResult {
  const validate = options.validate ?? true;
  const base = (options.base ?? { nodes: [], edges: [] }) as GraphSnapshot<NodeOfSchema<S>>;
  const actual = snapshotHash(current);
  // A fold is judged by the hash of what it holds.
  const hashOf = graphHash;

  /*
   * An op refused as a write is a log that does not fold — but for a date
   * and time an earlier version took (`moment-from-before.ts`), which is
   * how the store holds it: an op whose only refusal is one folds as
   * written. Judged by the op with a moment in its place, so an op refused
   * for anything else still does not fold.
   */
  const shapeOf = (kind: string) => (schema.tryDefinition(kind)?.fields as { shape?: Record<string, unknown> } | undefined)?.shape;
  const apply = (graph: Graph<S>, primitives: Operation["primitives"]): void => {
    try {
      graph.applyPrimitives(primitives);
    } catch (error) {
      const named = validate ? withMomentsNamed(shapeOf, (id) => graph.getNode(id)?.kind, primitives) : undefined;
      if (!named) throw error;
      graph.preview(named);
      graph.applyPrimitives(primitives, { restoring: true });
    }
  };
  const folded = Graph.from(schema, base, { validate });
  for (const [index, op] of ops.entries()) {
    try {
      apply(folded, op.primitives);
    } catch (error) {
      const previous = ops[index - 1];
      return {
        ok: false,
        expected: hashOf(folded),
        actual,
        ...(previous ? { divergedAfter: previous.id } : {}),
        reason: `The log does not fold: op "${op.id}" (${op.intent}) could not be applied. ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }
  const expected = hashOf(folded);
  if (expected === actual) return { ok: true, hash: actual };

  const forwardAt = (k: number): string => {
    const graph = Graph.from(schema, base, { validate });
    for (let i = 0; i <= k; i++) apply(graph, ops[i]!.primitives);
    return hashOf(graph);
  };
  const backwardAt = (k: number): string | undefined => {
    try {
      const graph = Graph.from(schema, current as GraphSnapshot<NodeOfSchema<S>>, { validate });
      for (let i = ops.length - 1; i > k; i--) graph.applyPrimitives(inverseOf(ops[i]!));
      return hashOf(graph);
    } catch {
      return undefined;
    }
  };
  const disagree = (k: number): boolean => {
    const back = backwardAt(k);
    return back !== undefined && back !== forwardAt(k);
  };
  let lo = -1;
  let hi = ops.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (disagree(mid)) hi = mid;
    else lo = mid + 1;
  }
  const after = hi >= 0 ? ops[hi] : undefined;
  return {
    ok: false,
    expected,
    actual,
    ...(after ? { divergedAfter: after.id } : {}),
    reason: after
      ? `The graph and the fold of its log part after op "${after.id}" (${after.intent}).`
      : "The graph and the fold of its log disagree before any op: the base it folds from does not match.",
  };
}

export { sha256Hex } from "./sha256.js";
