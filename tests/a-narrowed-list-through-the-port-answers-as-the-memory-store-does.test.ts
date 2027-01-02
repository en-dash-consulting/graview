import { describe, expect, it } from "vitest";
import type { AnyGraphNode, AnySchema, Principal } from "@graview/core";
import { judgeKindAsk, kindsKeptFromSeat, orderedKind, type KindAsk } from "@graview/core/kind-pages";
import type { Cursor, PortStore, SeatPageAsk } from "@graview/core/storage";
import { portWindows, type WindowUpdate } from "@graview/core/storage/windows";
import { compare, largeApp } from "./large-apps/oracle.js";
import { actOnBoth, PORTS, seats, servedByMemory, twoStores, type TwoStores } from "./large-apps/port.js";

/*
 * A LIST NARROWED BY A FIELD AND PUT IN ORDER THROUGH THE PORT, AGAINST THE
 * MEMORY STORE (Graview HQ feature:f-page-opens-on-windows): the tracer
 * bullet's oracle, for `where` and `order`. For every seat of every sight
 * variant, over both ports, each ask a page makes of a kind (a field the
 * index keeps, a relation, an order of its own, both) is answered through
 * the port, page by page by cursor and counted, as `@graview/core/kind-pages`
 * answers it over the memory store's view of that seat; and a window open on
 * it is told, on commit, what leaves it holding the memory store's answer
 * after acts by other seats.
 */
const app = largeApp();
const PAGE = 9;

/** The asks, as a page makes them, with ids of the app's own records. */
function asksOf(stores: TwoStores): readonly [string, KindAsk][] {
  const admin = seats()["admin"]!;
  const projects = servedByMemory(stores.memory, admin, "project") as unknown as readonly { id: string; published?: boolean }[];
  const published = projects.find((one) => one.published)!.id;
  const unpublished = projects.find((one) => !one.published)!.id;
  const member = servedByMemory(stores.memory, admin, "member")[0]!.id;
  return [
    ["task", { where: { status: "doing" } }],
    ["task", { where: { status: ["todo", "done"] } }],
    ["task", { order: "-estimate" }],
    ["task", { where: { status: "todo" }, order: ["due", "title"] }],
    ["task", { where: { partOf: published } }],
    ["task", { where: { partOf: unpublished }, order: "title" }],
    ["task", { where: { assignees: member, status: ["todo", "doing"] } }],
    ["project", { where: { published: true }, order: "-due" }],
    ["project", { where: { status: "active" } }],
    ["member", { order: "email" }],
  ];
}

/** An ask as the port takes it, held to the kind as the seat reads it; undefined where it is refused. */
function judged(stores: TwoStores, seat: Principal, kind: string, ask: KindAsk) {
  const held = judgeKindAsk(stores.memory.schema, kind, ask, kindsKeptFromSeat(stores.memory as never, seat), { ...(app.policy ? { policy: app.policy } : {}), principal: seat });
  return held.ok ? held : undefined;
}

const portAsk = (kind: string, one: NonNullable<ReturnType<typeof judged>>): Pick<SeatPageAsk, "kind" | "where" | "order"> => ({ kind, ...(one.where.length > 0 ? { where: one.where } : {}), ...(one.order.length > 0 ? { order: one.order } : {}) });

function everyPage(port: PortStore<AnySchema>, seat: Principal, ask: Pick<SeatPageAsk, "kind" | "where" | "order">): AnyGraphNode[] {
  const items: AnyGraphNode[] = [];
  let after: Cursor | undefined;
  for (let pages = 0; pages < 500; pages++) {
    const page = port.listPage(seat, { ...ask, limit: PAGE, ...(after ? { after } : {}) });
    items.push(...page.items);
    after = page.cursor;
    if (!after) break;
  }
  return items;
}

/** Where a seat's narrowed pages through the port part from what the memory store reads it; none when they agree. */
function differences(stores: TwoStores, label: string): string[] {
  const found: string[] = [];
  for (const [name, seat] of Object.entries(seats())) {
    for (const [kind, ask] of asksOf(stores)) {
      const one = judged(stores, seat, kind, ask);
      if (!one) continue;
      const expected = orderedKind(stores.memory.seenBy(seat) as never, kind, one);
      const at = `${label}, ${name}, ${kind} ${JSON.stringify(ask)}`;
      const asked = portAsk(kind, one);
      const count = stores.port.listPage(seat, { ...asked, limit: 0 }).count;
      const differs = compare(everyPage(stores.port, seat, asked), expected.records) ?? compare({ count: count.count, exact: count.exact }, { count: expected.count.count, exact: true });
      if (differs) found.push(`${at}: ${differs}`);
    }
  }
  return found;
}

describe("a list narrowed and put in order through the port answers as the memory store does", () => {
  for (const [portName, makePort] of Object.entries(PORTS)) {
    it(`pages and counts every seat's narrowed and ordered asks as the memory store reads them, before and after live acts (${portName})`, () => {
      const stores = twoStores(app, 600, makePort());
      expect(differences(stores, "as kept")).toEqual([]);
      const seat = seats();
      // Read from the field index for the seat that sees tasks whole and the one whose own `where` is on status; judged in memory for the rest.
      const doing = [{ field: "status", values: ["doing"] }] as const;
      expect(stores.port.listPage(seat["admin"]!, { kind: "task", limit: 5, where: doing }).led).toBe("F");
      expect(stores.port.listPage(seat["reader"]!, { kind: "task", limit: 5, where: doing }).led).toBe("F");
      expect(stores.port.listPage(seat["staffA"]!, { kind: "task", limit: 5, where: doing }).narrowed).toBe(true);
      for (const name of ["admin", "staffA", "reader"]) expect(stores.port.listPage(seat[name]!, { kind: "task", limit: 0, where: doing }).count.count, name).toBeGreaterThan(0);
      // The email kept from staff on every member is a field a member does not have, for them.
      expect(judged(stores, seat["staffA"]!, "member", { order: "email" })).toBeUndefined();
      expect(judged(stores, seat["admin"]!, "member", { order: "email" })).toBeDefined();
      const tasks = servedByMemory(stores.memory, seat["admin"]!, "task").map((node) => node.id);
      for (const [name, args, author] of [
        ["set-status", { id: tasks[3]!, status: "doing" }, seat["admin"]!],
        ["set-status", { id: tasks[8]!, status: "done" }, seat["admin"]!],
        ["add-task", { title: "Mend the quiet lantern", status: "todo" }, seat["staffB"]!],
        ["rename-task", { id: tasks[5]!, title: "Aardvark first" }, seat["admin"]!],
      ] as const) {
        const answered = actOnBoth(stores, name, args as Record<string, unknown>, author);
        expect(compare(answered.port, answered.memory)).toBeUndefined();
      }
      expect(differences(stores, "after the live acts")).toEqual([]);
    }, 240_000);

    it(`tells each seat's open narrowed window what acts by another seat moved into, out of and within it (${portName})`, () => {
      const stores = twoStores(app, 600, makePort());
      const seat = seats();
      const updates: WindowUpdate[] = [];
      const stop = portWindows(stores.port).onWindow((update) => updates.push(update));
      const windows = Object.entries(seat).flatMap(([name, watcher]) =>
        asksOf(stores).flatMap(([kind, ask]) => {
          const one = judged(stores, watcher, kind, ask);
          if (!one) return [];
          const asked = { ...portAsk(kind, one), limit: 40 };
          return [{ name, watcher, kind, ask, one, window: portWindows(stores.port).openWindow(watcher, asked) }];
        }),
      );
      const tasks = servedByMemory(stores.memory, seat["admin"]!, "task").map((node) => node.id);
      for (const [name, args, author] of [
        ["set-status", { id: tasks[1]!, status: "doing" }, seat["admin"]!],
        ["set-status", { id: tasks[2]!, status: "todo" }, seat["admin"]!],
        ["rename-task", { id: tasks[4]!, title: "Aardvark first" }, seat["admin"]!],
        ["add-task", { title: "Added while every seat watched", status: "todo" }, seat["staffB"]!],
      ] as const)
        actOnBoth(stores, name, args as Record<string, unknown>, author);
      stop();
      const found: string[] = [];
      for (const { name, watcher, kind, ask, one, window } of windows) {
        const expected = orderedKind(stores.memory.seenBy(watcher) as never, kind, one);
        const at = `${name}, ${kind} ${JSON.stringify(ask)}`;
        const differs = compare(window.page.items, expected.records.slice(0, 40)) ?? compare(window.page.count.count, expected.count.count);
        if (differs) found.push(`${at}: ${differs}`);
        // Nothing it was told is a record the memory store does not serve the seat now, nor served otherwise.
        const now = new Map(servedByMemory(stores.memory, watcher, kind).map((node) => [node.id, node]));
        const told = new Map(updates.filter((update) => update.window === window.id).flatMap((update) => [...update.entered, ...update.changed]).map((node) => [node.id, node]));
        for (const [id, node] of told) {
          if (!now.has(id)) continue;
          const differsTold = compare(node, now.get(id));
          if (differsTold && !updates.some((update) => update.window === window.id && update.left.includes(id))) found.push(`${at}, told ${id}: ${differsTold}`);
        }
        for (const id of told.keys()) if (!now.has(id) && !updates.some((update) => update.window === window.id && update.left.includes(id))) found.push(`${at}: told ${id}, which the memory store does not serve it`);
        portWindows(stores.port).closeWindow(window.id);
      }
      expect(found).toEqual([]);
    }, 240_000);
  }
});
