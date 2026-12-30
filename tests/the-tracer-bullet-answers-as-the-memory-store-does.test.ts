import { describe, expect, it } from "vitest";
import type { AnySchema, Principal, Store } from "@graview/core";
import type { Cursor, PortStore, SeatPage } from "@graview/core/storage";
import { portWindows, type WindowUpdate } from "@graview/core/storage/windows";
import { compare, largeApp } from "./large-apps/oracle.js";
import { actOnBoth, PORTS, seats, servedByMemory, twoStores, type TwoStores } from "./large-apps/port.js";

/*
 * 0.4.0'S TRACER BULLET, AGAINST THE MEMORY STORE (Graview HQ
 * feature:f-tracer-bullet-one-kind-at-a-million; docs/larger-apps.md,
 * "How many builders work on it", items 2 and 5).
 *
 * The large app's log is folded into today's memory store and committed
 * through a storage port into a store served through it, and the same acts
 * are applied live to both. For every seat of every sight variant, every
 * kind, both ports and two sizes, each surface the bullet converts answers
 * as the memory store answers: the seams, a seat's list page (the first,
 * every next one by cursor, the count with `exact`), an act and a refusal,
 * a window an act by another seat reaches, and a catch-up from a seq.
 */
const app = largeApp();
const SIZES = [400, 1_000] as const;
const PAGE = 25;

const strip = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (key, one) => (key === "batch" ? undefined : one)));

/** Every page of a kind a seat is served through the port, following each cursor. */
function everyPage(port: PortStore<AnySchema>, seat: Principal, kind: string, limit = PAGE): SeatPage[] {
  const pages: SeatPage[] = [];
  let after: Cursor | undefined;
  do {
    const page = port.listPage(seat, { kind, limit, ...(after ? { after } : {}) });
    pages.push(page);
    after = page.cursor;
  } while (after && pages.length < 1_000);
  return pages;
}

/** Where a seat's pages of a kind through the port part from what the memory store serves it, said; none when they agree. */
function listDifferences(stores: TwoStores, label: string): string[] {
  const found: string[] = [];
  for (const [name, seat] of Object.entries(seats())) {
    for (const kind of stores.memory.schema.kinds as readonly string[]) {
      const whole = servedByMemory(stores.memory, seat, kind);
      const pages = everyPage(stores.port, seat, kind);
      const at = `${label}, ${name}, ${kind}`;
      const first = pages[0]!;
      const differs =
        compare(first.items, whole.slice(0, PAGE)) ??
        compare(pages.flatMap((page) => page.items), whole) ??
        compare({ count: first.count.count, exact: first.count.exact, asOf: first.count.asOf }, { count: whole.length, exact: true, asOf: stores.memory.log.length }) ??
        compare(pages.map((page) => page.cursor !== undefined), pages.map((_, i) => (i + 1) * PAGE < whole.length)) ??
        compare(first.asOf, stores.memory.log.length);
      if (differs) found.push(`${at} (${first.led}): ${differs}`);
    }
  }
  return found;
}

/** The four live acts of the large-app oracle, by three seats, applied to both stores. */
function liveActs(stores: TwoStores): string[] {
  const seat = seats();
  const seen = (who: Principal) => servedByMemory(stores.memory, who, "task").map((node) => node.id).sort();
  const theirs = seen(seat["staffA"]!)[0]!;
  const unseen = seen(seat["admin"]!).find((id) => !seen(seat["staffA"]!).includes(id))!;
  const renamed = seen(seat["admin"]!)[3]!;
  const found: string[] = [];
  for (const [name, args, author] of [
    ["set-status", { id: theirs, status: "done" }, seat["staffA"]!],
    ["add-task", { title: "Mend the quiet lantern", status: "todo" }, seat["staffB"]!],
    ["assign", { id: unseen, to: seat["staffA"]!.id }, seat["admin"]!],
    ["rename-task", { id: renamed, title: "Seal the marigold lantern" }, seat["admin"]!],
    // Refused by both, each for its own reason: a task the seat is not shown, an act its role is not granted, a role granted nothing.
    ["set-status", { id: unseen === theirs ? renamed : seen(seat["admin"]!).find((id) => !seen(seat["staffB"]!).includes(id))!, status: "doing" }, seat["staffB"]!],
    ["add-task", { title: "A guest's task", status: "todo" }, seat["guest"]!],
    ["rename-task", { id: theirs, title: "A reader's title" }, seat["reader"]!],
  ] as const) {
    const answered = actOnBoth(stores, name, args as Record<string, unknown>, author);
    const differs = compare(strip(answered.port), strip(answered.memory));
    if (differs) found.push(`${name} as ${author.id}: ${differs}`);
  }
  return found;
}

describe("0.4.0's tracer bullet: one kind through the storage port", () => {
  for (const [portName, makePort] of Object.entries(PORTS)) {
    for (const records of SIZES) {
      const label = `${portName}, ${records} records`;

      it(`reads the seams as the memory store holds the app (${label})`, () => {
        const stores = twoStores(app, records, makePort());
        const found: string[] = [];
        for (const kind of stores.memory.schema.kinds as readonly string[]) {
          const ids: string[] = [];
          let after: Cursor | undefined;
          do {
            const page = stores.port.scanKind(kind, { reason: "oracle", limit: 100, ...(after ? { after } : {}) });
            ids.push(...page.items);
            after = page.cursor;
          } while (after);
          const held = stores.memory.graph.nodesOfKind(kind as never).map((node) => node.id);
          const differs = compare(ids, held) ?? compare(stores.port.countKind(kind, { reason: "oracle" }), { count: held.length, exact: true, asOf: stores.memory.log.length });
          if (differs) found.push(`${kind}: ${differs}`);
        }
        for (const node of stores.memory.graph.allNodes().filter((_, i) => i % 7 === 0)) {
          for (const direction of ["out", "in"] as const) {
            const memory = (direction === "out" ? stores.memory.graph.outEdges(node.id) : stores.memory.graph.inEdges(node.id)).map((edge) => ({ relation: edge.kind, direction, other: direction === "out" ? edge.to : edge.from }));
            const differs = compare(stores.port.edgesOf(node.id, { reason: "oracle", limit: 10_000, direction }).items, memory);
            if (differs) found.push(`${node.id} ${direction}: ${differs}`);
          }
        }
        const log = stores.port.logPage({ reason: "oracle", from: 0, limit: 1_000_000 }).items;
        const differs = compare(log, stores.memory.log.all());
        if (differs) found.push(`the log: ${differs}`);
        expect(found).toEqual([]);
        expect([...stores.port.census.keys()].sort()).toEqual(["oracle"]);
      }, 120_000);

      it(`serves every seat's list pages of every kind, and its count, as the memory store serves it (${label})`, () => {
        const stores = twoStores(app, records, makePort());
        expect(listDifferences(stores, "as kept")).toEqual([]);
        expect(liveActs(stores)).toEqual([]);
        expect(listDifferences(stores, "after the live acts")).toEqual([]);
      }, 120_000);
    }
  }

  it("leads each seat's read of the tracer kind with the index its sight names (D3)", () => {
    const stores = twoStores(app, 400, PORTS["sqlitePort"]!());
    const led = Object.fromEntries(Object.entries(seats()).map(([name, seat]) => [name, stores.port.listPage(seat, { kind: "task", limit: 5 }).led]));
    expect(led).toEqual({ admin: "K", staffA: "C and E", staffB: "C and E", agentA: "C and E", guest: "nothing", reader: "F" });
    // A `where` sight leads with F on the field it tests, a boolean here as a state there.
    expect(stores.port.listPage(seats()["reader"]!, { kind: "project", limit: 5 }).led).toBe("F");
    // A sight that hides a field shows every record: the kind leads, and the field is kept from what is served.
    expect(stores.port.listPage(seats()["staffA"]!, { kind: "member", limit: 5 }).led).toBe("K");
  }, 120_000);

  it("says a page cut by its budget is partly, and counts a `where` seat exactly from F however small the budget (D3)", () => {
    const stores = twoStores(app, 400, PORTS["memoryPort"]!());
    const port = stores.port as unknown as { budget: number };
    port.budget = 5;
    const page = stores.port.listPage(seats()["reader"]!, { kind: "project", limit: 50 });
    const whole = servedByMemory(stores.memory, seats()["reader"]!, "project");
    expect(page.count).toEqual({ count: whole.length, exact: true, asOf: stores.port.head });
    expect(page.partly).toBe(true);
    expect(page.items.length).toBeLessThan(whole.length);
    expect(page.items.map((node) => node.id)).toEqual(whole.slice(0, page.items.length).map((node) => node.id));
  }, 120_000);

  it("says a later page moved when an op touched the kind after its cursor, and not otherwise (D5)", () => {
    const stores = twoStores(app, 400, PORTS["sqlitePort"]!());
    const admin = seats()["admin"]!;
    const first = stores.port.listPage(admin, { kind: "task", limit: 10 });
    expect(stores.port.listPage(admin, { kind: "task", limit: 10, after: first.cursor! }).moved).toBeUndefined();
    const done = stores.port.apply({ name: "rename-task", args: { id: first.items[0]!.id, title: "Renamed while paging" } }, { author: admin });
    expect(done.ok).toBe(true);
    const next = stores.port.listPage(admin, { kind: "task", limit: 10, after: first.cursor! });
    expect(next.moved).toBe(true);
    // A record that did not change is neither repeated nor skipped.
    expect(next.items.map((node) => node.id)).toEqual(servedByMemory(stores.memory, admin, "task").slice(10, 20).map((node) => node.id));
    // Another kind's cursor did not move.
    const projects = stores.port.listPage(admin, { kind: "project", limit: 5 });
    expect(stores.port.listPage(admin, { kind: "project", limit: 5, after: { ...projects.cursor!, asOf: stores.port.head } }).moved).toBeUndefined();
  }, 120_000);

  it("refuses an act that says ifUnchangedSince when a record it names changed after that seq (D4)", () => {
    const stores = twoStores(app, 400, PORTS["memoryPort"]!());
    const admin = seats()["admin"]!;
    const id = servedByMemory(stores.memory, admin, "task")[0]!.id;
    const read = stores.port.head;
    expect(stores.port.apply({ name: "rename-task", args: { id, title: "First" }, ifUnchangedSince: read }, { author: admin }).ok).toBe(true);
    const late = stores.port.apply({ name: "rename-task", args: { id, title: "Second" }, ifUnchangedSince: read }, { author: admin });
    expect(late.ok).toBe(false);
    expect(late.ok ? "" : late.error.name).toBe("ChangedSince");
    expect(stores.port.node(id)!["title"]).toBe("First");
  }, 120_000);

  it("commits a group of acts in one batch, a refused act refusing only itself, seats in turns (D4)", () => {
    const stores = twoStores(app, 400, PORTS["sqlitePort"]!());
    const seat = seats();
    const tasks = servedByMemory(stores.memory, seat["admin"]!, "task").map((node) => node.id);
    const written = stores.port.rows.written;
    const head = stores.port.head;
    const results = stores.port.commit([
      { act: { name: "rename-task", args: { id: tasks[0]!, title: "One" } }, author: seat["admin"]! },
      { act: { name: "rename-task", args: { id: tasks[1]!, title: "Two" } }, author: seat["admin"]! },
      { act: { name: "add-task", args: { title: "Refused", status: "todo" } }, author: seat["guest"]! },
      { act: { name: "add-task", args: { title: "Three", status: "todo" } }, author: seat["staffB"]! },
    ]);
    expect(results.map((one) => one.ok)).toEqual([true, true, false, true]);
    // Seats in turns: the admin's first, staff B's, then the admin's second.
    expect(results.flatMap((one) => (one.ok ? [one.seq] : []))).toEqual([head, head + 2, head + 1]);
    expect(stores.port.head).toBe(head + 3);
    expect(stores.port.rows.written - written).toBeGreaterThan(0);
  }, 120_000);

  for (const [portName, makePort] of Object.entries(PORTS)) {
    it(`tells a seat's open window what another seat's act changed in it, and catches it up from a seq, as the memory store's pages say (${portName})`, () => {
      const stores = twoStores(app, 1_000, makePort());
      const seat = seats();
      const found: string[] = [];
      for (const [name, watcher] of Object.entries(seat)) {
        for (const kind of ["task", "project", "comment"]) {
          const ask = { kind, limit: 20 };
          const updates: WindowUpdate[] = [];
          const stop = portWindows(stores.port).onWindow((update) => updates.push(update));
          const window = portWindows(stores.port).openWindow(watcher, ask);
          const wholeBefore = servedByMemory(stores.memory, watcher, kind).length;
          const before = servedByMemory(stores.memory, watcher, kind).slice(0, 20);
          const opened = compare(window.page.items, before);
          if (opened) found.push(`${name}, ${kind}, open: ${opened}`);
          const heldAt = stores.port.head;
          const held = window.page.items.map((node) => node.id);
          // Another seat acts: the admin assigns this seat a task it was not shown, renames the first record the window draws, and staff B adds a task.
          const unseen = servedByMemory(stores.memory, seat["admin"]!, "task").map((node) => node.id).find((id) => !servedByMemory(stores.memory, watcher, "task").some((node) => node.id === id));
          const acts: [string, Record<string, unknown>, Principal][] = [
            ...(unseen && watcher.id?.startsWith("m_") ? [["assign", { id: unseen, to: watcher.id }, seat["admin"]!] as [string, Record<string, unknown>, Principal]] : []),
            ...(kind === "task" && held[0] ? [["rename-task", { id: held[0], title: `Renamed for ${name}` }, seat["admin"]!] as [string, Record<string, unknown>, Principal]] : []),
            ["add-task", { title: `Added while ${name} watched`, status: "todo" }, seat["staffB"]!],
          ];
          const touched = new Set<string>();
          for (const [act, args, author] of acts) {
            const answered = actOnBoth(stores, act, args, author);
            const differs = compare(strip(answered.port), strip(answered.memory));
            if (differs) found.push(`${name}, ${kind}, ${act}: ${differs}`);
            for (const op of (answered.memory as { ops?: { writes?: string[] }[] }).ops ?? []) for (const id of op.writes ?? []) touched.add(id);
          }
          const after = servedByMemory(stores.memory, watcher, kind);
          const afterPage = after.slice(0, 20);
          const expected = {
            entered: afterPage.filter((node) => !before.some((one) => one.id === node.id)),
            left: before.filter((node) => !afterPage.some((one) => one.id === node.id)).map((node) => node.id),
            count: after.length,
          };
          // Live: the updates the window was told, folded, leave it holding the memory store's page now.
          const told = updates.at(-1);
          const live = told ? { entered: updates.flatMap((one) => one.entered).filter((node) => afterPage.some((now) => now.id === node.id)), left: [...new Set(updates.flatMap((one) => one.left))].filter((id) => !afterPage.some((now) => now.id === id)), count: told.count.count } : { entered: [], left: [], count: wholeBefore };
          const differsLive = compare(live.entered.map((node) => node.id).sort(), expected.entered.map((node) => node.id).sort()) ?? compare(live.left.sort(), expected.left.sort()) ?? compare(live.count, expected.count) ?? compare(window.page.items, afterPage);
          if (differsLive) found.push(`${name}, ${kind}, live: ${differsLive}`);
          // And nothing it was told, entered or changed, is a record the memory store does not serve it, nor served otherwise than the memory store serves it now.
          const seenNow = new Map(after.map((node) => [node.id, node]));
          const toldLast = new Map(updates.flatMap((one) => [...one.entered, ...one.changed]).map((node) => [node.id, node]));
          for (const [id, node] of toldLast) {
            const differsTold = seenNow.has(id) ? compare(node, seenNow.get(id)) : "a record the memory store does not serve it";
            if (differsTold) found.push(`${name}, ${kind}, told ${id}: ${differsTold}`);
          }
          // A catch-up from the seq the page was held at answers the same, and the records held that the acts touched, as they are served now.
          const caught = portWindows(stores.port).catchUp(watcher, ask, { from: heldAt, held });
          const differsCaught =
            compare(caught.entered, expected.entered) ??
            compare(caught.left, expected.left) ??
            compare(caught.count.count, expected.count) ??
            compare(caught.changed, afterPage.filter((node) => held.includes(node.id) && touched.has(node.id)));
          if (differsCaught) found.push(`${name}, ${kind}, catch-up: ${differsCaught}`);
          stop();
          portWindows(stores.port).closeWindow(window.id);
        }
      }
      expect(found).toEqual([]);
    }, 240_000);
  }

  it("reaches no window whose ranges an op's writes miss, so a seat's window hears nothing of records it is not shown (D7)", () => {
    const stores = twoStores(app, 400, PORTS["memoryPort"]!());
    const seat = seats();
    const updates: WindowUpdate[] = [];
    portWindows(stores.port).onWindow((update) => updates.push(update));
    portWindows(stores.port).openWindow(seat["staffA"]!, { kind: "task", limit: 10 });
    const hidden = servedByMemory(stores.memory, seat["admin"]!, "task").map((node) => node.id).find((id) => !servedByMemory(stores.memory, seat["staffA"]!, "task").some((node) => node.id === id))!;
    expect(stores.port.apply({ name: "rename-task", args: { id: hidden, title: "Nobody else sees this" } }, { author: seat["admin"]! }).ok).toBe(true);
    expect(updates).toEqual([]);
  }, 120_000);

  it("opens on the head and the formats alone, reading nothing whole (D6)", async () => {
    const { openPortStore } = await import("@graview/core/storage");
    const stores = twoStores(app, 1_000, PORTS["sqlitePort"]!());
    const reopened = openPortStore({ port: (stores.port as unknown as { options: { port: never } }).options.port, app });
    expect(reopened.head).toBe(stores.memory.log.length);
    expect(reopened.rows.read).toBeLessThanOrEqual(1 + Object.keys(reopened.formats()).length * 2);
    expect(reopened.workingSet.records).toBe(0);
  }, 120_000);
});

export type { Store };
