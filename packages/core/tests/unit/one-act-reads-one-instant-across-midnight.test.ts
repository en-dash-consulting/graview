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
 * instant the store held the act's day at. And everywhere else an act
 * runs: a plain store holds the instant its apply or preview began at for
 * the act alone, and a change handed an instant (`ApplyOptions.at`, a
 * workflow's run) is made at that one.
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

type Patch = { readonly op: string; readonly id?: string; readonly after?: Record<string, unknown> };
/** What each record a change patches is patched to, every patch of it read together. */
const afterOf = (primitives: readonly Patch[]): Record<string, Record<string, unknown>> => {
  const out: Record<string, Record<string, unknown>> = {};
  for (const one of primitives) if (one.op === "patch-node") out[one.id!] = { ...out[one.id!], ...one.after };
  return out;
};

describe("a plain store holds the instant its act began at too", () => {
  function plainStore() {
    const app = appOf();
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy });
    store.applyPrimitives(SEED as never, { author: { kind: "system" } });
    return store;
  }

  it("stamps $today, $now and now(), and the following kind's values, at the instant apply began", () => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT - 1);
    const store = plainStore();
    finishAcrossMidnight((call) => store.apply(call, { author: sam }));
    expect(fields(store, "chore:1")).toMatchObject({ done: true, doneOn: "2026-10-16", doneAt: HELD, seenAt: HELD });
    expect(fields(store, "entry:1")).toMatchObject({ day: "2026-10-16", at: HELD });
  });

  it("holds the day for the act alone: the next act reads the clock again", () => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT - 1);
    const store = plainStore();
    finishAcrossMidnight((call) => store.apply(call, { author: sam }));
    vi.setSystemTime(MIDNIGHT + 5);
    store.apply({ name: "finish-chore", args: { id: "chore:1" } }, { author: sam });
    const later = new Date(MIDNIGHT + 5).toISOString();
    expect(fields(store, "chore:1")).toMatchObject({ doneOn: "2026-10-17", doneAt: later, seenAt: later });
    expect(fields(store, "entry:1")).toMatchObject({ day: "2026-10-17", at: later });
  });

  it("lets the instant go when an act is refused: the next act reads the clock again", () => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT - 1);
    const store = plainStore();
    expect(() => store.apply({ name: "finish-chore", args: { id: "chore:nowhere" } }, { author: sam })).toThrow();
    expect(store.heldRulesDay).toBeUndefined();
    vi.setSystemTime(MIDNIGHT + 5);
    store.apply({ name: "finish-chore", args: { id: "chore:1" } }, { author: sam });
    expect(fields(store, "chore:1")).toMatchObject({ doneOn: "2026-10-17", doneAt: new Date(MIDNIGHT + 5).toISOString() });
  });

  it("previews an act as the apply makes it, at the instant the preview began", () => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT - 1);
    const store = plainStore();
    let primitives: readonly Patch[] = [];
    finishAcrossMidnight((call) => (primitives = store.preview(call, undefined, { author: sam }).primitives as never));
    const set = afterOf(primitives);
    expect(set["chore:1"]).toMatchObject({ doneOn: "2026-10-16", doneAt: HELD, seenAt: HELD });
  });
});

describe("a change made at an instant it is handed (ApplyOptions.at)", () => {
  const RUN_AT = Date.parse("2026-10-16T12:00:00.000Z");

  function plainStore() {
    const app = appOf();
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy });
    store.applyPrimitives(SEED as never, { author: { kind: "system" } });
    return store;
  }

  it("stamps its acts and what follows them at that instant, whatever the clock says", () => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT + 60_000);
    const store = plainStore();
    store.applyAll([{ name: "finish-chore", args: { id: "chore:1" } }], { author: sam, at: RUN_AT });
    const at = new Date(RUN_AT).toISOString();
    expect(fields(store, "chore:1")).toMatchObject({ doneOn: "2026-10-16", doneAt: at, seenAt: at });
    expect(fields(store, "entry:1")).toMatchObject({ day: "2026-10-16", at });
  });

  it("keeps each op's own time on the store's clock", () => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT + 60_000);
    const store = plainStore();
    const done = store.applyAll([{ name: "finish-chore", args: { id: "chore:1" } }], { author: sam, at: RUN_AT });
    expect(done.ops[0]?.at).toBe(new Date(MIDNIGHT + 60_000).toISOString());
  });

  it("is previewed at that instant as it is applied", () => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT + 60_000);
    const store = plainStore();
    const preview = store.previewAll([{ name: "finish-chore", args: { id: "chore:1" } }], { author: sam, at: RUN_AT });
    const after = afterOf(preview.primitives as never);
    expect(after["chore:1"]).toMatchObject({ doneOn: "2026-10-16", doneAt: new Date(RUN_AT).toISOString() });
    expect(after["entry:1"]).toMatchObject({ day: "2026-10-16", at: new Date(RUN_AT).toISOString() });
  });

  it("is made at the instant handed through a port's applyAll too", () => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT + 60_000);
    const store = throughPort(memoryPort());
    const done = store.applyAll([{ name: "finish-chore", args: { id: "chore:1" } }], { author: sam, at: RUN_AT });
    expect(done.ok ? "ok" : (done.error as Error).message).toBe("ok");
    const at = new Date(RUN_AT).toISOString();
    expect(fields(store, "chore:1")).toMatchObject({ doneOn: "2026-10-16", doneAt: at, seenAt: at });
    expect(fields(store, "entry:1")).toMatchObject({ day: "2026-10-16", at });
  });

  it("is the instant already held inside a change that holds one: a listener's change is made at the change it hears", () => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT - 1);
    const store = plainStore();
    let heard = false;
    store.subscribe(() => {
      if (heard) return;
      heard = true;
      // The clock turns, and the listener asks for another instant: the change it hears holds its own.
      vi.setSystemTime(MIDNIGHT + 60_000);
      store.applyPrimitives([{ op: "patch-node", id: "chore:1", before: { title: "Water the plants" }, after: { title: "Water the ferns" } }] as never, { author: { kind: "system" }, at: RUN_AT });
    });
    store.apply({ name: "finish-chore", args: { id: "chore:1" } }, { author: sam });
    expect(heard).toBe(true);
    expect(fields(store, "entry:1")).toMatchObject({ title: "Water the ferns", day: "2026-10-16", at: HELD });
  });

  it("keeps a kind that follows a host's own change in step at that instant", () => {
    vi.useFakeTimers();
    vi.setSystemTime(MIDNIGHT + 60_000);
    const store = plainStore();
    store.applyPrimitives([{ op: "patch-node", id: "chore:1", before: { title: "Water the plants" }, after: { title: "Water the ferns" } }] as never, { author: { kind: "system" }, at: RUN_AT });
    expect(fields(store, "entry:1")).toMatchObject({ title: "Water the ferns", day: "2026-10-16", at: new Date(RUN_AT).toISOString() });
  });
});
