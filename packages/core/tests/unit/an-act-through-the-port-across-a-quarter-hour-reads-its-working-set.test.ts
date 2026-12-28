// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { compileDocument } from "../../src/check.js";
import { defineMutation, nodeRef, Store, z, type AnySchema, type GraviewApp, type Operation, type Principal } from "../../src/index.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import type { StoragePort } from "../../src/storage/port.js";

/*
 * AN ACT THROUGH THE PORT IS JUDGED ON ONE CLOCK (Graview HQ
 * feature:f-rule-cache-clock-boundary). A store keeps its rules' judgment
 * while what they read stands, and the day they read today() on is part of
 * what it is kept for. That part was the quarter hour, so a write that
 * crossed one, every fifteen minutes, judged every rule over every record
 * again: through a port, the whole app read, and the act refused as reading
 * past its working set. The judgment is kept now for the day each rule
 * reads, and an act is judged on the day it began on; a rule that reads
 * today() still sees the new day once it turns.
 */

afterEach(() => {
  vi.useRealTimers();
});

const sam: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const policy = { grants: [{ roles: ["member"], mutations: "*" as const }] };

const documentOf = (timeZone?: string) => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Chores",
  ...(timeZone ? { brand: { timeZone } } : {}),
  kinds: {
    chore: {
      fields: { title: { type: "string" }, due: { type: "date" }, done: { type: "boolean" }, doneOn: { type: "date" } },
      label: "{title}",
    },
  },
  acts: {
    "finish-chore": { title: "Finish a chore", on: "chore", sets: { done: true, doneOn: "$today" } },
  },
  rules: {
    "not-overdue": { title: "A chore is done by its due day", over: "chore", when: "present(due) && !done", require: "due >= today()" },
  },
});

/** Where the clock is moved to while the act runs: as if the act began just before a turn and finished just after it. */
let during: number | undefined;

const rename = defineMutation("rename-chore", {
  title: "Rename a chore",
  subject: { kinds: ["chore"], arg: "id" },
  input: z.object({ id: nodeRef(["chore"]), title: z.string() }),
  apply(ctx, args) {
    if (during !== undefined) vi.setSystemTime(during);
    ctx.patchNode(args.id, { title: args.title } as never);
  },
});

const appOf = (timeZone?: string): GraviewApp<AnySchema> => {
  const compiled = compileDocument(documentOf(timeZone) as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  // The document's own act, the clock moved as it begins to run: as if the day turned between the store holding its day and the act stamping it.
  const finish = (compiled.app.mutations ?? []).find((one) => one.name === "finish-chore")!;
  const finishing = { ...finish, apply: (ctx: never, args: never) => (during !== undefined && vi.setSystemTime(during), finish.apply(ctx, args)) };
  return { ...compiled.app, mutations: [...(compiled.app.mutations ?? []).filter((one) => one !== finish), finishing, rename] } as GraviewApp<AnySchema>;
};

/** A port that counts the records it is asked for, by `get` and by `scan`. */
const counted = (port: StoragePort) => {
  const reads = { gets: 0, scanned: 0 };
  return {
    reads,
    port: {
      ...port,
      get: (keys: Parameters<StoragePort["get"]>[0]) => ((reads.gets += keys.length), port.get(keys)),
      scan: (range: Parameters<StoragePort["scan"]>[0]) => {
        const all = [...port.scan(range)];
        reads.scanned += all.length;
        return all;
      },
      batch: port.batch.bind(port),
      formats: port.formats.bind(port),
    } satisfies StoragePort,
  };
};

const CHORES = 40;
const DAY = "2026-10-16";

/** An app of many chores, one due on the day, kept through a port that counts its reads; in a zone of its own when given one. */
function seeded(timeZone?: string) {
  const app = appOf();
  const seed = new Store<AnySchema>({ schema: app.schema, mutations: (app.mutations ?? []) as never, ids: (() => { let n = 0; return () => `op${++n}`; })() });
  const primitives = Array.from({ length: CHORES }, (_, at) => ({ op: "add-node", node: { id: `chore:${at}`, kind: "chore", title: `Chore ${at}`, due: at === 0 ? DAY : "2027-01-01", done: false } }));
  const { ops } = seed.applyPrimitives(primitives as never, { author: { kind: "system" } });
  const kept = counted(memoryPort());
  const store = openPortStore<AnySchema>({ port: kept.port, app: { schema: app.schema, mutations: app.mutations as never, invariants: app.invariants as never, policy }, ...(timeZone ? { timeZone } : {}) });
  store.commitOps(ops as readonly Operation[]);
  return { store, reads: kept.reads };
}

const act = (store: ReturnType<typeof seeded>["store"], id: string, title: string) => store.apply({ name: "rename-chore", args: { id, title } }, { author: sam });

describe("an act through the port that crosses a quarter hour", () => {
  it("is made on its working set, reading no more of the port than one that does not", () => {
    vi.useFakeTimers();
    const boundary = Date.parse(`${DAY}T10:15:00.000Z`);

    // Well inside a quarter hour: what an act reads.
    vi.setSystemTime(boundary - 5 * 60_000);
    const calm = seeded();
    during = undefined;
    calm.reads.gets = calm.reads.scanned = 0;
    const steady = act(calm.store, "chore:3", "Water the plants");
    expect(steady.ok).toBe(true);
    const within = { ...calm.reads };

    // Begun a millisecond before the quarter hour and finished past it.
    vi.setSystemTime(boundary - 1);
    const crossing = seeded();
    during = boundary + 1;
    crossing.reads.gets = crossing.reads.scanned = 0;
    try {
      const done = act(crossing.store, "chore:3", "Water the plants");
      expect(done.ok ? "ok" : `${(done.error as Error).name}: ${(done.error as Error).message}`).toBe("ok");
      expect(crossing.reads).toEqual(within);
      expect(within.gets + within.scanned).toBeLessThan(CHORES);
    } finally {
      during = undefined;
    }
  });

  it("is made on its working set when it crosses the day's turn too, judged on the day it began", () => {
    for (const timeZone of [undefined, "UTC"]) {
      vi.useFakeTimers();
      const midnight = Date.parse("2026-10-17T00:00:00.000Z");
      vi.setSystemTime(midnight - 1);
      const crossing = seeded(timeZone);
      during = midnight + 1;
      try {
        const done = act(crossing.store, "chore:3", "Water the plants");
        expect(done.ok ? "ok" : `${(done.error as Error).name}: ${(done.error as Error).message}`).toBe("ok");
      } finally {
        during = undefined;
      }
      // And the next act, begun on the new day, is made on its working set too.
      expect(act(crossing.store, "chore:4", "Feed the cat").ok).toBe(true);
      // And one on the chore due the day before, whose rule the turn breaks, begun just before the next midnight and finished past it.
      vi.setSystemTime(Date.parse("2026-10-18T00:00:00.000Z") - 1);
      during = Date.parse("2026-10-18T00:00:00.000Z") + 1;
      try {
        const due = act(crossing.store, "chore:0", "Water the plants");
        expect(due.ok ? "ok" : `${(due.error as Error).name}: ${(due.error as Error).message}`).toBe("ok");
      } finally {
        during = undefined;
      }
    }
  });
});

describe("an act through the port that stamps $today across the day's turn", () => {
  it.each([["in the app's zone", "UTC"], ["with no zone given", undefined]])("stamps the day it began on, whatever the clock reads by the time it stamps, %s", (_, timeZone) => {
    vi.useFakeTimers();
    const midnight = Date.parse("2026-10-17T00:00:00.000Z");
    vi.setSystemTime(midnight - 1);
    const crossing = seeded(timeZone);
    during = midnight + 1;
    try {
      const done = crossing.store.apply({ name: "finish-chore", args: { id: "chore:3" } }, { author: sam });
      expect(done.ok ? "ok" : `${(done.error as Error).name}: ${(done.error as Error).message}`).toBe("ok");
    } finally {
      during = undefined;
    }
    expect((crossing.store.node("chore:3") as { doneOn?: string } | undefined)?.doneOn).toBe("2026-10-16");
    // And the next act, begun on the new day, stamps the new day.
    expect(crossing.store.apply({ name: "finish-chore", args: { id: "chore:4" } }, { author: sam }).ok).toBe(true);
    expect((crossing.store.node("chore:4") as { doneOn?: string } | undefined)?.doneOn).toBe("2026-10-17");
  });

  it("stamps the day the app's own clock says, where it was given one", () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-10-17T00:00:00.000Z") - 1);
    const app = appOf();
    const pinned = compileDocument(documentOf() as never, { today: () => "2001-02-03" });
    if (!pinned.ok) throw new Error("no app");
    const kept = memoryPort();
    const store = openPortStore<AnySchema>({ port: kept, app: { schema: app.schema, mutations: pinned.app.mutations as never, policy } });
    const seed = new Store<AnySchema>({ schema: app.schema });
    store.commitOps(seed.applyPrimitives([{ op: "add-node", node: { id: "chore:1", kind: "chore", title: "Sweep", done: false } }] as never, { author: { kind: "system" } }).ops as readonly Operation[]);
    expect(store.apply({ name: "finish-chore", args: { id: "chore:1" } }, { author: sam }).ok).toBe(true);
    expect((store.node("chore:1") as { doneOn?: string } | undefined)?.doneOn).toBe("2001-02-03");
  });
});

describe("a rule that reads today()", () => {
  const storeOn = () => {
    const app = appOf();
    return new Store<AnySchema>({
      schema: app.schema,
      mutations: (app.mutations ?? []) as never,
      invariants: (app.invariants ?? []) as never,
      snapshot: { nodes: [{ id: "chore:water", kind: "chore", title: "Water the plants", due: DAY, done: false }], edges: [] } as never,
    });
  };
  const overdue = (store: Store<AnySchema>) => store.violations().map((one) => one.invariant);

  it("is kept across a quarter hour within the day, and judged again once the day turns", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${DAY}T23:40:00.000Z`));
    const store = storeOn();
    expect(overdue(store)).toEqual([]);
    const kept = store.kept;
    expect(kept).toBeDefined();
    // A quarter hour later, the same day: the judgment kept is the one answered.
    vi.setSystemTime(new Date(`${DAY}T23:50:00.000Z`));
    expect(overdue(store)).toEqual([]);
    expect(store.kept).toBe(kept);
    // Past midnight: the chore due yesterday is overdue.
    vi.setSystemTime(new Date("2026-10-17T00:00:01.000Z"));
    expect(overdue(store)).toEqual(["not-overdue"]);
  });

  it("sees the new day once it turns in its document's zone, where the store is given none", () => {
    vi.useFakeTimers();
    const app = appOf("America/New_York");
    // New York's midnight is 04:00 UTC in October: at 03:50 it is still Oct 16 there, and Oct 17 in UTC.
    vi.setSystemTime(new Date("2026-10-17T03:50:00.000Z"));
    const store = new Store<AnySchema>({
      schema: app.schema,
      invariants: (app.invariants ?? []) as never,
      snapshot: { nodes: [{ id: "chore:water", kind: "chore", title: "Water the plants", due: DAY, done: false }], edges: [] } as never,
    });
    expect(overdue(store)).toEqual([]);
    vi.setSystemTime(new Date("2026-10-17T04:00:01.000Z"));
    expect(overdue(store)).toEqual(["not-overdue"]);
  });
});
