import { resolveModules } from "../modules.js";
import { EMPTY_DIFF, type GraphDiff } from "../graph/diff.js";
import type { Operation, Via } from "../ops/types.js";
import { pluralOf } from "../schema/define-node.js";
import type { AnySchema, NodeOfSchema } from "../schema/schema.js";
import { capitalize } from "../capital.js";
import type { Store } from "../store.js";
import { MODULES_AUTHOR, given } from "./common.js";

/*
 * MODULES: an app's modules turned off or on, as an op the log keeps
 * (`setEnabledModules`, FR-12). Each is a `Store` method, moved
 * here whole, its `this` the store.
 */

export const MODULES_METHODS = {
  setEnabledModules<S extends AnySchema>(this: Store<S>, enabled: readonly string[] | undefined, options: { readonly via?: Via; readonly batch?: string } = {}): Operation | undefined {
    this.writable("set-enabled-modules");
    const before = this.modules.enabled;
    const after = resolveModules(this.declaredModules, enabled).enabled;
    const off = [...before].filter((name) => !after.has(name));
    const on = [...after].filter((name) => !before.has(name));
    if (off.length === 0 && on.length === 0) return undefined;
    const named = (names: readonly string[]): string =>
      names
        .map((name) => {
          const kinds = this.declaredModules?.[name]?.kinds ?? [];
          return kinds.length > 0 ? kinds.map((kind) => pluralOf(this.schema, kind)).join(", ") : name;
        })
        .join(", ");
    const said = [off.length > 0 ? `Turn off ${named(off)}` : "", on.length > 0 ? `turn on ${named(on)}` : ""].filter(Boolean).join("; ");
    const op: Operation = {
      id: this.nextId(),
      seq: this.log.length,
      batch: this.ownBatch(options.batch) ?? this.mintBatch("batch"),
      author: MODULES_AUTHOR,
      intent: capitalize(said),
      mutation: null,
      primitives: [],
      reads: [],
      writes: [],
      at: this.now(),
      ...given("via", options.via),
      enabledModules: [...after].sort(),
    };
    this.log.append(op);
    this.notify(EMPTY_DIFF as GraphDiff<NodeOfSchema<S>>, [op]);
    return op;
  },
} satisfies Pick<Store<AnySchema>, "setEnabledModules">;
