import { afterEach, describe, expect, it, vi } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { encodeKey, encodeNumber } from "../../src/storage/key.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import type { HistoryReset } from "../../src/storage/history-kept.js";
import { fillFromCheckpoint } from "../../src/storage/fill.js";
import { trimLog } from "../../src/storage/trim.js";

/*
 * A PORT TELLS ITS HOST WHEN IT BEGINS ITS HISTORY AFRESH. A change that finds
 * the moments the port keeps not whole at the head (a head an older or a
 * later build wrote without them) begins them again from itself, which loses
 * the history before it to the port's pages. That is said to the host
 * (`onHistoryReset`), or warned where it gave nothing; and nothing else is: a
 * fresh port, a fill, a trim and an ordinary change say nothing.
 */

const installation = declareInstallation({ roles: ["keeper"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
const policy = installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }] });
const app = defineApp({ name: "household", schema, mutations: [addTask, ...installation.mutations] as never, policy });
const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const NOW = "2026-12-31T10:00:00.000Z";

function world(onHistoryReset?: (said: HistoryReset) => void) {
  let n = 0;
  const memory = new Store<AnySchema>({ schema, mutations: app.mutations as never, policy, now: () => NOW, ids: () => `op${++n}` });
  const port = memoryPort();
  const store: PortStore<AnySchema> = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, ...(onHistoryReset ? { onHistoryReset } : {}) });
  const add = (label: string) => store.commitOps(memory.apply({ name: "add-task", args: { label } } as never, { author: keeper }).ops as Operation[]);
  // As a build that keeps no moments leaves the port: the head moved on, the moments not with it.
  const leftBehind = () => port.batch([{ put: encodeKey(["meta", "history-at"]), value: encodeNumber(store.head - 1) }]);
  return { memory, port, store, add, leftBehind };
}

afterEach(() => vi.restoreAllMocks());

describe("a port tells its host when it begins its history afresh", () => {
  it("says where history began and where it begins now when a change finds the head written by a build that keeps no moments", () => {
    const said: HistoryReset[] = [];
    const { store, add, leftBehind } = world((one) => said.push(one));
    for (const label of ["One", "Two", "Three"]) add(label);
    leftBehind();
    const restart = store.head;
    add("Four");
    expect(said).toEqual([{ fromSeq: 0, toSeq: restart, reason: "not-whole-at-head" }]);
    add("Five");
    expect(said).toHaveLength(1);
  });

  it("says it of a head whose marker an older build never wrote", () => {
    const said: HistoryReset[] = [];
    const { port, store, add } = world((one) => said.push(one));
    add("One");
    add("Two");
    port.batch([{ delete: encodeKey(["meta", "history-at"]) }]);
    const restart = store.head;
    store.apply({ name: "add-task", args: { label: "Three" } }, { author: keeper });
    expect(said).toEqual([{ fromSeq: 0, toSeq: restart, reason: "not-whole-at-head" }]);
  });

  it("says nothing of a fresh port, of ordinary changes, or of a trim", () => {
    const told = vi.fn();
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { store, add } = world(told);
    for (const label of ["One", "Two", "Three", "Four"]) add(label);
    store.apply({ name: "add-task", args: { label: "Five" } }, { author: keeper });
    trimLog(store, { below: store.head - 1, archived: store.head - 1 });
    store.apply({ name: "add-task", args: { label: "Six" } }, { author: keeper });
    expect(told).not.toHaveBeenCalled();
    expect(warned).not.toHaveBeenCalled();
  });

  it("says nothing of a port filled from a checkpoint, or of the changes after it", () => {
    const told = vi.fn();
    const { memory } = world();
    for (const label of ["One", "Two", "Three"]) memory.apply({ name: "add-task", args: { label } } as never, { author: keeper });
    const checkpoint = memory.checkpoint({ seq: memory.log.length, keepOps: 0, keepDays: 0 } as never)!;
    const port = memoryPort();
    const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, onHistoryReset: told });
    while (!fillFromCheckpoint(store, { checkpoint }).done);
    const filled = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, onHistoryReset: told });
    filled.apply({ name: "add-task", args: { label: "After" } }, { author: keeper });
    expect(told).not.toHaveBeenCalled();
  });

  it("writes the change whatever the host's callback throws", () => {
    const failed = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { store, add, leftBehind } = world(() => {
      throw new Error("the host's own fault");
    });
    add("One");
    leftBehind();
    const head = store.head;
    expect(() => add("Two")).not.toThrow();
    expect(store.head).toBe(head + 1);
    expect(failed).toHaveBeenCalled();
  });

  it("warns where the host gave no callback", () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { store, add, leftBehind } = world();
    add("One");
    add("Two");
    leftBehind();
    const restart = store.head;
    add("Three");
    expect(warned).toHaveBeenCalledTimes(1);
    expect(warned).toHaveBeenCalledWith("history depth reset by an older Graview", { fromSeq: 0, toSeq: restart });
  });
});
