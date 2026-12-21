import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bindSchema, createMemoryAdapter, createSchema, defineApp, defineNode, Store, type AnySchema, type PersistenceAdapter, type Principal, type TouchedChange } from "@graview/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { adapterCases } from "../../../core/tests/support/adapter-contract.js";
import { createFileAdapter, openStore } from "../../src/index.js";
import { liveProtocol, type LivePeer, type LiveServerMessage } from "../../src/runtime.js";

/*
 * A SERVED STORE SAVES WHAT A CHANGE TOUCHED (Graview HQ
 * feature:f-live-write-costs-what-it-touches; docs/larger-apps.md, section 7
 * item 3).
 *
 * Every change saved the whole graph again: on an app of a million records,
 * one renamed note was a million rows written. An adapter that can save
 * part of the graph (`saveTouched`) is handed the records and links a change
 * wrote and took out; the whole graph is saved where that cannot be said.
 * A host that holds the store itself is handed the same rows with the ops
 * it makes durable (`flush`).
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), edges: { follows: { to: ["note"] } }, plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const jot = defineMutation("jot", {
  title: "Jot",
  description: "Write a note down.",
  creates: ["note"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "note"), kind: "note", label: args.label });
  },
});
const relabel = defineMutation("relabel", {
  title: "Relabel",
  description: "Say a note again.",
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label });
  },
});
const app = defineApp({ name: "notes", schema, mutations: [jot, relabel], invariants: [] });

const scratches: string[] = [];
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), "graview-touched-"));
  scratches.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of scratches.splice(0)) rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe("the file adapter", () => {
  // Every case the core's adapters owe but the archive's, which this adapter keeps as op format 2 lines and its own tests hold.
  for (const contract of adapterCases(() => createFileAdapter(scratch())).filter((one) => !one.name.includes("into its archive"))) it(contract.name, () => contract.run());

  it("appends a change to touched.jsonl and leaves snapshot.json as it was, until the lines outgrow it", async () => {
    const root = scratch();
    const adapter = createFileAdapter(root);
    const nodes = Array.from({ length: 50 }, (_, at) => ({ id: `n${at}`, kind: "note", label: `Note ${at}` }));
    await adapter.save("notes", { nodes, edges: [] });
    const snapshot = join(root, "notes", "snapshot.json");
    const written = readFileSync(snapshot, "utf8");
    await adapter.saveTouched!("notes", { upserted: [{ id: "n7", kind: "note", label: "Seventh" }], removed: [], linked: [], unlinked: [] });
    expect(readFileSync(snapshot, "utf8")).toBe(written);
    expect(readFileSync(join(root, "notes", "touched.jsonl"), "utf8").trim().split("\n")).toHaveLength(1);
    expect((await adapter.load("notes"))?.nodes[7]).toEqual({ id: "n7", kind: "note", label: "Seventh" });
    // Lines past the snapshot's own size are folded into it, and let go.
    for (let at = 0; at < 60; at++) await adapter.saveTouched!("notes", { upserted: [{ id: `n${at % 50}`, kind: "note", label: `Again ${at}` }], removed: [], linked: [], unlinked: [] });
    expect(existsSync(join(root, "notes", "touched.jsonl")) ? statSync(join(root, "notes", "touched.jsonl")).size : 0).toBeLessThan(statSync(snapshot).size);
    const loaded = await adapter.load("notes");
    expect(loaded?.nodes.map((node) => node["label"])).toEqual(nodes.map((_, at) => (at < 10 ? `Again ${at + 50}` : `Again ${at}`)));
    // Opened again from the folder alone, it reads the same.
    expect(await createFileAdapter(root).load("notes")).toEqual(loaded);
  });

  it("reads the graph a crash left between writing the snapshot and letting the lines go as the snapshot written", async () => {
    const root = scratch();
    const adapter = createFileAdapter(root);
    await adapter.save("notes", { nodes: [{ id: "n1", kind: "note", label: "One" }], edges: [] });
    await adapter.saveTouched!("notes", { upserted: [{ id: "n1", kind: "note", label: "Two" }], removed: [], linked: [], unlinked: [] });
    // As a fold leaves it when it stops after moving the lines aside: they are in the snapshot beside the old one, not yet in place.
    const { renameSync, writeFileSync } = await import("node:fs");
    writeFileSync(join(root, "notes", "snapshot.json.tmp"), JSON.stringify({ nodes: [{ id: "n1", kind: "note", label: "Two" }], edges: [] }));
    renameSync(join(root, "notes", "touched.jsonl"), join(root, "notes", "touched.folding.jsonl"));
    expect(await createFileAdapter(root).load("notes")).toEqual({ nodes: [{ id: "n1", kind: "note", label: "Two" }], edges: [] });
    expect(existsSync(join(root, "notes", "touched.folding.jsonl"))).toBe(false);
  });
});

describe("openStore", () => {
  const counted = () => {
    const adapter = createMemoryAdapter() as PersistenceAdapter<string>;
    const saved = vi.spyOn(adapter, "save");
    const touched = vi.spyOn(adapter, "saveTouched" as never) as unknown as ReturnType<typeof vi.fn>;
    return { adapter, saved, touched };
  };

  it("saves the whole graph once, then each change as the records it touched", async () => {
    const { adapter, saved, touched } = counted();
    const opened = await openStore({ app, adapter });
    for (let at = 0; at < 5; at++) opened.store.apply({ name: "jot", args: { label: `Note ${at}` } });
    await opened.flush();
    const wholes = saved.mock.calls.length;
    opened.store.apply({ name: "relabel", args: { id: opened.store.graph.nodesOfKind("note")[2]!.id, label: "Third, said again" } });
    await opened.flush();
    expect(saved.mock.calls.length).toBe(wholes);
    const last = touched.mock.calls.at(-1)![1] as TouchedChange;
    expect(last.upserted.map((node) => node["label"])).toEqual(["Third, said again"]);
    expect([last.removed, last.linked, last.unlinked]).toEqual([[], [], []]);
    const reopened = await openStore({ app, adapter });
    expect(reopened.store.snapshot()).toEqual(opened.store.snapshot());
  });

  it("saves no change's rows again on top of a whole save that already held it", async () => {
    const { adapter, saved, touched } = counted();
    const opened = await openStore({ app, adapter });
    // Two changes told before the first is written: the whole save made for the first reads the graph after both.
    opened.store.apply({ name: "jot", args: { label: "First" } });
    opened.store.apply({ name: "jot", args: { label: "Second" } });
    await opened.flush();
    expect(saved.mock.calls.at(-1)![1]).toEqual(opened.store.snapshot());
    expect(touched).not.toHaveBeenCalled();
    opened.store.apply({ name: "jot", args: { label: "Third" } });
    await opened.flush();
    expect(touched).toHaveBeenCalledTimes(1);
    expect((await openStore({ app, adapter })).store.snapshot()).toEqual(opened.store.snapshot());
  });

  it("saves the whole graph after a save that failed", async () => {
    const { adapter, saved, touched } = counted();
    const errors: unknown[] = [];
    const opened = await openStore({ app, adapter, onPersistError: (error) => errors.push(error) });
    opened.store.apply({ name: "jot", args: { label: "First" } });
    await opened.flush();
    touched.mockImplementationOnce(async () => {
      throw new Error("the disk is full");
    });
    opened.store.apply({ name: "jot", args: { label: "Second" } });
    await opened.flush();
    expect(errors).toHaveLength(1);
    const wholes = saved.mock.calls.length;
    opened.store.apply({ name: "jot", args: { label: "Third" } });
    await opened.flush();
    expect(saved.mock.calls.length).toBe(wholes + 1);
    expect((await openStore({ app, adapter })).store.snapshot()).toEqual(opened.store.snapshot());
  });

  it("saves the whole graph for an adapter that cannot save part of it", async () => {
    const adapter = createMemoryAdapter() as PersistenceAdapter<string> & { saveTouched?: unknown };
    delete adapter.saveTouched;
    const saved = vi.spyOn(adapter, "save");
    const opened = await openStore({ app, adapter });
    await opened.flush();
    const wholes = saved.mock.calls.length;
    opened.store.apply({ name: "jot", args: { label: "First" } });
    opened.store.apply({ name: "jot", args: { label: "Second" } });
    await opened.flush();
    expect(saved).toHaveBeenCalledTimes(wholes + 2);
  });
});

describe("a host's flush", () => {
  it("is handed the rows the ops it makes durable touched", async () => {
    const store = new Store<AnySchema>({ schema: schema as unknown as AnySchema, mutations: [jot, relabel] as never });
    const handed: TouchedChange[] = [];
    const live = liveProtocol({ store, flush: async (_landed, touched) => void handed.push(touched) });
    const heard: LiveServerMessage[] = [];
    const peer: LivePeer = { ...live.open({ kind: "human", id: "ada", name: "Ada" } as Principal, "web"), send: (text) => void heard.push(JSON.parse(text) as LiveServerMessage) };
    await live.receive(peer, JSON.stringify({ t: "hello", seq: -1 }));
    await live.receive(peer, JSON.stringify({ t: "call", cid: "c1", calls: [{ name: "jot", args: { label: "Cake" } }] }));
    expect(heard.at(-1)).toMatchObject({ t: "ack", cid: "c1" });
    expect(handed.at(-1)!.upserted.map((node) => node["label"])).toEqual(["Cake"]);
    const id = (store.graph.nodesOfKind("note" as never) as readonly { readonly id: string }[])[0]!.id;
    await live.receive(peer, JSON.stringify({ t: "call", cid: "c2", calls: [{ name: "relabel", args: { id, label: "Cake, iced" } }] }));
    expect(handed.at(-1)).toEqual({ upserted: [store.graph.getNode(id)], removed: [], linked: [], unlinked: [] });
  });
});
