import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineNode, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { windowAskOf } from "../../src/storage/window-ask.js";

/*
 * Security and reliability fixes (0.4.17): windows opened through the port
 * under the app's limits.
 */

const note = defineNode("note", { fields: z.object({ label: z.string().min(1) }), plural: "Notes" });
const app = defineApp({ name: "notes", schema: createSchema([note]), mutations: [] as never });
const visitor: Principal = { kind: "human", id: "anonymous", name: "Visitor", shared: true };
const member: Principal = { kind: "human", id: "user:mia", name: "Mia" };
const LIMITS = { windowsPerSocket: 2, windowsPerSeat: 4, windowsPerApp: 3, windowsForVisitors: 3, windowOpensPerSecond: 1_000, asksPerSecond: 1_000 };

function world() {
  const store = openPortStore<AnySchema>({ port: memoryPort(), app: app as never, now: () => "2026-12-31T10:00:00.000Z" });
  store.commitOps([{ id: "seed", seq: 0, batch: "seed", author: { kind: "system" }, intent: "Notes", mutation: null, primitives: Array.from({ length: 4 }, (_, n) => ({ op: "add-node", node: { id: `note-${n}`, kind: "note", label: `Note ${n}` } })), reads: [], writes: [], at: "2026-12-31T10:00:00.000Z" } as unknown as Operation]);
  return { store, door: windowAskOf(store, { limits: LIMITS }) };
}

describe("security and reliability fixes 0.4.17, windows", () => {
  it("case 1: at the share, list windows", () => {
    const { door } = world();
    const first = door.connect(visitor);
    expect(first.open({ kind: "note", limit: 1 }).ok).toBe(true);
    expect(first.open({ kind: "note", limit: 2 }).ok).toBe(true);
    expect(door.connect(visitor).open({ kind: "note", limit: 3 }).ok).toBe(true);
    const held = door.connect(visitor).open({ kind: "note", limit: 1 });
    const fresh = door.connect(visitor).open({ kind: "note", limit: 4 });
    expect(fresh).toMatchObject({ ok: false, reason: "limit" });
    expect(held).toEqual(fresh);
  });

  it("case 2: at the share, record windows", () => {
    const { door } = world();
    const first = door.connect(visitor);
    expect(first.openRecord({ id: "note-0", neighbors: 1 }).ok).toBe(true);
    expect(first.openRecord({ id: "note-1", neighbors: 1 }).ok).toBe(true);
    expect(door.connect(visitor).openRecord({ id: "note-2", neighbors: 1 }).ok).toBe(true);
    const held = door.connect(visitor).openRecord({ id: "note-0", neighbors: 1 });
    const fresh = door.connect(visitor).openRecord({ id: "note-3", neighbors: 1 });
    expect(fresh).toMatchObject({ ok: false, reason: "limit" });
    expect(held).toEqual(fresh);
  });

  it("case 3: under the share, and a seat's own", () => {
    const { door } = world();
    const a = door.connect(visitor);
    const b = door.connect(visitor);
    expect([a.open({ kind: "note", limit: 1 }).ok, b.open({ kind: "note", limit: 1 }).ok]).toEqual([true, true]);
    expect(door.storeWindows).toBe(1);
    // A person at the app's limit still opens on another page what they hold open themselves.
    const mine = door.connect(member);
    expect(mine.open({ kind: "note", limit: 2 }).ok).toBe(true);
    expect(mine.open({ kind: "note", limit: 3 }).ok).toBe(true);
    expect(door.storeWindows).toBe(3);
    expect(door.connect(member).open({ kind: "note", limit: 2 }).ok).toBe(true);
    expect(door.connect(member).open({ kind: "note", limit: 4 })).toMatchObject({ ok: false, reason: "limit" });
  });

  it("case 4: a visitor its host names", () => {
    const { door } = world();
    const named = { ...visitor, visitorKey: "v-one" } as Principal;
    const tab = door.connect(named);
    expect(tab.open({ kind: "note", limit: 1 }).ok).toBe(true);
    expect(tab.open({ kind: "note", limit: 2 }).ok).toBe(true);
    expect(door.connect(named).open({ kind: "note", limit: 3 }).ok).toBe(true);
    // At the share, the same visitor's next tab opens what it holds already, and nothing more.
    const next = door.connect(named);
    expect(next.open({ kind: "note", limit: 1 }).ok).toBe(true);
    expect(next.open({ kind: "note", limit: 4 })).toMatchObject({ ok: false, reason: "limit" });
    expect(door.connect({ ...visitor, visitorKey: "v-two" } as Principal).open({ kind: "note", limit: 1 })).toMatchObject({ ok: false, reason: "limit" });
  });
});
