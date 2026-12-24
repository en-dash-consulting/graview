import { describe, expect, it } from "vitest";
import { seatMark, Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { memoryPort, openPortStore, type StoragePort } from "@graview/core/storage";

/*
 * MANY RECORDS WITH ONE LABEL (Graview HQ feature:f-port-many-same-slug-ids):
 * an act that makes a record mints its id from the record's label, stepping
 * past every id taken (`task:x`, `task:x-2`, `task:x-3`, …). Through a port,
 * each step was a read past the act's working set, and the act was run again
 * once a step, three times at most: the fourth "x" was refused. The port now
 * reads the ids a mint steps to together, a page of them in one read, so
 * the hundredth "x" is made as in memory, in a read of the port for each
 * sixty-four ids it steps past, and nothing another seat holds under ids that only
 * begin alike adds to it.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const ADMIN: Principal = { kind: "human", id: "seat-admin", roles: ["admin"] };

function app(seen: Record<string, unknown> = { roles: ["admin"], kinds: ["task"] }): GraviewApp<AnySchema> {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Tasks",
    kinds: { task: { noun: "task", plural: "tasks", label: "{title}", fields: { title: { type: "string", required: true } } } },
    acts: { "add-task": { title: "Add a task", creates: "task" }, "remove-task": { title: "Remove", on: "task", removes: true } },
    roles: ["admin", "maker"],
    policy: { grants: [{ roles: ["admin", "maker"], mutations: "*" }], sees: [seen] },
  });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

/** A memory port that counts the calls made of it: a get of many keys or a scan of a range is one. */
function countedPort() {
  const inner = memoryPort();
  const calls = { read: 0 };
  const port: StoragePort = {
    get: (keys) => (calls.read++, inner.get(keys)),
    scan: (range) => (calls.read++, inner.scan(range)),
    batch: (writes, expect) => inner.batch(writes, expect),
    formats: () => inner.formats(),
  };
  return { port, calls };
}

const madeId = (ops: readonly { readonly primitives: readonly { readonly op: string }[] }[]) => (ops[0]!.primitives.find((one) => one.op === "add-node") as unknown as { node: { id: string } }).node.id;

/** Tasks made in memory and through a port, each `as` a seat: the ids each made, and the port's reads for each make, in calls and in rows. */
function makeAll(titles: readonly string[], as: Principal = ADMIN, seen?: Record<string, unknown>) {
  const declared = app(seen);
  const seatMarks = (me: string) => seatMark(me, "the app's own secret");
  const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], ...(declared.policy ? { policy: declared.policy } : {}), now: () => NOW, seatMarks });
  const { port: counted, calls } = countedPort();
  const port = openPortStore<AnySchema>({ port: counted, app: declared, now: () => NOW, seatMarks });
  const inMemory: string[] = [];
  const throughPort: string[] = [];
  const reads: { readonly calls: number; readonly rows: number }[] = [];
  for (const title of titles) {
    inMemory.push(memory.apply({ name: "add-task", args: { title } as never }, { author: as }).minted![0]!);
    const before = { calls: calls.read, rows: port.rows.read };
    const done = port.apply({ name: "add-task", args: { title } }, { author: as });
    if (!done.ok) throw done.error;
    reads.push({ calls: calls.read - before.calls, rows: port.rows.read - before.rows });
    throughPort.push(madeId(done.ops));
  }
  return { inMemory, throughPort, reads };
}

const many = (count: number) => Array.from({ length: count }, () => "x");

describe("many records with one label take the same ids in memory and through a port", () => {
  it("makes ten tasks titled alike through a port as in memory, task:x to task:x-10", () => {
    const { inMemory, throughPort } = makeAll(many(10));
    expect(inMemory).toEqual(["task:x", ...Array.from({ length: 9 }, (_, at) => `task:x-${at + 2}`)]);
    expect(throughPort).toEqual(inMemory);
  });

  it("makes a hundred tasks titled alike through a port as in memory", () => {
    const { inMemory, throughPort } = makeAll(many(100));
    expect(new Set(inMemory).size).toBe(100);
    expect(inMemory.at(-1)).toBe("task:x-100");
    expect(throughPort).toEqual(inMemory);
  });

  it("makes the hundredth task titled alike in a call of the port for each sixty-four ids it steps past, and a row for each", () => {
    const { reads } = makeAll(many(100));
    // Each id stepped past once cost a run of the act again; now the ids under the label's are read together, eight and then sixty-four in one call.
    reads.slice(2).forEach((one, at) => expect(one.calls - reads[1]!.calls).toBe(at + 2 < 8 ? 0 : at + 2 < 72 ? 1 : 2));
    for (let at = 2; at < reads.length; at++) expect(reads[at]!.rows - reads[at - 1]!.rows).toBeLessThanOrEqual(1);
  });

  it("reads no more to make a task because another seat holds ids that only begin alike", () => {
    const shared = { roles: ["admin"], kinds: ["task"] };
    const quiet = makeAll(["x", "x", "x"], ADMIN, shared);
    const crowded = makeAll(["x", "x", ...Array.from({ length: 40 }, (_, at) => `x 2 ray ${at}`), "x"], ADMIN, shared);
    expect(crowded.throughPort.at(-1)).toBe("task:x-3");
    expect(crowded.reads.at(-1)).toEqual(quiet.reads.at(-1));
  });

  it("steps past ids titled with a longer word that begins alike, as memory does", () => {
    const { inMemory, throughPort } = makeAll(["x ray", "x", "x 2", "x", "x", "x-3", "x", "x 10", "x"]);
    expect(inMemory).toEqual(["task:x-ray", "task:x", "task:x-2", "task:x-3", "task:x-4", "task:x-3-2", "task:x-5", "task:x-10", "task:x-6"]);
    expect(throughPort).toEqual(inMemory);
  });

  it("steps past an id taken out and one archived through a port as memory does", () => {
    const declared = app();
    const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], ...(declared.policy ? { policy: declared.policy } : {}), now: () => NOW });
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: declared, now: () => NOW });
    const calls = [...many(3).map((title) => ({ name: "add-task", args: { title } })), { name: "remove-task", args: { id: "task:x-2" } }, { name: "archive-task", args: { id: "task:x-3" } }, ...many(3).map((title) => ({ name: "add-task", args: { title } }))];
    const inMemory = calls.map((call) => memory.apply({ name: call.name, args: call.args as never }, { author: ADMIN }).minted?.[0]);
    const throughPort = calls.map((call) => {
      const done = port.apply(call, { author: ADMIN });
      if (!done.ok) throw done.error;
      return call.name === "add-task" ? madeId(done.ops) : undefined;
    });
    expect(inMemory.slice(-3)).toEqual(["task:x-4", "task:x-5", "task:x-6"]);
    expect(throughPort).toEqual(inMemory);
  });

  it("makes tasks titled alike in one group of acts through a port as one at a time in memory", () => {
    const declared = app();
    const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], ...(declared.policy ? { policy: declared.policy } : {}), now: () => NOW });
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: declared, now: () => NOW });
    const inMemory = many(8).map(() => memory.apply({ name: "add-task", args: { title: "x" } as never }, { author: ADMIN }).minted![0]!);
    const results = port.commit(many(8).map(() => ({ act: { name: "add-task", args: { title: "x" } }, author: ADMIN })));
    expect(results.map((one) => (one.ok ? madeId(one.ops) : one.error))).toEqual(inMemory);
  });

  it("makes many tasks titled alike under a seat's own mark, where it sees only its own, as memory does", () => {
    const maker: Principal = { kind: "human", id: "seat-maker", roles: ["maker"] };
    const { inMemory, throughPort, reads } = makeAll(many(12), maker, { roles: ["maker"], kinds: ["task"], own: true });
    const mark = seatMark("seat-maker", "the app's own secret");
    expect(inMemory.slice(0, 2)).toEqual([`task:x.${mark}`, `task:x.${mark}-2`]);
    expect(throughPort).toEqual(inMemory);
    // Whether the seat sees each of its own is judged a record at a time, but never by running the act again: a step costs the same reads at the twelfth as at the third, and a read more where the next page of ids is read.
    for (let at = 3; at < reads.length; at++) expect(reads[at]!.calls - reads[at - 1]!.calls).toBe(reads[2]!.calls - reads[1]!.calls + (at === 8 ? 1 : 0));
  });
});
