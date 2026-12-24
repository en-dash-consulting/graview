import type { GraphDiff } from "../graph/diff.js";
import type { Primitive } from "../graph/primitives.js";
import type { GraphTrial } from "../graph/graph.js";
import type { Operation } from "../ops/types.js";
import type { AnySchema, NodeOfSchema } from "../schema/schema.js";
import { LIMITS } from "../limits-hook.js";
import { holdUnique, scopesIn, type UniqueAsk } from "../unique.js";
import type { ApplyOptions, Store } from "../store.js";
import { hidesFrom, seesId } from "../seen.js";
import { FIELD_SIGHT } from "../permissions/sight.js";
import type { Principal } from "../permissions/types.js";
import { keptAuthor } from "./common.js";

/*
 * WHAT A CHANGE IS HELD TO BEFORE IT IS KEPT: its kinds' `unique` fields,
 * the app's limits, when `@graview/core/limits` is loaded, then the host's
 * `admit`; one any of them refuses is put back whole. Each is a `Store` method, moved here
 * whole, its `this` the store.
 */

/** Who last wrote each field of each record in a change, and each record: the author of the last op that did. */
function writersOf(ops: readonly Operation[]): { readonly field: Map<string, Principal>; readonly record: Map<string, Principal> } {
  const field = new Map<string, Principal>();
  const record = new Map<string, Principal>();
  for (const op of ops) {
    const author = op.author as Principal;
    for (const primitive of op.primitives) {
      if (primitive.op === "add-node") {
        record.set(primitive.node.id, author);
        for (const name of Object.keys(primitive.node)) field.set(`${primitive.node.id}\u0000${name}`, author);
      } else if (primitive.op === "patch-node") {
        record.set(primitive.id, author);
        for (const name of Object.keys(primitive.after)) field.set(`${primitive.id}\u0000${name}`, author);
      } else if (primitive.op === "splice-text") {
        record.set(primitive.id, author);
        field.set(`${primitive.id}\u0000${primitive.field}`, author);
      }
    }
  }
  return { field, record };
}

export const LIMITS_METHODS = {
  /** A change held to its kinds' `unique` fields, then to the app's limits (`@graview/core/limits`), when they are loaded: one that breaks either is put back whole, and its `NotUniqueError` or `LimitError` goes on up. */
  limited<S extends AnySchema>(this: Store<S>, ops: readonly Operation[], diff: GraphDiff<NodeOfSchema<S>>, trial: GraphTrial<NodeOfSchema<S>>, kept: number, acting?: Principal): void {
    if (ops.length === 0) return;
    try {
      // A value its kind holds unique, held by one live record only (`unique.ts`), looked up in who holds each (`Graph.uniqueHolders`): read past what this store holds where a port says it holds more.
      const graph = this.graph;
      // A value held within a relation: each holder's links of it, as the change leaves them (`scopesIn`).
      // A holder the change did not touch may be read where the store keeps it (`uniqueScopesOf`: a port's links, past an act's working set).
      const touched = new Set(diff.touched);
      const scopesOf = (id: string, relation: string) => scopesIn(graph.outEdges(id, relation));
      const scopes = { nodeOf: (id: string) => graph.getNode(id) as never, scopesOf, heldScopesOf: (id: string, relation: string) => (!touched.has(id) && this.uniqueScopesOf?.(id, relation)) || scopesOf(id, relation) };
      holdUnique((kind) => this.schema.tryDefinition(kind) as never, diff as GraphDiff, { holders: (kind, field, asWritten, key) => graph.uniqueHolders(kind, field, asWritten, key), ...(this.uniqueBeyond ? { beyond: this.uniqueBeyond } : {}), seen: this.seenByWriters(ops, acting), scopes });
      LIMITS.judge?.(this, ops, diff as GraphDiff, () => trial.before());
    } catch (error) {
      this.putBack(trial, kept);
      throw error;
    }
  },

  /**
   * WHETHER THE SEAT THAT WROTE A VALUE SEES A RECORD, AND THE FIELD ON IT
   * (`unique: { within: "sight" }`): as it is served the app, by the
   * record's sight and by field sight. The writer is the author of the
   * last op of the change that wrote the field on that record (or, where
   * none did, brought the record back or changed its kind); a holder it
   * does not see is not counted, so its answer rests on no record it may
   * not see, and a change several seats wrote judges each value by its own.
   */
  seenByWriters<S extends AnySchema>(this: Store<S>, ops: readonly Operation[], acting?: Principal): (ask: UniqueAsk, id: string) => boolean {
    // The seat that asked, whole: an op keeps its author without the record it came in on (`keptAuthor`), which its sight may rest on for this request.
    const kept = acting ? JSON.stringify(keptAuthor(acting)) : undefined;
    const whole = (author: Principal): Principal => (acting && kept === JSON.stringify(author) ? acting : author);
    // Read once asked, and only then: most changes write no value held within sight.
    let wrote: { readonly field: Map<string, Principal>; readonly record: Map<string, Principal> } | undefined;
    const judged = new Map<Principal, { readonly sees: (id: string) => boolean; readonly kept: ReturnType<NonNullable<typeof FIELD_SIGHT.keptFrom>> } | null>();
    const judgeOf = (author: Principal) => {
      let one = judged.get(author);
      if (one === undefined) judged.set(author, (one = hidesFrom(this, author) ? { sees: seesId(this, author), kept: FIELD_SIGHT.keptFrom?.(this as never, author) } : null));
      return one;
    };
    return (ask, id) => {
      wrote ??= writersOf(ops);
      const author = wrote.field.get(`${ask.id}\u0000${ask.field}`) ?? wrote.record.get(ask.id);
      const authors = (author ? [author] : [...new Set(ops.map((op) => op.author as Principal))]).map(whole);
      const node = this.graph.getNode(id);
      return authors.every((one) => {
        const judge = judgeOf(one);
        return judge === null || (judge.sees(id) && !(node && judge.kept?.(node)?.(ask.field)));
      });
    };
  },

  /** A change not kept: the graph as it was, from what the change wrote (`GraphTrial`), and the log cut back to where it stood. */
  putBack<S extends AnySchema>(this: Store<S>, trial: GraphTrial<NodeOfSchema<S>>, kept: number): void {
    trial.rollBack();
    if (this.log.length > kept) this.log.truncate(kept);
    // What a seat is kept from, if a host's `admit` asked it of the change put back: never an answer for whatever is logged at that length next.
    this.keptKinds = undefined;
  },

  /** Asks the host's `admit`, when there is one, with the change as planned; one it refuses is put back, and its word goes on up. */
  admitted<S extends AnySchema>(this: Store<S>, options: ApplyOptions, ops: readonly Operation[], primitives: readonly Primitive[], diff: GraphDiff<NodeOfSchema<S>>, trial: GraphTrial<NodeOfSchema<S>>, kept: number): void {
    // The app's own limits first: a host's `admit` is asked only of a change within them.
    this.limited(ops, diff, trial, kept, options.author as Principal | undefined);
    if (!options.admit || ops.length === 0) return;
    const size = this.graph.size;
    try {
      options.admit({
        ops,
        primitives,
        added: { nodes: diff.addedNodes.length, edges: diff.addedEdges.length },
        removed: { nodes: diff.removedNodes.length, edges: diff.removedEdges.length },
        changed: { nodes: diff.changedNodes.length },
        nodesAfter: size.nodes,
        edgesAfter: size.edges,
      });
    } catch (error) {
      this.putBack(trial, kept);
      throw error;
    }
  },
} satisfies Pick<Store<AnySchema>, "limited" | "seenByWriters" | "putBack" | "admitted">;
