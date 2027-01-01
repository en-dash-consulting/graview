import { describe, expect, it } from "vitest";
import "@graview/core/field-sight";
import { NotUniqueError, Store, type AnySchema, type GraviewApp, type Operation, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { memoryPort, openPortStore, PortPartNotLoaded, type PortPart, type PortStore } from "@graview/core/storage";
import { arrangedLists } from "@graview/core/storage/arranged";
import { uniqueWithin } from "@graview/core/storage/unique-within";
import { portWindows } from "@graview/core/storage/windows";
import { largeAppDocument, largeAppLog } from "../scripts/lib/large-app.mjs";
import { NOW, seats, TODAY } from "./large-apps/oracle.js";

/**
 * A PORT STORE WITHOUT A PART REFUSES WHAT ONLY THAT PART JUDGES (Graview HQ
 * feature:f-port-store-serving-under-half). Lists in their declared
 * arrangement and values held unique within a seat's sight or a relation
 * are parts a host hands `openPortStore` (`parts`), each from an entry of
 * its own. A store opened without one fails closed: every act such a value
 * judges is refused (`PortPartNotLoaded`), never let through unjudged, and
 * a list asked in its declared arrangement is refused rather than served in
 * rank order. With the parts, every seat's acts are answered as the memory
 * store answers them; and what no part judges is answered alike with the
 * parts and without, for every seat.
 */

const SEATS = seats();
const SEAT_NAMES = ["admin", "staffA", "staffB", "agentA", "guest", "reader"] as const;
const PARTS: readonly PortPart[] = [arrangedLists, uniqueWithin];

function appWithin(): GraviewApp<AnySchema> {
  const doc = largeAppDocument() as any;
  doc.kinds.task.fields.title.unique = { within: "sight" };
  doc.kinds.project.fields.title.unique = { within: "team" };
  doc.acts["rename-project"] = { title: "Rename a project", on: "project", writes: ["title"] };
  doc.policy.grants.push({ roles: ["guest", "staff", "reader"], mutations: ["rename-project", "rename-task"] });
  doc.views = { items: [{ id: "tasks", of: "task", draws: "list", options: { sort: { by: "title" }, group: "status" } }] };
  const compiled = compileDocument(doc);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

const options = () => {
  let n = 1e6;
  let b = 0;
  return { now: () => NOW, sightClock: () => Date.parse(NOW), ids: () => `op${++n}`, batchIds: (kind: "batch" | "undo") => `${kind}:${++b}`, invariantOptions: { today: TODAY } };
};

/** The memory store, a port store handed every part, and one handed none, each holding the same log. */
function stores(records = 300) {
  const app = appWithin();
  const log = largeAppLog({ records, ops: records + 100 }) as Operation[];
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), ...options(), log: structuredClone(log) });
  const open = (parts?: readonly PortPart[]) => {
    const store = openPortStore<AnySchema>({ port: memoryPort(), app, ...options(), ...(parts ? { parts } : {}) });
    for (let at = 0; at < log.length; at += 500) store.commitOps(log.slice(at, at + 500));
    return store as PortStore<AnySchema>;
  };
  return { app, memory, withParts: open(PARTS), without: open() };
}

const said = (error: unknown): string => (error instanceof NotUniqueError ? "not-unique" : error instanceof PortPartNotLoaded ? "part not loaded" : `${(error as Error).name}: ${(error as Error).message.slice(0, 160)}`);

function inMemory(memory: Store<AnySchema>, name: string, args: Record<string, unknown>, author: Principal, made?: (batch: string | undefined) => void): string {
  try {
    const done = memory.apply({ name, args: args as never }, { author });
    made?.(done.ops[0]?.batch);
    return "ok";
  } catch (error) {
    return said(error);
  }
}

function onPort(store: PortStore<AnySchema>, name: string, args: Record<string, unknown>, author: Principal): string {
  const done = store.apply({ name, args }, { author });
  return done.ok ? "ok" : said(done.error);
}

/** Every seat renaming records it sees to values others of the kind hold, and to values none holds. */
function renames(memory: Store<AnySchema>, kind: string, act: string): { seat: string; id: string; value: string }[] {
  const all = memory.graph.nodesOfKind(kind as never) as unknown as Record<string, unknown>[];
  const values = [...new Set(all.map((one) => one["title"] as string))].slice(0, 12);
  const plan: { seat: string; id: string; value: string }[] = [];
  for (const seat of SEAT_NAMES) {
    const seen = memory.seenBy(SEATS[seat]!).graph.nodesOfKind(kind as never) as unknown as Record<string, unknown>[];
    for (const subject of seen.slice(0, 3)) for (const value of [...values, `${act} ${seat} ${subject["id"] as string}`]) plan.push({ seat, id: subject["id"] as string, value });
  }
  return plan;
}

function heldWithin(kind: "task" | "project", act: string) {
  const { memory, withParts, without } = stores();
  const disagreements: string[] = [];
  const letThrough: string[] = [];
  let refusedForThePart = 0;
  for (const step of renames(memory, kind, act)) {
    const args = { id: step.id, title: step.value };
    const author = SEATS[step.seat]!;
    const m = inMemory(memory, act, args, author);
    const p = onPort(withParts, act, args, author);
    // A value the record holds already is no change, and judged by nothing: only a change to it is asked of the store without the part.
    if ((without.node(step.id) as Record<string, unknown> | undefined)?.["title"] === step.value) continue;
    const head = without.head;
    const q = onPort(without, act, args, author);
    if (p !== m) disagreements.push(`${step.seat} ${act} ${step.id} -> ${JSON.stringify(step.value)}: memory ${m} / with the part ${p}`);
    // Refused without the part, nothing written: never allowed, and never refused for anything but the part or a holder the act's own records show.
    if (q === "ok" || (q !== "part not loaded" && q !== m) || without.head !== head) letThrough.push(`${step.seat} ${act} ${step.id} -> ${JSON.stringify(step.value)}: memory ${m} / without the part ${q}`);
    if (q === "part not loaded" && m === "ok") refusedForThePart++;
    if (p !== m) break;
  }
  return { disagreements, letThrough, refusedForThePart };
}

describe("a port store without a part refuses what only that part judges", () => {
  it("a value held unique within sight: every seat's rename is answered as memory answers it with uniqueWithin, and refused without it", () => {
    const { disagreements, letThrough, refusedForThePart } = heldWithin("task", "rename-task");
    expect(disagreements).toEqual([]);
    expect(letThrough).toEqual([]);
    expect(refusedForThePart).toBeGreaterThan(0);
  }, 600_000);

  it("a key held unique within a relation: every seat's rename is answered as memory answers it with uniqueWithin, and refused without it", () => {
    const { disagreements, letThrough, refusedForThePart } = heldWithin("project", "rename-project");
    expect(disagreements).toEqual([]);
    expect(letThrough).toEqual([]);
    expect(refusedForThePart).toBeGreaterThan(0);
  }, 600_000);

  it("a record made with a value held within sight is refused without uniqueWithin, and made with it", () => {
    const { withParts, without } = stores(120);
    const args = { title: "A title no task holds yet" };
    const done = withParts.apply({ name: "add-task", args }, { author: SEATS["staffA"]! });
    expect(done.ok).toBe(true);
    const head = without.head;
    const refused = without.apply({ name: "add-task", args }, { author: SEATS["staffA"]! });
    expect(refused.ok).toBe(false);
    expect(!refused.ok && refused.error).toBeInstanceOf(PortPartNotLoaded);
    expect(!refused.ok && refused.error.message).toMatch(/uniqueWithin from @graview\/core\/storage\/unique-within/);
    expect(without.head).toBe(head);
  }, 120_000);

  it("acts no part judges get the same answers and the same ops for every seat, with the parts and without", () => {
    const { memory, withParts, without } = stores();
    const steps: { seat: string; name: string; args: Record<string, unknown> }[] = [];
    const members = (memory.graph.nodesOfKind("member" as never) as unknown as { id: string }[]).slice(0, 3);
    for (const seat of SEAT_NAMES) {
      const seen = memory.seenBy(SEATS[seat]!).graph.nodesOfKind("task" as never) as unknown as { id: string }[];
      for (const task of seen.slice(0, 4)) {
        for (const status of ["doing", "done", "todo"]) steps.push({ seat, name: "set-status", args: { id: task.id, status } });
        for (const member of members) steps.push({ seat, name: "assign", args: { id: task.id, to: member.id } });
      }
    }
    const differ: string[] = [];
    let allowed = 0;
    let undone = 0;
    for (const step of steps) {
      const author = SEATS[step.seat]!;
      let memoryBatch: string | undefined;
      const m = inMemory(memory, step.name, step.args, author, (batch) => (memoryBatch = batch));
      const p = withParts.apply({ name: step.name, args: step.args }, { author });
      const q = without.apply({ name: step.name, args: step.args }, { author });
      const ps = p.ok ? "ok" : said(p.error);
      const qs = q.ok ? "ok" : said(q.error);
      if (ps !== m || qs !== m || JSON.stringify(p.ok ? p.ops : null) !== JSON.stringify(q.ok ? q.ops : null)) differ.push(`${step.seat} ${step.name} ${JSON.stringify(step.args)}: memory ${m} / with ${ps} / without ${qs}`);
      if (!p.ok || !q.ok) continue;
      allowed++;
      // And the change taken back, alike.
      const batch = p.ops[0]?.batch;
      if (batch === undefined || allowed % 3 !== 0) continue;
      const pu = withParts.undo(batch, { author });
      const qu = without.undo(batch, { author });
      if (pu.ok !== qu.ok || JSON.stringify(pu.ok ? pu.ops : said(pu.error)) !== JSON.stringify(qu.ok ? qu.ops : said(qu.error))) differ.push(`${step.seat} undo ${batch}: with ${pu.ok ? "ok" : said(pu.error)} / without ${qu.ok ? "ok" : said(qu.error)}`);
      if (pu.ok) {
        undone++;
        memory.undo(memoryBatch!, { author });
      }
    }
    expect(differ).toEqual([]);
    expect(allowed).toBeGreaterThan(20);
    expect(undone).toBeGreaterThan(0);
    expect(without.head).toBe(withParts.head);
  }, 600_000);

  it("a list asked in its declared arrangement is refused without arrangedLists for every seat, and its rank order is served alike", () => {
    const { withParts, without } = stores(200);
    for (const seat of SEAT_NAMES) {
      const author = SEATS[seat]!;
      const arranged = withParts.listPage(author, { kind: "task", limit: 20, arrangement: "declared" });
      expect(arranged.arranged).toBe("declared");
      expect(() => without.listPage(author, { kind: "task", limit: 20, arrangement: "declared" }), seat).toThrow(PortPartNotLoaded);
      expect(() => without.listPage(author, { kind: "task", limit: 20, arrangement: "declared" }), seat).toThrow(/arrangedLists from @graview\/core\/storage\/arranged/);
      // A window on it too: never opened in rank order as though it were arranged.
      expect(() => portWindows(without).openWindow(author, { kind: "task", limit: 20, arrangement: "declared" }), seat).toThrow(PortPartNotLoaded);
      expect(without.listPage(author, { kind: "task", limit: 20 })).toEqual(withParts.listPage(author, { kind: "task", limit: 20 }));
      expect(without.countSeen(author, "task")).toEqual(withParts.countSeen(author, "task"));
    }
  }, 120_000);

  it("refuses a part no entry exports", () => {
    expect(() => openPortStore<AnySchema>({ port: memoryPort(), app: appWithin(), parts: [{ part: "unique within" } as never] })).toThrow(/arrangedLists \(@graview\/core\/storage\/arranged\) or uniqueWithin/);
  });
});
