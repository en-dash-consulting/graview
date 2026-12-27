import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { formatKey } from "../../src/storage/port.js";
import { encodeNumber } from "../../src/storage/key.js";
import { openPortStore, ReadsPastItsWorkingSet, type PortStore } from "../../src/storage/port-store.js";
import { memoryPort } from "../../src/storage/memory.js";
import type { StoragePort } from "../../src/storage/port.js";

/*
 * AN ACT THROUGH THE PORT IS ANSWERED AS IN MEMORY AT THE EDGES (Graview HQ
 * feature:f-port-acts-match-memory-at-the-edges). Each claim acts alike on a
 * store in memory and on one served through a port, seeded alike, and finds
 * the same answer: a link given an id another link holds, a link taken out
 * by its own id, a record holding the seat's own words, and an act or undo
 * that needs more than one act may read, refused in words that name how much
 * that is.
 */

const task = defineNode("task", { fields: z.object({ label: z.string() }), edges: { after: { to: ["task"], cardinality: "many" } }, plural: "Tasks" });
const secret = defineNode("secret", { fields: z.object({ label: z.string() }), plural: "Secrets" });
const sam: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const policy = { grants: [{ roles: ["member"], mutations: "*" as const }], sees: [{ roles: ["member"], kinds: ["task"] }] };

const chain = defineMutation("chain", {
  title: "Put one task after another",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), after: nodeRef(["task"]), linkId: z.string() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "after", from: args.id, to: args.after, id: args.linkId } as never);
  },
});
const unchain = defineMutation("unchain", {
  title: "Take a link out by its own id",
  input: z.object({ linkId: z.string() }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: "after", from: "", to: "", id: args.linkId } as never);
  },
});
const rename = defineMutation("rename", {
  title: "Rename a task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), label: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
const drop = defineMutation("drop", {
  title: "Take a task out",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
const count = defineMutation("count-after", {
  title: "Count what follows the task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: `${ctx.graph.out(args.id, "after").length}` } as never);
  },
});
const MUTATIONS = [chain, unchain, rename, drop, count];

const node = (id: string, kind = "task", label = id) => ({ op: "add-node", node: { id, kind, label } });
const link = (from: string, to: string, id?: string) => ({ op: "add-edge", edge: { kind: "after", from, to, ...(id ? { id } : {}) } });

const options = () => {
  let n = 0;
  let batches = 0;
  return { now: () => "2026-06-01T09:00:00.000Z", ids: () => `op${++n}`, batchIds: (kind: "batch" | "undo") => `${kind}:${++batches}` };
};

interface Both {
  readonly memory: Store<AnySchema>;
  readonly port: PortStore<AnySchema>;
  readonly kept: StoragePort;
  /** One act on both: what each came to, "ok" and the ops it made, or the refusal's name and words; and the batch each kept it in. */
  act(name: string, args: Record<string, unknown>): { readonly memory: string; readonly port: string; readonly batches: { readonly memory?: string; readonly port?: string } };
  undo(batches: { readonly memory?: string; readonly port?: string }): { readonly memory: string; readonly port: string };
}

const said = (error: unknown): string => `${(error as Error).name}: ${(error as Error).message}`;
/** A value as JSON with every object's keys in order: two stores may write a record's fields in another order. */
const sorted = (value: unknown): unknown => (Array.isArray(value) ? value.map(sorted) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, one]) => [key, sorted(one)])) : value);
const opsOf = (ops: readonly Operation[]): string => `ok ${JSON.stringify(sorted(JSON.parse(JSON.stringify(ops)).map((op: Operation) => op.primitives)))}`;

/** One app in memory and through a port, seeded alike with `primitives` by the system. */
function both(primitives: readonly unknown[], open: { readonly actBytes?: number } = {}): Both {
  const schema = createSchema([task, secret]);
  const memory = new Store<AnySchema>({ schema, mutations: MUTATIONS as never, policy, ...options() });
  const { ops } = memory.applyPrimitives(primitives as never, { author: { kind: "system" } });
  const kept = memoryPort();
  const port = openPortStore<AnySchema>({ port: kept, app: { schema, mutations: MUTATIONS as never, policy }, ...options(), ...open });
  port.commitOps(ops as readonly Operation[]);
  return {
    memory,
    port,
    kept,
    act(name, args) {
      let inMemory: string;
      let batch: string | undefined;
      try {
        const made = memory.apply({ name, args } as never, { author: sam });
        inMemory = opsOf(made.ops);
        batch = made.batch;
      } catch (error) {
        inMemory = said(error);
      }
      const done = port.apply({ name, args }, { author: sam });
      return { memory: inMemory, port: done.ok ? opsOf(done.ops) : said(done.error), batches: { memory: batch, port: done.ok ? done.ops[0]?.batch : undefined } };
    },
    undo(batches) {
      let inMemory: string;
      try {
        inMemory = opsOf(memory.undo(batches.memory!, { author: sam }).ops);
      } catch (error) {
        inMemory = said(error);
      }
      const done = port.undo(batches.port!, { author: sam });
      return { memory: inMemory, port: done.ok ? opsOf(done.ops) : said(done.error) };
    },
  };
}

describe("a link that carries its own id, through the port", () => {
  it("is refused where another link far from the act holds the id, in the memory store's words", () => {
    const stores = both([node("a"), node("b"), node("c"), node("d"), link("c", "d", "shift-1")]);
    const answered = stores.act("chain", { id: "a", after: "b", linkId: "shift-1" });
    expect(answered.port).toBe(answered.memory);
    expect(answered.port).toMatch(/Link id "shift-1" is already taken/);
    expect(stores.port.edges("a", "out", "after")).toEqual([]);
  });

  it("is made where no link holds the id, and its id is then taken", () => {
    const stores = both([node("a"), node("b"), node("c")]);
    const made = stores.act("chain", { id: "a", after: "b", linkId: "shift-2" });
    expect(made.port).toBe(made.memory);
    const again = stores.act("chain", { id: "c", after: "b", linkId: "shift-2" });
    expect(again.port).toBe(again.memory);
    expect(again.port).toMatch(/already taken/);
  });

  it("is taken out by its own id alone, as in memory, and its id is free again", () => {
    const stores = both([node("a"), node("b"), node("c"), link("a", "b", "shift-3")]);
    const removed = stores.act("unchain", { linkId: "shift-3" });
    expect(removed.port).toBe(removed.memory);
    expect(removed.port).toMatch(/^ok .*remove-edge/);
    expect(stores.port.edges("a", "out", "after")).toEqual([]);
    const reused = stores.act("chain", { id: "c", after: "b", linkId: "shift-3" });
    expect(reused.port).toBe(reused.memory);
    expect(reused.port).toMatch(/^ok/);
  });

  it("is judged among the links an act reads on a port whose links were kept before ids were, which still opens", () => {
    const stores = both([node("a"), node("b")]);
    stores.kept.batch([{ put: formatKey("E"), value: encodeNumber(3) }]);
    const reopened = openPortStore<AnySchema>({ port: stores.kept, app: { schema: createSchema([task, secret]), mutations: MUTATIONS as never, policy }, ...options() });
    expect(reopened.keepsLinkIds()).toBe(false);
    expect(reopened.apply({ name: "chain", args: { id: "a", after: "b", linkId: "shift-4" } }, { author: sam }).ok).toBe(true);
  });
});

describe("a record holding the seat's own words, through the port", () => {
  // `h` is a record the seat may not see; `nobody` is an id no record holds.
  const seeded = () => both([node("a"), node("h", "secret")]);

  it("is acted on as in memory, and as one holding an id nobody holds", () => {
    for (const named of ["h", "nobody"]) {
      const stores = seeded();
      expect(stores.act("rename", { id: "a", label: named }).port).toMatch(/^ok/);
      const again = stores.act("rename", { id: "a", label: "again" });
      expect(again.port).toBe(again.memory);
      expect(again.port).toMatch(/^ok/);
    }
  });

  it("is acted on as in memory once an undo puts the seat's words back", () => {
    for (const named of ["h", "nobody"]) {
      const stores = seeded();
      stores.act("rename", { id: "a", label: named });
      const { batches } = stores.act("rename", { id: "a", label: "plain" });
      const undone = stores.undo(batches);
      expect(undone.port).toBe(undone.memory);
      const again = stores.act("rename", { id: "a", label: "again" });
      expect(again.port).toBe(again.memory);
      expect(again.port).toMatch(/^ok/);
    }
  });

  it("is acted on as in memory once an undo brings the record back", () => {
    for (const named of ["h", "nobody"]) {
      const stores = seeded();
      stores.act("rename", { id: "a", label: named });
      const { batches } = stores.act("drop", { id: "a" });
      const undone = stores.undo(batches);
      expect(undone.port).toBe(undone.memory);
      const again = stores.act("rename", { id: "a", label: "again" });
      expect(again.port).toBe(again.memory);
      expect(again.port).toMatch(/^ok/);
    }
  });

  it("is refused alike in memory and through the port where someone else wrote the words", () => {
    const stores = both([node("a", "task", "h"), node("h", "secret")]);
    const answered = stores.act("rename", { id: "a", label: "again" });
    expect(answered.port).toBe(answered.memory);
    expect(answered.port).toMatch(/^MissingRecordError/);
  });
});

describe("an act or an undo that reads more than one act may, through the port", () => {
  const many = [node("a"), ...Array.from({ length: 600 }, (_, n) => [node(`f${n}`, "task", "f".repeat(4000)), link("a", `f${n}`)]).flat()];

  it("runs in memory, and through the port is refused in words that name the most one act may read and how a host raises it", () => {
    const stores = both(many, { actBytes: 100_000 });
    const answered = stores.act("count-after", { id: "a" });
    expect(answered.memory).toMatch(/^ok/);
    expect(answered.port).toBe("ReadsPastItsWorkingSet: “count-after” reads more of the app than the 98 KB one act may read; it was refused and nothing changed. The host serving the app can raise that (actBytes).");
    const done = stores.port.apply({ name: "count-after", args: { id: "a" } }, { author: sam });
    expect(!done.ok && done.error instanceof ReadsPastItsWorkingSet && done.error.actBytes).toBe(100_000);
  });

  it("is run through the port once the host raises what one act may read", () => {
    const stores = both(many, { actBytes: 100_000 });
    const raised = openPortStore<AnySchema>({ port: stores.kept, app: { schema: createSchema([task, secret]), mutations: MUTATIONS as never, policy }, ...options(), actBytes: 8 * 1024 * 1024 });
    expect(raised.apply({ name: "count-after", args: { id: "a" } }, { author: sam }).ok).toBe(true);
  });

  it("refuses an undo in the same words, where memory takes it back", () => {
    // A link between two records each linked to many that take many bytes: taking it back reads one side's links whole.
    const busy = [node("a"), node("b"), ...Array.from({ length: 300 }, (_, n) => [node(`f${n}`, "task", "f".repeat(4000)), link("a", `f${n}`), node(`g${n}`, "task", "g".repeat(4000)), link(`g${n}`, "b")]).flat()];
    const stores = both(busy);
    const { batches } = stores.act("chain", { id: "a", after: "b", linkId: "shift-9" });
    const small = openPortStore<AnySchema>({ port: stores.kept, app: { schema: createSchema([task, secret]), mutations: MUTATIONS as never, policy }, ...options(), actBytes: 100_000 });
    const done = small.undo(batches.port!, { author: sam });
    expect(stores.memory.undo(batches.memory!, { author: sam }).ops.length).toBeGreaterThan(0);
    expect(done.ok ? "ok" : said(done.error)).toBe("ReadsPastItsWorkingSet: “undo” reads more of the app than the 98 KB one act may read; it was refused and nothing changed. The host serving the app can raise that (actBytes).");
  });
});
