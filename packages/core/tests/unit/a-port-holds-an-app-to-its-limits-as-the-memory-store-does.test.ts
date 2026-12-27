import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import { LimitError, limitsUsage, type AppLimitsTier } from "../../src/limits.js";
import { encodeNumber } from "../../src/storage/key.js";
import { memoryPort } from "../../src/storage/memory.js";
import { formatKey, keptHead, type StoragePort } from "../../src/storage/port.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";

/*
 * A PORT HOLDS AN APP TO ITS LIMITS AS THE MEMORY STORE DOES (Graview HQ
 * feature:f-port-holds-app-limits). The same acts are applied to a memory
 * store and to a store served through a port, each handed the same tier:
 * a change over `perOp`, or one that takes the app past `records` or
 * `graphBytes`, is refused whole with a `LimitError` in the same words, and
 * what the app holds against its limits is said alike, read through the
 * port from the totals it keeps (N, format 2) rather than the whole app.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1), note: z.string().optional() }), edges: { after: { to: ["task"], cardinality: "many" } }, plural: "Tasks" });
const schema = createSchema([task]);
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
const addTasks = defineMutation("add-tasks", {
  title: "Add tasks",
  creates: ["task"],
  input: z.object({ labels: z.array(z.string().min(1)) }),
  apply(ctx, args) {
    for (const label of args.labels) ctx.addNode({ id: ctx.freshId(label, "task"), kind: "task", label } as never);
  },
});
const noteTask = defineMutation("note-task", {
  title: "Note a task",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["note"],
  input: z.object({ id: nodeRef(["task"]), note: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { note: args.note } as never);
  },
});
const chain = defineMutation("chain-tasks", {
  title: "Put one task after another",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), after: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "after", from: args.id, to: args.after } as never);
  },
});
const removeTask = defineMutation("remove-task", {
  title: "Remove a task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
const mutations = [addTask, addTasks, noteTask, chain, removeTask];
const policy: Policy = { grants: [{ roles: ["member"], mutations: "*" }], sees: [{ roles: ["member"], kinds: ["task"] }] };
const sam: Principal = { kind: "human", id: "user:sam", roles: ["member"] };

interface Both {
  readonly memory: Store<AnySchema>;
  readonly port: PortStore<AnySchema>;
  readonly kept: StoragePort;
  /** An act on both: "ok", or the refusal's name and words; the two must answer alike. */
  act(name: string, args: Record<string, unknown>): string;
}

const options = () => {
  let n = 0;
  let batches = 0;
  return { now: () => "2026-06-01T09:00:00.000Z", ids: () => `op${++n}`, batchIds: (kind: "batch" | "undo") => `${kind}:${++batches}` };
};

function both(limits?: AppLimitsTier): Both {
  const memory = new Store<AnySchema>({ schema, mutations: mutations as never, policy, ...options(), ...(limits ? { limits } : {}) });
  const kept = memoryPort();
  const port = openPortStore<AnySchema>({ port: kept, app: { schema, mutations: mutations as never, policy }, ...options(), ...(limits ? { limits } : {}) });
  const said = (run: () => void): string => {
    try {
      run();
      return "ok";
    } catch (error) {
      return `${(error as Error).name}: ${(error as Error).message}`;
    }
  };
  return {
    memory,
    port,
    kept,
    act(name, args) {
      const inMemory = said(() => memory.apply({ name, args } as never, { author: sam }));
      const throughPort = said(() => {
        const done = port.apply({ name, args }, { author: sam });
        if (!done.ok) throw done.error;
      });
      expect(throughPort).toBe(inMemory);
      return throughPort;
    },
  };
}

const usageOf = (stores: Both) => {
  const { records, graphBytes, tailBytes, limits, held } = limitsUsage(stores.memory as never);
  const port = stores.port.limitsUsage();
  return { memory: { records, graphBytes, tailBytes, limits, held }, port: { records: port.records, graphBytes: port.graphBytes, tailBytes: port.tailBytes, limits: port.limits, held: port.held } };
};

const ids = (stores: Both): string[] => stores.memory.graph.nodesOfKind("task" as never).map((node) => (node as unknown as { id: string }).id);

describe("what a port app holds against its limits", () => {
  it("is said from the port's totals as the memory store says it, through adds, notes, links and removals", () => {
    const stores = both();
    stores.act("add-tasks", { labels: ["Mend the gate", "Paint the shed", "Sweep the yard ✨"] });
    const [gate, shed, yard] = ids(stores);
    stores.act("note-task", { id: gate, note: "Bring the long ladder and the blue paint" });
    stores.act("chain-tasks", { id: shed, after: gate });
    stores.act("chain-tasks", { id: yard, after: shed });
    stores.act("note-task", { id: gate, note: "Short" });
    stores.act("remove-task", { id: shed });
    const usage = usageOf(stores);
    expect(usage.port).toEqual(usage.memory);
    expect(usage.port.records).toBe(2);
    expect(usage.port.held).toBe(false);
    expect(stores.port.limitsUsage().tailOps).toBe(stores.memory.log.length);
  });

  it("reads one key of the port, never the records", () => {
    const stores = both();
    stores.act("add-tasks", { labels: Array.from({ length: 40 }, (_, n) => `Task ${n}`) });
    const before = stores.port.rows.read;
    stores.port.limitsUsage();
    // The totals, and the formats that say the port keeps them.
    expect(stores.port.rows.read - before).toBeLessThanOrEqual(1 + Object.keys(stores.port.formats()).length);
  });
});

describe("a port app held to its limits", () => {
  it("refuses whole, in the memory store's words, an act that would take it past its records, and keeps one that takes records out", () => {
    const stores = both({ records: 3 });
    expect(stores.act("add-tasks", { labels: ["One", "Two"] })).toBe("ok");
    const head = stores.port.head;
    const refused = stores.act("add-tasks", { labels: ["Three", "Four"] });
    expect(refused).toMatch(/^LimitError: This app may hold 3 records, and this change would make it 4\. Nothing was changed\./);
    expect(stores.port.head).toBe(head);
    expect(stores.port.limitsUsage().records).toBe(2);
    expect(stores.act("add-task", { label: "Three" })).toBe("ok");
    expect(stores.act("add-task", { label: "Four" })).toMatch(/^LimitError/);
    expect(stores.act("remove-task", { id: ids(stores)[0] })).toBe("ok");
    expect(usageOf(stores).port).toEqual(usageOf(stores).memory);
  });

  it("keeps a change that takes it no further past a limit lowered under what it holds", () => {
    const stores = both();
    stores.act("add-tasks", { labels: ["One", "Two", "Three"] });
    const lowered = openPortStore<AnySchema>({ port: stores.kept, app: { schema, mutations: mutations as never, policy }, ...options(), limits: { records: 1 } });
    const [one] = ids(stores);
    expect(lowered.apply({ name: "note-task", args: { id: one, note: "still kept" } }, { author: sam }).ok).toBe(true);
    expect(lowered.apply({ name: "remove-task", args: { id: one } }, { author: sam }).ok).toBe(true);
    const added = lowered.apply({ name: "add-task", args: { label: "Four" } }, { author: sam });
    expect(!added.ok && added.error).toBeInstanceOf(LimitError);
  });

  it("refuses an act that would take its records and links past their bytes, and keeps one that makes them smaller", () => {
    const probe = both();
    probe.act("add-task", { label: "Mend the gate" });
    const graphBytes = probe.port.limitsUsage().graphBytes + 40;
    const stores = both({ graphBytes });
    stores.act("add-task", { label: "Mend the gate" });
    const [gate] = ids(stores);
    const refused = stores.act("note-task", { id: gate, note: "x".repeat(200) });
    expect(refused).toMatch(/^LimitError: This app's records may take /);
    expect(stores.act("note-task", { id: gate, note: "short" })).toBe("ok");
    expect(stores.act("note-task", { id: gate, note: "x".repeat(200) })).toMatch(/^LimitError/);
    expect(usageOf(stores).port).toEqual(usageOf(stores).memory);
  });

  it("refuses an op that makes more changes, or takes more bytes, than one op may", () => {
    const many = both({ perOp: { primitives: 3 } });
    expect(many.act("add-tasks", { labels: ["One", "Two", "Three", "Four"] })).toMatch(/^LimitError: One change may make 3 changes to records and links, and this one makes 4\./);
    expect(many.act("add-tasks", { labels: ["One", "Two", "Three"] })).toBe("ok");
    const large = both({ perOp: { bytes: 400 } });
    expect(large.act("add-task", { label: "x".repeat(500) })).toMatch(/^LimitError: One change may be 400 bytes/);
    expect(large.port.head).toBe(0);
  });

  it("refuses only the act over its limit in a group, and keeps nothing of it", () => {
    const { port } = both({ records: 2 });
    const asked = ["One", "Two", "Three"].map((label) => ({ act: { name: "add-task", args: { label } }, author: sam }));
    const results = port.commit(asked);
    expect(results.map((one) => one.ok)).toEqual([true, true, false]);
    expect(!results[2]!.ok && results[2]!.error).toBeInstanceOf(LimitError);
    expect(port.limitsUsage().records).toBe(2);
    expect(port.listPage(sam, { kind: "task", limit: 10 }).items.map((node) => (node as unknown as { label: string }).label)).toEqual(["One", "Two"]);
    // A refused act wrote nothing the next group reads.
    expect(port.apply({ name: "add-task", args: { label: "Three" } }, { author: sam }).ok).toBe(false);
  });

  it("holds an undo to its limits, as the memory store does", () => {
    const stores = both({ records: 2 });
    stores.act("add-tasks", { labels: ["One", "Two"] });
    const [one] = ids(stores);
    stores.act("remove-task", { id: one });
    stores.act("add-task", { label: "Three" });
    const removal = stores.memory.log.all().at(-2)!.batch;
    let inMemory = "ok";
    try {
      stores.memory.undo(removal, { author: sam });
    } catch (error) {
      inMemory = `${(error as Error).name}: ${(error as Error).message}`;
    }
    const done = stores.port.undo(removal, { author: sam });
    expect(done.ok ? "ok" : `${done.error.name}: ${done.error.message}`).toBe(inMemory);
    expect(inMemory).toMatch(/^LimitError/);
  });
});

describe("a port written before it kept the app's totals", () => {
  const older = (): StoragePort => {
    const stores = both();
    stores.act("add-task", { label: "One" });
    stores.kept.batch([{ put: formatKey("N"), value: encodeNumber(1) }], { head: keptHead(stores.kept) });
    return stores.kept;
  };

  it("opens and acts as before without limits", () => {
    const port = openPortStore<AnySchema>({ port: older(), app: { schema, mutations: mutations as never, policy }, ...options() });
    expect(port.apply({ name: "add-task", args: { label: "Two" } }, { author: sam }).ok).toBe(true);
    expect(() => port.limitsUsage()).toThrow(/build the port again from the app's log/);
  });

  it("is refused limits until it is built again from its log", () => {
    expect(() => openPortStore<AnySchema>({ port: older(), app: { schema, mutations: mutations as never, policy }, ...options(), limits: { records: 10 } })).toThrow(/build the port again from the app's log to hold it to limits/);
  });
});
