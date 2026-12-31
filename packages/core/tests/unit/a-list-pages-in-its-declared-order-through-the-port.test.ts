import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import { admitArrangement, arrangeable, listGroup, listOpening, throughEdges, withWorkedOut } from "../../src/arrange.js";
import { shownList } from "../../src/shown.js";
import { createSchema, defineApp, defineMutation, defineNode, kindListOf, Store, z, type AnySchema, type GraviewApp, type Operation, type Principal } from "../../src/index.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore, type SeatPage } from "../../src/storage/port-store.js";
import { arrangedLists } from "../../src/storage/arranged.js";
import type { WindowUpdate } from "../../src/storage/port-windows.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import type { StoragePort } from "../../src/storage/port.js";
import { windowAskOf, type WindowPage } from "../../src/storage/window-ask.js";
import type { Cursor } from "../../src/storage/seams.js";
import { portWindows } from "../../src/storage/windows.js";

/*
 * A KIND'S LIST PAGES IN ITS DECLARED ORDER AND GROUPS THROUGH THE PORT
 * (Graview HQ feature:f-page-opens-on-windows, piece 5). A list item's sort
 * and group are how the memory store's list page draws a kind
 * (`shownList`): the horizon, the declared sort and its tiebreak, the
 * declared groups in their order, the closed one last and shut. Through the
 * port, `listPage` with `arrangement: "declared"` answers the same records
 * in the same places a page at a time, its groups counted as the seat sees
 * them, and a window on it is told when a change moves a record within it.
 * A record the seat may not see, and a field it may not see, place nothing.
 * Through the memory port and the SQLite port alike.
 */

const task = defineNode("task", {
  fields: z.object({
    label: z.string().min(1),
    status: z.enum(["todo", "doing", "done", "dropped"]),
    team: z.enum(["red", "blue"]),
    points: z.number().optional(),
  }),
  plural: "Tasks",
  lifecycle: { field: "status", retired: ["dropped"] },
  computed: { double: "either(points, 0) * 2" },
});
const secret = defineNode("secret", { fields: z.object({ label: z.string().min(1), status: z.enum(["todo", "done"]), points: z.number().optional() }), plural: "Secrets", computed: { double: "either(points, 0) * 2" } });
const schema = createSchema([task, secret]);
const add = defineMutation("add", {
  title: "Add tasks",
  creates: ["task"],
  input: z.object({ tasks: z.array(z.object({ id: z.string(), label: z.string(), status: z.string(), team: z.string(), points: z.number().optional() })) }),
  apply(ctx, args) {
    for (const one of args.tasks) ctx.addNode({ kind: "task", ...one } as never);
  },
});
const set = defineMutation("set", {
  title: "Set a task's fields",
  input: z.object({ id: z.string(), status: z.string().optional(), points: z.number().optional(), team: z.string().optional() }),
  apply(ctx, args) {
    const { id, ...rest } = args;
    ctx.patchNode(id, rest as never);
  },
});
const policy = {
  grants: [{ roles: ["keeper"], mutations: "*" as const }],
  sees: [
    { roles: ["keeper"], kinds: ["task"] },
    // Every task, its points kept back.
    { roles: ["guest"], kinds: ["task"], hide: ["points"] },
    // The red team's tasks alone.
    { roles: ["reader"], kinds: ["task"], where: { field: "team", is: ["red"] } },
    // The red team's tasks and what it made itself: judged record by record.
    { roles: ["mixed"], kinds: ["task"], where: { field: "team", is: ["red"] } },
    { roles: ["mixed"], kinds: ["task"], own: true },
  ],
};
const listed = (options: Record<string, unknown>) => [
  { id: "tasks", of: "task", draws: "list", options },
  { id: "secrets", of: "secret", draws: "list", options: { sort: { by: "double", direction: "desc" }, group: "status" } },
];
const DECLARED = { sort: { by: "points", direction: "desc", then: "label" }, group: { by: "status", order: ["doing", "todo"], closed: ["done"] } };
const appOf = (options: Record<string, unknown> = DECLARED) => defineApp({ name: "Tasks", schema, mutations: [add, set] as never, policy, viewItems: listed(options) } as never) as GraviewApp<AnySchema>;

const keeper: Principal = { kind: "human", id: "user:kay", roles: ["keeper"] };
const guest: Principal = { kind: "human", id: "user:gus", roles: ["guest"] };
const reader: Principal = { kind: "human", id: "user:rea", roles: ["reader"] };
const SEATS = { keeper, guest, reader } as const;
const NOW = "2026-12-24T10:00:00.000Z";

/** Twenty tasks across both teams, every status, points that tie and points left out. */
const TASKS = Array.from({ length: 20 }, (_, n) => ({
  id: `task-${String(n).padStart(2, "0")}`,
  label: `Task ${String.fromCharCode(90 - n)}`,
  status: ["todo", "doing", "done", "dropped", "todo"][n % 5]!,
  team: n % 3 === 0 ? "blue" : "red",
  ...(n % 4 === 3 ? {} : { points: (n * 7) % 5 }),
}));

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

interface Fixture {
  readonly memory: Store<AnySchema>;
  readonly store: PortStore<AnySchema>;
  act(name: string, args: Record<string, unknown>): void;
}

function fixture(port: StoragePort, app = appOf(), tasks: readonly Record<string, unknown>[] = TASKS, budget?: number): Fixture {
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
  const store = openPortStore<AnySchema>({ parts: [arrangedLists], port, app, now: () => NOW, sightClock: () => Date.parse(NOW), ...(budget !== undefined ? { budget } : {}) });
  const act = (name: string, args: Record<string, unknown>) => void store.commitOps(memory.apply({ name, args }, { author: keeper }).ops as Operation[]);
  /* The tasks are seeded by the system: a keeper who does not see every kind makes records only under ids of its own. */
  store.commitOps(memory.apply({ name: "add", args: { tasks } }, { author: { kind: "system" } as never }).ops as Operation[]);
  return { memory, store, act };
}

/** The list as the memory store's list page shows it to a seat: its records in order and its groups. */
function inMemory(memory: Store<AnySchema>, app: GraviewApp<AnySchema>, seat: Principal) {
  const seen = memory.seenBy(seat);
  const list = kindListOf(app.viewItems, "task");
  const nodes = seen.graph.nodesOfKind("task" as never);
  // As the list page opens it (`ListPage`, @graview/pages): by name where it is long, under the declared sort and grouping, each held to what the kind offers.
  const schemaSeen = seen.schema as AnySchema;
  const offers = withWorkedOut(schemaSeen, throughEdges(schemaSeen, arrangeable(schemaSeen, "task")));
  const natural = nodes.length >= 40 ? { sort: { by: "label", direction: "asc" as const } } : {};
  const declared = listOpening(list);
  const chosen = admitArrangement(declared ? { ...natural, ...declared } : natural, offers).arrangement;
  const arrangement = chosen.sort && declared?.sort?.then && chosen.sort.by === declared.sort.by && chosen.sort.direction === declared.sort.direction ? { ...chosen, sort: declared.sort } : chosen;
  const shown = shownList({
    schema: seen.schema as AnySchema,
    graph: seen.graph as never,
    kind: "task",
    nodes: nodes as never,
    arrangement,
    offers: arrangeable(seen.schema as AnySchema, "task"),
    declaredGroup: listGroup(list?.group),
    today: NOW.slice(0, 10),
  });
  return {
    ids: shown.nodes.map((node) => node.id),
    groups: shown.groups.map((group) => ({ value: group.key === "" ? "" : group.value, label: group.label, count: group.nodes.length, closed: group.closed, shut: group.shut })),
  };
}

/** Every page of the declared list a seat is served through the port, `limit` at a time. */
function paged(store: PortStore<AnySchema>, seat: Principal, limit: number) {
  const pages: SeatPage[] = [];
  let after: Cursor | undefined;
  do {
    const page = store.listPage(seat, { kind: "task", limit, arrangement: "declared", ...(after ? { after } : {}) });
    pages.push(page);
    after = page.cursor;
  } while (after && pages.length < 50);
  return {
    pages,
    ids: pages.flatMap((page) => page.items.map((node) => node.id)),
    groups: (pages[0]!.groups ?? []).map((group) => ({ value: group.value, label: group.label, count: group.count.count, closed: group.closed, shut: group.shut })),
  };
}

for (const [portName, makePort] of PORTS)
  describe(`a kind's list in its declared order and groups, through ${portName}`, () => {
    for (const [seatName, seat] of Object.entries(SEATS))
      it(`pages the records the memory store's list page draws for the ${seatName}, in its places, its groups counted alike`, () => {
        const app = appOf();
        const { memory, store } = fixture(makePort(), app);
        const expected = inMemory(memory, app, seat);
        expect(expected.ids.length).toBeGreaterThan(0);
        for (const limit of [1, 3, 50]) {
          const got = paged(store, seat, limit);
          expect(got.ids).toEqual(expected.ids);
          expect(got.groups).toEqual(expected.groups);
          // Each page says how many of its records are in each group, in turn, and every count is exact.
          for (const page of got.pages) {
            expect(page.arranged).toBe("declared");
            expect((page.groups ?? []).reduce((sum, group) => sum + group.onPage, 0)).toBe(page.items.length);
            expect(page.count.exact).toBe(true);
            expect(page.partly).toBeUndefined();
          }
        }
      });

    it("shuts the closed group and keeps the horizon: no done or dropped task is on a page, and done is counted last", () => {
      const { store } = fixture(makePort());
      const { ids, groups, pages } = paged(store, keeper, 4);
      const statuses = new Set(ids.map((id) => TASKS.find((one) => one.id === id)!.status));
      expect([...statuses].sort()).toEqual(["doing", "todo"]);
      expect(groups.map((group) => group.value)).toEqual(["doing", "todo", "done"]);
      expect(groups.at(-1)).toMatchObject({ value: "done", closed: true, shut: true, count: TASKS.filter((one) => one.status === "done").length });
      expect(pages[0]!.count.count).toBe(TASKS.filter((one) => one.status !== "dropped").length);
    });

    it("places a record by a field the seat may not see as the memory store does: as a record that holds none", () => {
      const app = appOf();
      const { memory, store } = fixture(makePort(), app);
      const keeperOrder = paged(store, keeper, 50).ids;
      const guestOrder = paged(store, guest, 50).ids;
      expect(guestOrder).toEqual(inMemory(memory, app, guest).ids);
      expect(guestOrder).not.toEqual(keeperOrder);
    });

    it("lets no record or field the seat may not see move a page's boundaries, its groups' counts or a record's place", () => {
      const readerBefore = (() => {
        const { store } = fixture(makePort());
        return paged(store, reader, 3);
      })();
      const guestBefore = (() => {
        const { store } = fixture(makePort());
        return paged(store, guest, 3);
      })();
      // The blue team's tasks in every group and place, which the reader may not see; and points the guest may not see, written over every task.
      const blue = Array.from({ length: 12 }, (_, n) => ({ id: `task-b${n}`, label: `Task ${String.fromCharCode(65 + n)}`, status: ["todo", "doing", "done"][n % 3]!, team: "blue", points: n }));
      const readerAfter = paged(fixture(makePort(), appOf(), [...TASKS, ...blue]).store, reader, 3);
      const pointed = fixture(makePort());
      for (const one of TASKS) pointed.act("set", { id: one.id, points: 100 - Number(one.id.slice(5)) });
      const guestAfter = paged(pointed.store, guest, 3);
      const boundaries = (got: ReturnType<typeof paged>) => got.pages.map((page) => ({ ids: page.items.map((node) => node.id), count: page.count.count, groups: (page.groups ?? []).map((group) => [group.value, group.count.count, group.onPage]) }));
      expect(boundaries(readerAfter)).toEqual(boundaries(readerBefore));
      expect(boundaries(guestAfter).map((page) => [page.ids, page.groups])).toEqual(boundaries(guestBefore).map((page) => [page.ids, page.groups]));
    });

    it("tells a window on the list when a change moves a record within it, between groups, or off it, and tells it nothing of a field the seat may not see", () => {
      const { store, act } = fixture(makePort());
      const told: WindowUpdate[] = [];
      portWindows(store).onWindow((update) => told.push(update));
      const keeperWindow = portWindows(store).openWindow(keeper, { kind: "task", limit: 5, arrangement: "declared" });
      const guestWindow = portWindows(store).openWindow(guest, { kind: "task", limit: 5, arrangement: "declared" });
      const first = keeperWindow.page.items.map((node) => node.id);
      // The last record of the first group on the keeper's page is given the most points: it moves to the top of the page.
      const inFirst = keeperWindow.page.groups![0]!.onPage;
      expect(inFirst).toBeGreaterThan(1);
      const moved = first[inFirst - 1]!;
      act("set", { id: moved, points: 99 });
      const toKeeper = told.filter((update) => update.window === keeperWindow.id);
      expect(toKeeper).toHaveLength(1);
      expect(toKeeper[0]!.order).toEqual(store.listPage(keeper, { kind: "task", limit: 5, arrangement: "declared" }).items.map((node) => node.id));
      expect(toKeeper[0]!.order![0]).toBe(moved);
      expect(toKeeper[0]!.entered).toEqual([]);
      // The guest is not shown points: nothing it is served moved.
      expect(told.filter((update) => update.window === guestWindow.id)).toEqual([]);
      // The first task on the page is done: it leaves the page for the shut group, whose count goes up.
      told.length = 0;
      const done = store.listPage(keeper, { kind: "task", limit: 5, arrangement: "declared" });
      const leaving = done.items[0]!.id;
      const doneBefore = done.groups!.find((group) => group.value === "done")!.count.count;
      act("set", { id: leaving, status: "done" });
      const after = told.find((update) => update.window === keeperWindow.id)!;
      expect(after.left).toContain(leaving);
      expect(after.groups!.find((group) => group.value === "done")!.count.count).toBe(doneBefore + 1);
      expect(told.find((update) => update.window === guestWindow.id)!.left).toContain(leaving);
    });

    it("goes on from where a page ended however the record it ended on moved since, skipping and repeating none that did not move", () => {
      for (const change of [{ points: 0 }, { points: 99 }, { status: "done" }, { status: "dropped" }]) {
        const { store, act } = fixture(makePort());
        const whole = paged(store, keeper, 50).ids;
        const first = store.listPage(keeper, { kind: "task", limit: 3, arrangement: "declared" });
        const ended = first.items.at(-1)!.id;
        act("set", { id: ended, ...change });
        const rest: string[] = [];
        let after = first.cursor;
        while (after) {
          const page = store.listPage(keeper, { kind: "task", limit: 3, arrangement: "declared", after });
          expect(page.lost).toBeUndefined();
          rest.push(...page.items.map((node) => node.id));
          after = page.cursor;
        }
        expect(rest.filter((id) => id !== ended)).toEqual(whole.slice(3));
      }
    });

    it("reads a kind's list in rank order where no arrangement is asked", () => {
      const { store } = fixture(makePort());
      const plain = store.listPage(keeper, { kind: "task", limit: 50 });
      expect(plain.groups).toBeUndefined();
      expect(plain.arranged).toBeUndefined();
      expect(plain.items.map((node) => node.id)).toEqual([...TASKS.map((one) => one.id)].sort());
    });

    it("does not sort by a computed field it cannot work out for the seat, and says so, its groups kept", () => {
      const app = appOf({ sort: { by: "double", direction: "desc" }, group: "status" });
      const { store } = fixture(makePort(), app);
      const page = store.listPage(keeper, { kind: "task", limit: 50, arrangement: "declared" });
      expect(page.unsorted).toBe(true);
      expect(page.groups!.map((group) => group.value)).toEqual(["todo", "doing", "done"]);
    });

    it("reads a kind no list item arranges in rank order, the horizon kept", () => {
      const app = defineApp({ name: "Tasks", schema, mutations: [add, set] as never, policy } as never) as GraviewApp<AnySchema>;
      const { store } = fixture(makePort(), app);
      const page = store.listPage(keeper, { kind: "task", limit: 50, arrangement: "declared" });
      expect(page.groups).toBeUndefined();
      expect(page.items.map((node) => node.id)).toEqual(TASKS.filter((one) => one.status !== "dropped").map((one) => one.id).sort());
    });

    it("is paged through the door with cursors sealed for the arranged list alone", () => {
      const { store } = fixture(makePort());
      const door = windowAskOf(store, { cursorKey: "k".repeat(40), cursorScope: "tasks" });
      const socket = door.connect(keeper);
      const pages: WindowPage[] = [];
      let after: string | undefined;
      do {
        const page = socket.page({ kind: "task", limit: 3, arrangement: "declared", ...(after ? { after } : {}) });
        if (!page.ok) throw new Error(page.words);
        pages.push(page);
        after = page.cursor;
      } while (after);
      expect(pages.flatMap((page) => page.items.map((node) => node.id))).toEqual(paged(store, keeper, 3).ids);
      expect(pages[0]!.groups!.map((group) => group.value)).toEqual(["doing", "todo", "done"]);
      // A cursor of the arranged list is no cursor of the list in rank order, nor the other way round.
      const arranged = socket.page({ kind: "task", limit: 3, arrangement: "declared" });
      const plain = socket.page({ kind: "task", limit: 3 });
      if (!arranged.ok || !plain.ok) throw new Error("a first page is read");
      expect(socket.page({ kind: "task", limit: 3, after: arranged.cursor })).toMatchObject({ ok: false, reason: "invalid" });
      expect(socket.page({ kind: "task", limit: 3, arrangement: "declared", after: plain.cursor })).toMatchObject({ ok: false, reason: "invalid" });
      // A page names no arrangement of its own.
      expect(socket.page({ kind: "task", limit: 3, arrangement: "sort=label" })).toMatchObject({ ok: false, reason: "invalid" });
      // A window on it is told the page's order and its groups.
      const opened = socket.open({ kind: "task", limit: 3, arrangement: "declared" });
      if (!opened.ok) throw new Error(opened.words);
      expect(opened.groups!.map((group) => group.value)).toEqual(["doing", "todo", "done"]);
      door.close();
    });
  });

describe("a list in its declared arrangement through the door, for a seat that sees part of it", () => {
  it("answers alike whether the tasks it may not see are there or not", () => {
    const answers = [false, true].map((withBlue) => {
      const blue = withBlue ? Array.from({ length: 9 }, (_, n) => ({ id: `task-b${n}`, label: `Task ${n}`, status: ["todo", "doing", "done"][n % 3]!, team: "blue", points: 9 - n })) : [];
      const { store } = fixture(memoryPort(), appOf(), [...TASKS.filter((one) => one.team === "red"), ...blue]);
      const door = windowAskOf(store);
      const socket = door.connect(reader);
      const said: unknown[] = [];
      let after: string | undefined;
      do {
        const page = socket.page({ kind: "task", limit: 2, arrangement: "declared", ...(after ? { after } : {}) });
        if (!page.ok) throw new Error(page.words);
        said.push({ ids: page.items.map((node) => node.id), count: page.count, groups: page.groups, more: page.cursor !== undefined });
        after = page.cursor;
      } while (after);
      door.close();
      return said;
    });
    expect(answers[1]).toEqual(answers[0]);
  });
});

describe("a list in its declared arrangement, for a seat whose read is judged record by record under a budget", () => {
  it("arranges the records the seat may see however many it may not see come first", () => {
    const mixed: Principal = { kind: "human", id: "user:mix", roles: ["mixed"] };
    const red = Array.from({ length: 6 }, (_, n) => ({ id: `task-r${n}`, label: `Red ${n}`, status: "todo", team: "red", points: n }));
    const answers = [0, 25].map((hidden) => {
      const blue = Array.from({ length: hidden }, (_, n) => ({ id: `task-a${String(n).padStart(2, "0")}`, label: `Blue ${n}`, status: "todo", team: "blue", points: n }));
      const { store } = fixture(memoryPort(), appOf(), [...blue, ...red], 10);
      const page = store.listPage(mixed, { kind: "task", limit: 50, arrangement: "declared" });
      expect(page.led).toBe("K, judged");
      return { ids: page.items.map((node) => node.id), count: page.count.count, exact: page.count.exact, groups: page.groups?.map((group) => [group.value, group.count.count]) };
    });
    expect(answers[0]!.ids).toHaveLength(6);
    expect(answers[1]).toEqual(answers[0]);
  });
});

describe("a kind the seat sees none of, asked for in its declared arrangement", () => {
  it("is answered as a kind the app does not declare, saying nothing of its list's declaration", () => {
    const { store, memory } = fixture(memoryPort());
    store.commitOps(memory.applyPrimitives([{ op: "add-node", node: { id: "secret-1", kind: "secret", label: "Vault", status: "todo", points: 3 } }] as never, { author: { kind: "system" } as never }).ops as Operation[]);
    expect(store.listPage(keeper, { kind: "secret", limit: 3 }).items).toHaveLength(0);
    const door = windowAskOf(store);
    const socket = door.connect(reader);
    const hidden = socket.page({ kind: "secret", limit: 3, arrangement: "declared" });
    const none = socket.page({ kind: "nosuch", limit: 3, arrangement: "declared" });
    expect(hidden).toEqual(none);
    const opened = [socket.open({ kind: "secret", limit: 3, arrangement: "declared" }), socket.open({ kind: "nosuch", limit: 3, arrangement: "declared" })].map((one) => (one.ok ? { ...one, window: "" } : one));
    expect(opened[0]).toEqual(opened[1]);
    // A seat bounded by another's sight is read record by record, every kind: still nothing of the list's declaration is said.
    const bounded = door.connect({ ...keeper, boundBy: reader } as Principal);
    expect(bounded.page({ kind: "secret", limit: 3, arrangement: "declared" })).toEqual(bounded.page({ kind: "nosuch", limit: 3, arrangement: "declared" }));
    door.close();
  });
});

describe("a list in its declared arrangement over a day turning and a long list", () => {
  it("is read again for a window when the day turns: a record whose date has passed leaves it", () => {
    const slot = defineNode("slot", { fields: z.object({ label: z.string().min(1), until: z.string() }), plural: "Slots", lifecycle: { field: "until", retired: "date" } });
    const slotSchema = createSchema([slot]);
    const addSlot = defineMutation("add-slot", { title: "Add a slot", creates: ["slot"], input: z.object({ id: z.string(), label: z.string(), until: z.string() }), apply(ctx, args) { ctx.addNode({ kind: "slot", ...args } as never); } });
    const app = defineApp({ name: "Slots", schema: slotSchema, mutations: [addSlot] as never, policy: { grants: [{ roles: ["keeper"], mutations: "*" }], sees: [{ roles: ["keeper"], kinds: ["slot"] }] }, viewItems: [{ id: "slots", of: "slot", draws: "list", options: { sort: "until" } }] } as never) as GraviewApp<AnySchema>;
    let now = Date.parse("2026-12-24T10:00:00.000Z");
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
    const store = openPortStore<AnySchema>({ parts: [arrangedLists], port: memoryPort(), app, now: () => NOW, sightClock: () => now });
    for (const [id, until] of [["a", "2026-12-24"], ["b", "2026-12-26"]]) store.commitOps(memory.apply({ name: "add-slot", args: { id, label: id, until } }, { author: keeper }).ops as Operation[]);
    const told: WindowUpdate[] = [];
    portWindows(store).onWindow((update) => told.push(update));
    const window = portWindows(store).openWindow(keeper, { kind: "slot", limit: 10, arrangement: "declared" });
    expect(window.page.items.map((node) => node.id)).toEqual(["a", "b"]);
    now = Date.parse("2026-12-25T10:00:00.000Z");
    portWindows(store).followClock();
    expect(told.find((update) => update.window === window.id)?.left).toEqual(["a"]);
  });

  it("opens a long list grouped but not sorted by name, as the list page opens it", () => {
    const many = Array.from({ length: 45 }, (_, n) => ({ id: `task-${String(n).padStart(2, "0")}`, label: `Task ${String((n * 17) % 45).padStart(2, "0")}`, status: ["todo", "doing"][n % 2]!, team: "red" }));
    const app = appOf({ group: "status" });
    const { memory, store } = fixture(memoryPort(), app, many);
    expect(paged(store, keeper, 7).ids).toEqual(inMemory(memory, app, keeper).ids);
    expect(paged(store, keeper, 7).ids).not.toEqual([...many.map((one) => one.id)]);
  });
});

describe("an arranged list's cursor", () => {
  for (const direction of ["asc", "desc"] as const)
    it(`pages once through records whose long names begin alike, ${direction === "asc" ? "A to Z" : "Z to A"}`, () => {
      const alike = ["a", "b", "c", "d"].map((end, n) => ({ id: `task-${n}`, label: `${"x".repeat(125)}${end}`, status: "todo", team: "red" }));
      const { memory, store } = fixture(memoryPort(), appOf({ sort: { by: "label", direction } }), alike);
      const got = paged(store, keeper, 1);
      expect(got.pages.length).toBeLessThan(10);
      expect(got.ids).toEqual(inMemory(memory, appOf({ sort: { by: "label", direction } }), keeper).ids);
    });

  it("fits one block of a sealed cursor however long the text a page ended on sorts by, and pages on past it", () => {
    const long = Array.from({ length: 6 }, (_, n) => ({ id: `task-${n}`, label: `${"\u0001".repeat(300)}${"é".repeat(200)} ${n}`, status: "todo", team: "red" }));
    const app = appOf({ sort: "label" });
    const { store } = fixture(memoryPort(), app, long);
    const door = windowAskOf(store);
    const socket = door.connect(keeper);
    const lengths = new Set<number>();
    const ids: string[] = [];
    let after: string | undefined;
    do {
      const page = socket.page({ kind: "task", limit: 2, arrangement: "declared", ...(after ? { after } : {}) });
      if (!page.ok) throw new Error(page.words);
      ids.push(...page.items.map((node) => node.id));
      after = page.cursor;
      if (after) lengths.add(after.length);
    } while (after);
    expect(ids.sort()).toEqual(long.map((one) => one.id).sort());
    expect(lengths.size).toBe(1);
    door.close();
  });
});
