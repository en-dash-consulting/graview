import type { Primitive } from "../graph/primitives.js";
import type { AnySchema } from "../schema/schema.js";
import { type DeferredFields, type FilledValues, holdBackIn } from "../deferred.js";
import type { Store } from "../store.js";

/*
 * LONG TEXT HELD BACK: the fields a host sent as their first words
 * (`StoreOptions.deferred`), and the whole values put in (`fill`). Each
 * is a `Store` method, moved here whole, its `this` the store.
 */

export const HELD_BACK_METHODS = {
  holdBack<S extends AnySchema>(this: Store<S>, deferred: DeferredFields | undefined): void {
    this.heldBack.reset(deferred, this.readNode, this.log.length - 1);
    if (!this.heldBack.any) {
      holdBackIn(this.graph, undefined);
      this.graph.holdBackSplices(undefined);
      return;
    }
    holdBackIn(this.graph, (id) => this.heldBack.fieldsOf(this.readNode, id), this);
    // A change to the whole text, typed elsewhere, cannot be carried over its preview: the preview stands, and what is fetched must be read after it.
    this.graph.holdBackSplices({
      holds: (id, field) => this.heldBack.holds(this.readNode, id, field),
      // At the seq of the server's op that carried it. One made here (an undo's) is provisional: the server's own comes, and is counted then.
      spliced: (id, field) => {
        if (this.landingSeq !== undefined) this.heldBack.spliced(id, field, this.landingSeq);
      },
    });
  },

  fill<S extends AnySchema>(this: Store<S>, values: FilledValues, options: { readonly seq?: number } = {}): readonly string[] {
    if (!this.heldBack.any) return [];
    const taken = this.heldBack.fill(this.readNode, values, options.seq);
    if (taken.length === 0) return [];
    const primitives: Primitive[] = taken.map(({ id, field, preview, value }) => ({ op: "patch-node", id, before: { [field]: preview }, after: { [field]: value } }));
    const diff = this.graph.applyPrimitives(primitives, { restoring: true });
    this.projected = undefined;
    this.notify(diff, []);
    return [...new Set(taken.map((one) => one.id))];
  },
} satisfies Pick<Store<AnySchema>, "holdBack" | "fill">;
