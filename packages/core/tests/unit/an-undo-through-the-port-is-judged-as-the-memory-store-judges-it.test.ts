import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";

/*
 * AN UNDO THROUGH THE PORT IS JUDGED AS THE MEMORY STORE JUDGES IT (Graview
 * HQ feature:f-port-undo). The same acts are applied to a memory store and
 * to a store served through a port, and the same batches taken back from
 * each: the port takes back the same ops, refuses what the memory store
 * refuses in the same words, judged by what the seat may do now, and
 * reaches back as far as core's own undo horizon, which it says the same way.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1), shared: z.boolean(), pinned: z.boolean().optional() }), plural: "Tasks" });
const schema = createSchema([task]);
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label, shared: true } as never);
  },
});
const renameTask = defineMutation("rename-task", {
  title: "Rename a task",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["task"]), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
const hideTask = defineMutation("hide-task", {
  title: "Hide a task",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["shared"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { shared: false } as never);
  },
});
const pinTask = defineMutation("pin-task", {
  title: "Pin a task",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["pinned"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { pinned: true } as never);
  },
});
const mutations = [addTask, renameTask, hideTask, pinTask];
const policy: Policy = {
  grants: [
    { roles: ["member"], mutations: ["add-task", "rename-task"] },
    { roles: ["keeper"], mutations: "*" },
  ],
  sees: [
    { roles: ["member", "viewer"], kinds: ["task"], where: { field: "shared", is: [true] } },
    { roles: ["keeper"], kinds: ["task"] },
  ],
};

const member = (id: string): Principal => ({ kind: "human", id, roles: ["member"] });
const keeper = (id: string): Principal => ({ kind: "human", id, roles: ["keeper"] });
const reader = (id: string): Principal => ({ kind: "human", id, roles: [] });
const viewer = (id: string): Principal => ({ kind: "human", id, roles: ["viewer"] });
const sam = member("user:sam");
const ann = member("user:ann");
const kim = keeper("user:kim");

interface Both {
  readonly memory: Store<AnySchema>;
  readonly port: PortStore<AnySchema>;
  /** The clock both read, moved by the test. */
  readonly clock: { at: number };
  /** An act on both: the batch the memory store kept it in, and the port's the same. */
  act(name: string, args: Record<string, unknown>, author: Principal): string;
  /** An undo on both, answered as each answered: the ops it made, or the refusal's words. */
  undo(batches: string | readonly string[], author: Principal): { readonly memory: unknown; readonly port: unknown };
}

const strip = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

function both(): Both {
  const clock = { at: Date.parse("2026-06-01T09:00:00.000Z") };
  const options = () => {
    let n = 0;
    let batches = 0;
    return { now: () => new Date(clock.at).toISOString(), sightClock: () => clock.at, ids: () => `op${++n}`, batchIds: (kind: "batch" | "undo") => `${kind}:shared:${++batches}`, seatMarks: (me: string) => `m${me.length}` };
  };
  const memory = new Store<AnySchema>({ schema, mutations: mutations as never, policy, ...options() });
  const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: mutations as never, policy }, ...options() });
  return {
    memory,
    port,
    clock,
    act(name, args, author) {
      const made = memory.apply({ name, args } as never, { author });
      const kept = port.apply({ name, args }, { author });
      if (!kept.ok) throw kept.error;
      expect(strip(kept.ops)).toEqual(strip(made.ops));
      return made.batch;
    },
    undo(batches, author) {
      let answered: unknown;
      try {
        answered = { ops: memory.undo(batches, { author }).ops };
      } catch (error) {
        answered = { refused: (error as Error).message };
      }
      const result = port.undo(batches, { author });
      return { memory: strip(answered), port: strip(result.ok ? { ops: result.ops } : { refused: result.error.message }) };
    },
  };
}

const idOf = (stores: Both, batch: string): string => stores.memory.log.all().find((op) => op.batch === batch)!.writes[0]!;

describe("an undo through the port", () => {
  it("takes back the seat's own change, the same ops as the memory store", () => {
    const stores = both();
    const added = stores.act("add-task", { label: "Mend the gate" }, sam);
    const answered = stores.undo(added, sam);
    expect(answered.port).toEqual(answered.memory);
    expect((answered.port as { ops?: unknown[] }).ops).toHaveLength(1);
    expect(stores.port.listPage(sam, { kind: "task", limit: 10 }).items).toEqual([]);
    expect(stores.port.head).toBe(stores.memory.log.length);
  });

  it("lets a member take back somebody else's change they may make now, as the memory store does", () => {
    const stores = both();
    const added = stores.act("add-task", { label: "Mend the gate" }, sam);
    const renamed = stores.act("rename-task", { id: idOf(stores, added), label: "Mend the east gate" }, ann);
    const answered = stores.undo(renamed, sam);
    expect(answered.port).toEqual(answered.memory);
    expect(answered.port).toHaveProperty("ops");
  });

  it("refuses a seat whose role may not make the change, in the memory store's words", () => {
    const stores = both();
    const added = stores.act("add-task", { label: "Mend the gate" }, sam);
    const renamed = stores.act("rename-task", { id: idOf(stores, added), label: "Mend the east gate" }, ann);
    // One who sees the task and may not rename it; one who sees nothing.
    for (const who of [viewer("user:vic"), reader("user:rea")]) {
      const answered = stores.undo(renamed, who);
      expect(answered.port).toEqual(answered.memory);
      expect(answered.port).toHaveProperty("refused");
    }
    expect((stores.undo(renamed, viewer("user:vic")).port as { refused: string }).refused).toMatch(/^Not permitted to undo/);
  });

  it("refuses a change on a record still in sight, made before the seat's role was reduced", () => {
    const stores = both();
    const added = stores.act("add-task", { label: "Mend the gate" }, sam);
    const pinned = stores.act("pin-task", { id: idOf(stores, added) }, kim);
    const answered = stores.undo(pinned, member("user:kim"));
    expect(answered.port).toEqual(answered.memory);
    expect((answered.port as { refused: string }).refused).toMatch(/^Not permitted to undo/);
  });

  it("refuses a change made before the seat's role was reduced, judged by the role it holds now", () => {
    const stores = both();
    const added = stores.act("add-task", { label: "Mend the gate" }, sam);
    const hidden = stores.act("hide-task", { id: idOf(stores, added) }, kim);
    // Kim, now a member: hiding is a keeper's, and the task is no longer in a member's sight.
    const answered = stores.undo(hidden, member("user:kim"));
    expect(answered.port).toEqual(answered.memory);
    expect(answered.port).toHaveProperty("refused");
    // As a keeper still, it is taken back alike.
    const kept = stores.undo(hidden, kim);
    expect(kept.port).toEqual(kept.memory);
    expect(kept.port).toHaveProperty("ops");
  });

  it("refuses a batch touching a record the seat can no longer see, without saying what changed", () => {
    const stores = both();
    const added = stores.act("add-task", { label: "Mend the gate" }, sam);
    const renamed = stores.act("rename-task", { id: idOf(stores, added), label: "Mend the east gate" }, sam);
    stores.act("hide-task", { id: idOf(stores, added) }, kim);
    for (const batch of [renamed, added]) {
      const answered = stores.undo(batch, sam);
      expect(answered.port).toEqual(answered.memory);
      expect(answered.port).toHaveProperty("refused");
      expect(JSON.stringify(answered.port)).not.toContain("Hide a task");
    }
  });

  it("refuses a batch already taken back, or never made, in the memory store's words", () => {
    const stores = both();
    const added = stores.act("add-task", { label: "Mend the gate" }, sam);
    expect(stores.undo(added, sam).port).toHaveProperty("ops");
    for (const batch of [added, "batch:never"]) {
      const answered = stores.undo(batch, sam);
      expect(answered.port).toEqual(answered.memory);
      expect(answered.port).toHaveProperty("refused");
    }
  });

  it("takes back an undo, putting the change back, judged as the change", () => {
    const stores = both();
    const added = stores.act("add-task", { label: "Mend the gate" }, sam);
    const renamed = stores.act("rename-task", { id: idOf(stores, added), label: "Mend the east gate" }, sam);
    const undone = stores.undo(renamed, sam);
    expect(undone.port).toEqual(undone.memory);
    const undoBatch = stores.memory.log.all().at(-1)!.batch;
    for (const who of [reader("user:rea"), ann]) {
      const answered = stores.undo(undoBatch, who);
      expect(answered.port).toEqual(answered.memory);
    }
  });

  it("is refused by a later change that read what it wrote, naming it as the memory store does", () => {
    const stores = both();
    const added = stores.act("add-task", { label: "Mend the gate" }, sam);
    stores.act("rename-task", { id: idOf(stores, added), label: "Mend the east gate" }, ann);
    const answered = stores.undo(added, sam);
    expect(answered.port).toEqual(answered.memory);
    expect(answered.port).toHaveProperty("refused");
  });

  it("reaches back as far as core's own undo horizon, and says it the same way", () => {
    const stores = both();
    const batches: string[] = [];
    // 1,100 changes three hours apart: the last 1,000 ops keep more than the last 90 days.
    for (let at = 0; at < 1_100; at++) {
      batches.push(stores.act("add-task", { label: `Task ${at}` }, sam));
      stores.clock.at += 3 * 3_600_000;
    }
    stores.memory.compact(stores.memory.checkpoint()!);
    expect(stores.memory.log.horizon).toBe(100);
    const behind = stores.undo(batches[40]!, sam);
    expect(behind.port).toEqual(behind.memory);
    expect(JSON.stringify(behind.port)).toContain("undo horizon at op 100");
    const within = stores.undo(batches[600]!, sam);
    expect(within.port).toEqual(within.memory);
    expect(within.port).toHaveProperty("ops");
  });
});
