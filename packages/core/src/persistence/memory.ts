import type { GraphSnapshot } from "../graph/types.js";
import type { Epoch, LogArchive } from "../ops/log.js";
import type { Operation } from "../ops/types.js";
import { assertHead, headOf, type PersistenceAdapter } from "./types.js";
import { TouchedRows } from "./touched.js";

/** The seq a compacted log begins at: its checkpoint's (FR-23), or 0. */
const horizonOf = (epochs: readonly Epoch[] | undefined): number => [...(epochs ?? [])].reverse().find((epoch) => epoch.horizon)?.seq ?? 0;

/** In-memory adapter. Deep-copies on the way in and out, so a stored graph
 * cannot be mutated behind the store's back. */
export function createMemoryAdapter(
  seed: Record<string, GraphSnapshot> = {},
): PersistenceAdapter<string> {
  // Each scope's graph as rows, so a change is saved as what it touched (`saveTouched`).
  const graphs = new Map<string, TouchedRows>(
    Object.entries(seed).map(([k, v]) => [k, new TouchedRows(clone(v))]),
  );
  const logs = new Map<string, Operation[]>();
  const epochs = new Map<string, Epoch[]>();
  // What a compaction moved behind the undo horizon (FR-23): kept, never loaded on open.
  const archives = new Map<string, LogArchive>();

  return {
    name: "memory",
    async load(scope) {
      const found = graphs.get(scope);
      return found ? clone(found.saved()) : null;
    },
    async save(scope, snapshot) {
      graphs.set(scope, new TouchedRows(clone(snapshot)));
    },
    async saveTouched(scope, change) {
      let rows = graphs.get(scope);
      if (!rows) graphs.set(scope, (rows = new TouchedRows()));
      rows.fold(clone(change));
    },
    async delete(scope) {
      graphs.delete(scope);
      logs.delete(scope);
      epochs.delete(scope);
      archives.delete(scope);
    },
    async loadLog(scope) {
      return clone(logs.get(scope) ?? []);
    },
    async appendOps(scope, ops, options) {
      const existing = logs.get(scope) ?? [];
      assertHead(scope, ops, options, () => headOf(existing, horizonOf(epochs.get(scope))));
      logs.set(scope, [...existing, ...clone([...ops])]);
    },
    async loadEpochs(scope) {
      return clone(epochs.get(scope) ?? []);
    },
    async saveEpochs(scope, list) {
      epochs.set(scope, clone([...list]));
    },
    async compact(scope, checkpoint) {
      const log = logs.get(scope) ?? [];
      const marks = epochs.get(scope) ?? [];
      const held = archives.get(scope) ?? { ops: [], epochs: [] };
      archives.set(scope, {
        ops: [...held.ops, ...clone(log.filter((op) => op.seq < checkpoint.seq))],
        epochs: [...held.epochs, ...clone(marks.filter((epoch) => epoch.seq < checkpoint.seq))],
      });
      logs.set(scope, log.filter((op) => op.seq >= checkpoint.seq));
      epochs.set(scope, [clone({ ...checkpoint, horizon: true as const }), ...marks.filter((epoch) => epoch.seq > checkpoint.seq)]);
    },
    async loadArchive(scope) {
      return clone(archives.get(scope) ?? { ops: [], epochs: [] });
    },
    async replaceLog(scope, ops) {
      logs.set(scope, clone([...ops]));
    },
    async replaceArchive(scope, archive) {
      archives.set(scope, clone(archive));
    },
  };
}

function clone<T>(value: T): T {
  return structuredClone(value);
}
