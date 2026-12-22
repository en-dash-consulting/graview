import type { GraphDiff } from "../graph/diff.js";
import type { Primitive } from "../graph/primitives.js";
import type { GraphTrial } from "../graph/graph.js";
import type { Operation } from "../ops/types.js";
import type { AnySchema, NodeOfSchema } from "../schema/schema.js";
import { LIMITS } from "../limits-hook.js";
import { holdUnique, type UniqueAsk } from "../unique.js";
import type { ApplyOptions, Store } from "../store.js";
import { hidesFrom, seesId } from "../seen.js";
import { FIELD_SIGHT } from "../permissions/sight.js";
import type { Principal } from "../permissions/types.js";

/*
 * WHAT A CHANGE IS HELD TO BEFORE IT IS KEPT: its kinds' `unique` fields,
 * the app's limits, when `@graview/core/limits` is loaded, then the host's
 * `admit`; one any of them refuses is put back whole. Each is a `Store` method, moved here
 * whole, its `this` the store.
 */

export const LIMITS_METHODS = {
  /** A change held to its kinds' `unique` fields, then to the app's limits (`@graview/core/limits`), when they are loaded: one that breaks either is put back whole, and its `NotUniqueError` or `LimitError` goes on up. */
  limited<S extends AnySchema>(this: Store<S>, ops: readonly Operation[], diff: GraphDiff<NodeOfSchema<S>>, trial: GraphTrial<NodeOfSchema<S>>, kept: number): void {
    if (ops.length === 0) return;
    try {
      // A value its kind holds unique, held by one live record only (`unique.ts`), looked up in who holds each (`Graph.uniqueHolders`): read past what this store holds where a port says it holds more.
      const graph = this.graph;
      holdUnique((kind) => this.schema.tryDefinition(kind) as never, diff as GraphDiff, { holders: (kind, field, asWritten, key) => graph.uniqueHolders(kind, field, asWritten, key), ...(this.uniqueBeyond ? { beyond: this.uniqueBeyond } : {}), seen: this.seenByWriters(ops) });
      LIMITS.judge?.(this, ops, diff as GraphDiff, () => trial.before());
    } catch (error) {
      this.putBack(trial, kept);
      throw error;
    }
  },

  /**
   * WHETHER EVERY SEAT THAT WROTE A CHANGE SEES A RECORD, AND A FIELD ON IT
   * (`unique: { within: "sight" }`): as each is served the app, by the
   * record's sight and by field sight. A holder one of them does not see is
   * not counted, so no writer's answer rests on a record it may not see.
   */
  seenByWriters<S extends AnySchema>(this: Store<S>, ops: readonly Operation[]): (ask: UniqueAsk, id: string) => boolean {
    // Judged once asked, and only then: most changes write no value held within sight.
    let judged: { readonly sees: (id: string) => boolean; readonly kept: ReturnType<NonNullable<typeof FIELD_SIGHT.keptFrom>> }[] | undefined;
    return (ask, id) => {
      judged ??= [...new Set(ops.map((op) => op.author as Principal))].filter((author) => hidesFrom(this, author)).map((author) => ({ sees: seesId(this, author), kept: FIELD_SIGHT.keptFrom?.(this as never, author) }));
      const node = this.graph.getNode(id);
      return judged.every(({ sees, kept }) => sees(id) && !(node && kept?.(node)?.(ask.field)));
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
    this.limited(ops, diff, trial, kept);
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
