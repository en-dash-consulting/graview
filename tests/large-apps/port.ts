/**
 * THE SAME APP TWICE (Graview HQ feature:f-tracer-bullet-one-kind-at-a-million):
 * the large app's log folded into today's memory store, and committed
 * through a storage port into a store served through it
 * (`openPortStore`), with the same acts applied live to both. What the
 * tracer bullet's oracle compares: every answer the port store gives a
 * seat must be the memory store's.
 */
import { DatabaseSync } from "node:sqlite";
import { Store, type AnySchema, type GraviewApp, type Operation, type Principal } from "@graview/core";
import { memoryPort, openPortStore, sqlitePort, type PortStore, type StoragePort } from "@graview/core/storage";
import { largeAppLog } from "../../scripts/lib/large-app.mjs";
import { NOW, seats, TODAY } from "./oracle.js";

/** The two ports the tracer runs over. */
export const PORTS: Readonly<Record<string, () => StoragePort>> = {
  memoryPort: () => memoryPort(),
  sqlitePort: () => sqlitePort({ database: new DatabaseSync(":memory:") }),
};

/** What both stores are opened with: one clock, one id stream from the same number, one batch id stream. */
export function sharedOptions(app: GraviewApp<AnySchema>, firstOp: number) {
  let n = firstOp;
  let batches = 0;
  return {
    now: () => NOW,
    sightClock: () => Date.parse(NOW),
    ids: () => `op${++n}`,
    batchIds: (kind: "batch" | "undo") => `${kind}:tracer:${++batches}`,
    seatMarks: (me: string) => `m${me.length}`,
    invariantOptions: { today: TODAY },
    app,
  };
}

export interface TwoStores {
  readonly memory: Store<AnySchema>;
  readonly port: PortStore<AnySchema>;
}

/** The app at `records` records, its log of `ops` ops folded into memory and committed through `port` in groups of `group` ops. */
export function twoStores(app: GraviewApp<AnySchema>, records: number, port: StoragePort, { ops = records + Math.min(200, Math.floor(records / 4)), group = 500 } = {}): TwoStores {
  const log = largeAppLog({ records, ops }) as Operation[];
  const shared = sharedOptions(app, 1_000_000);
  const mine = sharedOptions(app, 1_000_000);
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), ...without(shared), log: structuredClone(log) });
  const kept = openPortStore<AnySchema>({ port, ...without(mine), app });
  for (let at = 0; at < log.length; at += group) kept.commitOps(log.slice(at, at + group));
  return { memory, port: kept };
}

function without<T extends { app: unknown }>(options: T): Omit<T, "app"> {
  const { app: _app, ...rest } = options;
  return rest;
}

/** An act applied to both, answered as each answered it: the ops it committed, or the refusal's words. */
export function actOnBoth(stores: TwoStores, name: string, args: Record<string, unknown>, author: Principal): { readonly memory: unknown; readonly port: unknown } {
  let memory: unknown;
  try {
    memory = { ops: stores.memory.apply({ name, args } as never, { author }).ops };
  } catch (error) {
    memory = { refused: (error as Error).message };
  }
  const result = stores.port.apply({ name, args }, { author });
  const port = result.ok ? { ops: result.ops } : { refused: result.error.message };
  return { memory, port };
}

/** Every record of a kind a seat is served by the memory store, in its order. */
export const servedByMemory = (memory: Store<AnySchema>, seat: Principal, kind: string) => memory.seenBy(seat).graph.nodesOfKind(kind as never) as unknown as readonly { readonly id: string }[];

export { seats };
