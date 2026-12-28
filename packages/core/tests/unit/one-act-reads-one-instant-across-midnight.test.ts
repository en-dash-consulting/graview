// @vitest-environment node
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { compileDocument } from "../../src/check.js";
import { Store, type AnySchema, type GraviewApp, type Operation, type Principal } from "../../src/index.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import type { StoragePort } from "../../src/storage/port.js";

/*
 * ONE ACT READS ONE INSTANT (Graview HQ feature:f-held-day-everywhere). An
 * act through a port held its `$today` to the day it began on, but its
 * `$now` still read the clock, and a kind that follows the record it
 * changed worked out its values on the app's clock: an act that crossed
 * midnight stamped `$today` the 16th and `$now` the 17th. Now `$now`, the
 * language's `now()` and a following kind's `today()` and `now()` read the
 * instant the store held the act's day at. A plain store, which holds no
 * day, reads the clock as it did.
 */

afterEach(() => {
  vi.useRealTimers();
});

const sam: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const policy = { grants: [{ roles: ["member"], mutations: "*" as const }] };

const DOCUMENT = {
  format: "graview-document",
  formatVersion: 2,
  name: "Chores",
  kinds: {
    chore: {
      fields: { title: { type: "string" }, done: { type: "boolean" }, doneOn: { type: "date" }, doneAt: { type: "string" }, seenAt: { type: "string" } },
      label: "{title}",
    },
    entry: {
      fields: { title: { type: "string" }, day: { type: "date" }, at: { type: "string" } },
      edges: { of: { to: ["chore"], cardinality: "one" } },
      label: "{title}",
      derives: { from: "chore", via: "of", set: { title: { expr: "title" }, day: { expr: "today()" }, at: { expr: "now()" } } },
    },
  },
  acts: {
    "finish-chore": { title: "Finish a chore", on: "chore", sets: { done: true, doneOn: "$today", doneAt: "$now", seenAt: { expr: "now()" } } },
  },
};

const MIDNIGHT = Date.parse("2026-10-17T00:00:00.000Z");
const HELD = new Date(MIDNIGHT - 1).toISOString();

/** Where the clock is moved to as the act begins to run: as if the day turned between the store holding its day and the act stamping it. */
let during: number | undefined;

function appOf(): GraviewApp<AnySchema> {
  const compiled = compileDocument(DOCUMENT as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((one) => one.severity === "error")));
  const finish = (compiled.app.mutations ?? []).find((one) => one.name === "finish-chore")!;
  const finishing = { ...finish, apply: (ctx: never, args: never) => (during !== undefined && vi.setSystemTime(during), finish.apply(ctx, args)) };
  return { ...compiled.app, mutations: [...(compiled.app.mutations ?? []).filter((one) => one !== finish), finishing] } as GraviewApp<AnySchema>;
}

const SEED = [
  { op: "add-node", node: { id: "chore:1", kind: "chore", title: "Water the plants", done: false } },
  { op: "add-node", node: { id: "entry:1", kind: "entry", title: "Water the plants" } },
  { op: "add-edge", edge: { kind: "of", from: "entry:1", to: "chore:1" } },
];

function throughPort(port: StoragePort) {
  const app = appOf();
  const seed = new Store<AnySchema>({ schema: app.schema });
  const store = openPortStore<AnySchema>({ port, app: { schema: app.schema, mutations: app.mutations as never, policy } });
  store.commitOps(seed.applyPrimitives(SEED as never, { author: { kind: "system" } }).ops as readonly Operation[]);
  return store;
}

const fields = (store: { readonly graph: { getNode(id: string): unknown } } | { node(id: string): unknown }, id: string) => ("node" in store ? store.node(id) : store.graph.getNode(id)) as Record<string, unknown>;

/** Finishes the chore begun a millisecond before midnight and stamped a millisecond after it. */
function finishAcrossMidnight(apply: (call: { name: string; args: Record<string, unknown> }) => unknown) {
  vi.setSystemTime(MIDNIGHT - 1);
  during = MIDNIGHT + 1;
  try {
    apply({ name: "finish-chore", args: { id: "chore:1" } });
  } finally {
    during = undefined;
  }
}

describe("an act through a port across midnight reads the instant it held its day at", () => {
  it.each([
    ["the memory port", () => memoryPort()],
    ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
  ])("its $today, $now and now(), and the values of the kind that follows what it changed, through %s", (_, port) => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT - 1);
    const store = throughPort(port());
    finishAcrossMidnight((call) => {
      const done = store.apply(call, { author: sam });
      expect(done.ok ? "ok" : `${(done.error as Error).name}: ${(done.error as Error).message}`).toBe("ok");
    });
    expect(fields(store, "chore:1")).toMatchObject({ done: true, doneOn: "2026-10-16", doneAt: HELD, seenAt: HELD });
    expect(fields(store, "entry:1")).toMatchObject({ day: "2026-10-16", at: HELD });
  });
});

describe("a plain store, which holds no day", () => {
  it("reads the clock as it did", () => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT - 1);
    const app = appOf();
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy });
    store.applyPrimitives(SEED as never, { author: { kind: "system" } });
    finishAcrossMidnight((call) => store.apply(call, { author: sam }));
    const after = new Date(MIDNIGHT + 1).toISOString();
    expect(fields(store, "chore:1")).toMatchObject({ done: true, doneOn: "2026-10-17", doneAt: after, seenAt: after });
    expect(fields(store, "entry:1")).toMatchObject({ day: "2026-10-17", at: after });
  });
});
