import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { search, type SearchResult } from "../../src/search.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { formatKey, type StoragePort } from "../../src/storage/port.js";
import { decodeKey, encodeNumber } from "../../src/storage/key.js";
import { WORDS_KEY } from "../../src/storage/kept.js";
import { layout } from "../../src/storage/layouts.js";
import { indexesToRebuild, stepIndexRebuild } from "../../src/storage/format-steps.js";
import { windowAskOf } from "../../src/storage/window-ask.js";
import { find, historyPage } from "../../src/storage/history.js";

/*
 * WORDS FOUND THROUGH THE PORT ARE ONLY WHAT ITS SEAT SEES (Graview HQ
 * feature:f-port-words-search, and feature:f-page-opens-on-windows piece 4).
 * An app served through its storage port answers a search box as the
 * memory store answers it (`search`): the same hits, in the same order,
 * for the same reasons, counted alike, read by the words index T where it
 * is built and from the kinds' records where it is not. A reader who sees
 * team A's tasks, and never their memo, is answered of a word only team
 * B's task holds, or only a memo holds, as of a word nobody wrote: no hit,
 * no count, no rank, no record named. Through the memory port and the
 * SQLite port alike.
 */

const installation = declareInstallation({ roles: ["keeper", "reader"], admin: "keeper" });
const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]), team: z.enum(["a", "b"]), memo: z.string().optional() }),
  edges: { twin: { to: ["task"], cardinality: "one" } },
  plural: "Tasks",
});
const secret = defineNode("secret", { fields: z.object({ label: z.string().min(1) }), plural: "Secrets" });
const schema = createSchema([task, secret, ...installation.kinds]);

const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string().min(1), team: z.enum(["a", "b"]), memo: z.string().optional(), twin: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.label, status: "open", team: args.team, ...(args.memo !== undefined ? { memo: args.memo } : {}) } as never);
    if (args.twin) ctx.addEdge({ kind: "twin", from: args.id, to: args.twin } as never);
  },
});
const relabel = defineMutation("relabel", {
  title: "Relabel",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["task"]), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
const closeTask = defineMutation("close-task", {
  title: "Close",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["status"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: "closed" } as never);
  },
});
const removeTask = defineMutation("remove-task", {
  title: "Remove",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
const fileSecret = defineMutation("file-secret", {
  title: "File a secret",
  creates: ["secret"],
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "secret", label: args.label } as never);
  },
});
const MUTATIONS = [addTask, relabel, closeTask, removeTask, fileSecret];
const policy = installation.withPolicy({
  grants: [
    { roles: ["keeper"], mutations: "*" },
    { roles: ["reader"], mutations: ["relabel", "close-task"] },
  ],
  sees: [
    { roles: ["keeper"], kinds: ["task", "secret", ...installation.kinds.map((kind) => kind.kind)] },
    { roles: ["reader"], kinds: ["task"], where: { field: "team", is: ["a"] }, fields: ["label", "status", "team"] },
  ],
});
const app = defineApp({ name: "teams", schema, mutations: [...MUTATIONS, ...installation.mutations] as never, policy });

const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const NOW = "2026-12-29T10:00:00.000Z";

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

interface Fixture {
  readonly store: PortStore<AnySchema>;
  readonly memory: Store<AnySchema>;
  readonly port: StoragePort;
  act(name: string, args: Record<string, unknown>): void;
}

/** Team A's tasks a1 (twinned with b1), a2 and a3; team B's b1, the payroll; a secret. Each memo is the keeper's alone. */
function teams(port: StoragePort): Fixture {
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
  const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW });
  const act = (name: string, args: Record<string, unknown>) => store.commitOps(memory.apply({ name, args }, { author: keeper }).ops as Operation[]);
  act("add-task", { id: "task-b1", label: "Payroll run", team: "b", memo: "Quarterly ledger" });
  act("add-task", { id: "task-a1", label: "Sweep the hall", team: "a", memo: "Codeword marigold", twin: "task-b1" });
  act("add-task", { id: "task-a2", label: "Lock up", team: "a" });
  act("add-task", { id: "task-a3", label: "Sweep the yard", team: "a" });
  act("add-task", { id: "task-a4", label: "Gone soon", team: "a" });
  act("close-task", { id: "task-a2" });
  act("relabel", { id: "task-a3", label: "Sweep the courtyard" });
  act("remove-task", { id: "task-a4" });
  act("file-secret", { id: "secret-1", label: "Vault code" });
  return { store, memory, port, act };
}

const QUERIES = ["sweep", "eep", "all", "Sweep-the", "SWEEP", "hall.", "a1", "#task", "swe", "sweep hall", "payroll", "ledger", "marigold", "vault", "lock up", "lockup", "lok", "swep", "hall sweep", "courtyard", "yard", "gone", "task-a1", "team:a", "status:closed", "kind:task", "tasks", "secrets", "sweep status:open", "is:past", "", "zzzz"];

/** What a search says, as the port's answer and the memory store's are compared: the result, without what the port adds. */
const said = (result: SearchResult) => ({ hits: result.hits, words: result.words, conditions: result.conditions, searched: result.searched, byKind: result.byKind, total: result.total, matched: result.matched, ...(result.stopped ? { stopped: result.stopped } : {}) });

describe.each(PORTS)("words found through %s", (_, makePort) => {
  it("are found as the memory store finds them, for the keeper and for the reader, read by the words index", () => {
    const { store, memory } = teams(makePort());
    for (const seat of [keeper, reader])
      for (const query of QUERIES) {
        const found = find(store, seat, query, { from: ["task-a1"] });
        // T is read for the keeper, who sees every task and field; for the reader, whose sight keeps some, each task is read itself.
        expect(found.byWords, query).toBe(seat === keeper && /\w/.test(found.words));
        expect(said(found), `${seat.roles![0]}: "${query}"`).toEqual(said(search(memory, query, { principal: seat, from: ["task-a1"] })));
      }
  });

  it("never match, count or name a record the reader may not see, nor a field its sight keeps", () => {
    const { store } = teams(makePort());
    const nobody = said(find(store, reader, "zzzz"));
    for (const query of ["payroll", "ledger", "marigold", "vault", "codeword"]) {
      const found = find(store, reader, query);
      expect(found.total, query).toBe(0);
      expect(found.matched, query).toEqual([]);
      expect(JSON.stringify({ ...found, words: undefined, conditions: undefined }), query).not.toMatch(/task-b1|secret-1|Payroll|Vault|marigold/i);
      expect({ ...said(found), words: "zzzz" }).toEqual({ ...nobody, words: "zzzz" });
    }
    // The keeper finds each.
    expect(find(store, keeper, "marigold").matched).toEqual(["task-a1"]);
    expect(find(store, keeper, "payroll").matched).toEqual(["task-b1"]);
    expect(find(store, keeper, "vault").matched).toEqual(["secret-1"]);
  });

  it("find a record by its words as it reads now, and never by words it no longer holds", () => {
    const { store, memory, act } = teams(makePort());
    act("relabel", { id: "task-a1", label: "Mop the hall" });
    for (const query of ["sweep", "mop", "hall", "sweep hall", "gone"]) expect(said(find(store, reader, query)), query).toEqual(said(search(memory, query, { principal: reader })));
    expect(find(store, reader, "mop").matched).toEqual(["task-a1"]);
    expect(find(store, reader, "gone").matched).toEqual([]);
  });

  it("read a port written before the words index from the kinds' records, as the memory store reads them, and by the index once its steps have built it", () => {
    const { store, memory, port } = teams(makePort());
    const reference = wordsOf(port);
    // A port written before T: none of it, and its format unsaid.
    port.batch([...layout.T.allWords().map((range) => ({ deleteRange: range })), { delete: formatKey("T") }]);
    store.formatsMoved();
    expect(indexesToRebuild(store)).toContain("T");
    for (const seat of [keeper, reader])
      for (const query of QUERIES) {
        const found = find(store, seat, query);
        expect(found.byWords).toBe(false);
        expect(said(found), `${seat.roles![0]}: "${query}"`).toEqual(said(search(memory, query, { principal: seat })));
      }
    let steps = 0;
    while (indexesToRebuild(store).includes("T") && steps++ < 100) stepIndexRebuild(store, { limit: 2 });
    expect(steps).toBeGreaterThan(2);
    expect(wordsOf(port)).toEqual(reference);
    for (const query of QUERIES) {
      const found = find(store, keeper, query);
      expect(found.byWords).toBe(/\w/.test(found.words));
      expect(said(found), query).toEqual(said(search(memory, query, { principal: keeper })));
    }
  });

  it("read a port whose words were written under other words than the app's records read now from the records, until the steps build them again", () => {
    const { store, memory, port } = teams(makePort());
    const reference = wordsOf(port);
    // Kept under another declaration's words: a stray posting, and the print it was written under.
    port.batch([
      { put: layout.T.posting("task", "label", "stray", "task-a2"), value: new Uint8Array(0) },
      { put: layout.T.term("task", "label", "stray"), value: new Uint8Array(0) },
      { put: layout.T.posting("task", "label", "payrolls", "task-a1"), value: new Uint8Array(0) },
      { put: formatKey("T"), value: encodeNumber(2) },
      { put: WORDS_KEY, value: new TextEncoder().encode("[0]") },
    ]);
    store.formatsMoved();
    expect(find(store, keeper, "stray").byWords).toBe(false);
    expect(said(find(store, reader, "stray"))).toEqual(said(search(memory, "stray", { principal: reader })));
    expect(find(store, reader, "stray").matched).toEqual([]);
    let steps = 0;
    while (indexesToRebuild(store).includes("T") && steps++ < 100) stepIndexRebuild(store, { limit: 4 });
    expect(wordsOf(port)).toEqual(reference);
    expect(find(store, keeper, "stray").byWords).toBe(true);
    expect(find(store, reader, "stray").matched).toEqual([]);
  });

  it("build the words index again from the start where the app's words change while its steps go on", () => {
    const { port } = teams(makePort());
    // T kept under the app before, stale under a third: its steps begun under the one, then the app changed to the other.
    const relabeled = (prefix: string) => {
      const kind = defineNode("task", { ...task, label: new Function("node", `return ${JSON.stringify(prefix)} + " " + node.label`) as never });
      return defineApp({ name: "teams", schema: createSchema([kind, secret, ...installation.kinds]), mutations: [...MUTATIONS, ...installation.mutations] as never, policy });
    };
    const open = (prefix: string) => openPortStore<AnySchema>({ port, app: relabeled(prefix) as never, now: () => NOW });
    const first = open("Job");
    expect(indexesToRebuild(first)).toContain("T");
    stepIndexRebuild(first, { limit: 1 });
    stepIndexRebuild(first, { limit: 1 });
    const second = open("Chore");
    let steps = 0;
    while (indexesToRebuild(second).includes("T") && steps++ < 100) stepIndexRebuild(second, { limit: 2 });
    const fresh = memoryPort();
    teams(fresh);
    const rebuilt = open("Chore");
    const freshStore = openPortStore<AnySchema>({ port: fresh, app: relabeled("Chore") as never, now: () => NOW });
    while (indexesToRebuild(freshStore).includes("T")) stepIndexRebuild(freshStore);
    expect(wordsOf(port)).toEqual(wordsOf(fresh));
    expect(find(rebuilt, keeper, "chore").total).toBe(4);
    expect(find(rebuilt, keeper, "job").total).toBe(0);
  });

  it("answer a reader alike, budget and all, whatever words the records it may not see hold", () => {
    const plain = teams(makePort());
    const telling = teams(makePort());
    telling.act("add-task", { id: "task-b2", label: "Layoff list", team: "b", memo: "Layoff sweep" });
    plain.act("add-task", { id: "task-b2", label: "Quiet list", team: "b", memo: "Nothing here" });
    for (const query of ["layoff", "layoff sweep", "sweep", "layof", "lay"])
      for (const budget of [1, 2, 3, 5, 8, 100]) expect(said(find(telling.store, reader, query, { budget })), `${query}, ${budget}`).toEqual(said(find(plain.store, reader, query, { budget })));
  });

  it("say where they stopped once their budget is spent, and match nothing past it", () => {
    const { store } = teams(makePort());
    const found = find(store, keeper, "sweep", { budget: 2 });
    expect(found.stopped).toBeDefined();
    expect(found.total).toBeLessThanOrEqual(1);
    expect(find(store, keeper, "sweep").stopped).toBeUndefined();
  });

  it("write nothing", () => {
    const { store } = teams(makePort());
    const written = store.rows.written;
    const head = store.head;
    for (const query of QUERIES) find(store, reader, query);
    expect(store.rows.written).toBe(written);
    expect(store.head).toBe(head);
  });
});


describe.each(PORTS)("words found, and history paged, through the door a page asks %s by", (_, makePort) => {
  it("answer as the store answers the seat, its matches held to a window's page", () => {
    const { store } = teams(makePort());
    const socket = windowAskOf(store, { limits: { windowPage: 1, asksPerSecond: 100 } }).connect(reader);
    const found = socket.find({ words: "sweep", limit: 10, from: ["task-a1", "task-b1"] });
    const own = find(store, reader, "sweep", { limit: 1, from: ["task-a1", "task-b1"] });
    expect(found).toEqual({ ok: true, asOf: 0, hits: own.hits, words: own.words, conditions: own.conditions, searched: own.searched, byKind: own.byKind, total: own.total, matched: own.matched.slice(0, 1), moreMatched: true });
    expect(socket.find({ words: "payroll" })).toMatchObject({ ok: true, total: 0, matched: [], hits: [] });
    const page = socket.history({ limit: 2 });
    const ownPage = historyPage(store, reader, { limit: 2 });
    expect(page).toEqual({ ok: true, asOf: 0, ops: ownPage.ops, earlier: ownPage.earlier });
    expect(socket.history({ before: ownPage.earlier, limit: 2 })).toEqual({ ok: true, asOf: 0, ops: historyPage(store, reader, { before: ownPage.earlier!, limit: 2 }).ops, earlier: ownPage.earlier! - 2, later: ownPage.earlier });
    // Forward from a seq, as an export reads it: a page's `later` asks for the one after it.
    expect(socket.history({ from: 0, limit: 2 })).toEqual({ ok: true, asOf: 0, ops: historyPage(store, reader, { from: 0, limit: 2 }).ops, later: 2 });
  });

  it("refuse what is not a find or a page of history, and hold a socket to its asks", () => {
    const { store } = teams(makePort());
    const socket = windowAskOf(store, { limits: { asksPerSecond: 100 } }).connect(reader);
    for (const asked of [undefined, "sweep", { words: 3 }, { words: "x".repeat(501) }, { words: "a", kinds: "task" }, { words: "a", limit: 0 }, { words: "a", from: Array.from({ length: 65 }, () => "task-a1") }, { words: "a", archived: "yes" }]) expect(socket.find(asked)).toMatchObject({ ok: false, reason: "invalid" });
    for (const asked of ["x", { before: -1 }, { from: -1 }, { from: 0.5 }, { limit: 1.5 }]) expect(socket.history(asked)).toMatchObject({ ok: false, reason: "invalid" });
    const slow = windowAskOf(store, { limits: { asksPerSecond: 4 }, now: () => 0 }).connect(reader);
    expect(slow.find({ words: "sweep" })).toMatchObject({ ok: true });
    expect(slow.find({ words: "sweep" })).toMatchObject({ ok: false, reason: "limit" });
  });
});

/** Every entry of the words index T. */
function wordsOf(port: StoragePort): string[] {
  return layout.T.allWords().flatMap((range) => [...port.scan({ ...range, limit: Number.MAX_SAFE_INTEGER })].map(([key]) => JSON.stringify(decodeKey(key))));
}
