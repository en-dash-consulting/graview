import { createSchema, defineApp, defineNode, Graph, PUBLISH, Store, type AnySchema, type GraphSnapshot, type Operation, type Policy, type Principal } from "@graview/core";
import { bindPerson, hostSeat, rebindPerson, unbindPerson } from "@graview/core/binding";
import { sightKeyOf } from "@graview/core/seat";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, cursorAt, heldDigestOf, keptOf, liveProtocol, SEAT_HEADERS, type CopyDropped, type KeptCopy } from "../../src/index.js";

/**
 * A PAGE OPENS ON ITS COPY AND ONLY THE CHANGES SINCE (Graview HQ
 * feature:f-page-keeps-its-copy, part 3).
 *
 * A page that kept what its seat was served opens again by saying what its
 * copy is of — the cursor it ends at, the declaration version, the key of
 * what the seat was judged under — and is sent only the ops since, when
 * those bring the copy to exactly what the seat is served now. Whenever the
 * seat's sight narrowed in a way no op it is served says — a role dropped,
 * a binding moved, a record that left a sight it follows, holds through a
 * relation, or matched by its own fields, a reader of what was published, a
 * field hidden, the ops behind the horizon, the declaration changed, another
 * person on the same browser — it is sent the whole state instead, and why,
 * so the page drops its copy. A delta never shows a seat anything the whole
 * state would not.
 */
const room = defineNode("room", { fields: z.object({ title: z.string(), open: z.boolean() }) });
const thread = defineNode("thread", { fields: z.object({ title: z.string(), room: z.string().optional() }) });
const note = defineNode("note", { fields: z.object({ title: z.string(), thread: z.string().optional() }) });
const memo = defineNode("memo", { fields: z.object({ title: z.string() }) });
const task = defineNode("task", { fields: z.object({ title: z.string(), status: z.string(), cost: z.string().optional() }) });
const person = defineNode("person", { people: true, label: (node: { name: string }) => node.name, fields: z.object({ name: z.string() }) } as never);
const secret = defineNode("secret", { fields: z.object({ title: z.string() }), edges: { heldBy: { to: ["person"], cardinality: "many" } } });
const schema = createSchema([room, thread, note, memo, task, person, secret]) as unknown as AnySchema;

const policy: Policy = {
  grants: [{ roles: "*", mutations: "*" }],
  sees: [
    { roles: ["reader", "editor"], kinds: ["room"], where: { field: "open", is: [true] } },
    { roles: ["reader", "editor"], kinds: ["thread"], follows: "room" },
    { roles: ["reader", "editor"], kinds: ["note"], follows: "thread" },
    { roles: ["editor"], kinds: ["memo"] },
    { roles: ["reader", "editor"], kinds: ["task"], where: { field: "status", is: ["open"] } },
    { roles: ["reader", "editor", "member"], kinds: ["person"] },
    { roles: ["member"], kinds: ["secret"], via: "heldBy" },
  ],
};
const host: Principal = hostSeat({ id: "host" });
const ada: Principal = { kind: "human", id: "ada", roles: ["reader", "editor"] };
const adaReader: Principal = { ...ada, roles: ["reader"] };
const bo: Principal = { kind: "human", id: "bo", roles: ["reader", "editor"] };
const mia: Principal = { kind: "human", id: "acct-mia", roles: ["member"] };

function made(sights: Policy = policy): Store<AnySchema> {
  return new Store<AnySchema>({
    schema,
    policy: sights,
    snapshot: {
      nodes: [
        { id: "room:r", kind: "room", title: "Room", open: true },
        { id: "thread:t", kind: "thread", title: "Thread", room: "room:r" },
        { id: "note:n", kind: "note", title: "Note", thread: "thread:t" },
        { id: "memo:m", kind: "memo", title: "Editors only" },
        { id: "task:a", kind: "task", title: "Paint", status: "open", cost: "40" },
        { id: "person:mia", kind: "person", name: "Mia" },
        { id: "person:other", kind: "person", name: "Other" },
        { id: "secret:s", kind: "secret", title: "Mia's secret" },
      ] as never,
      edges: [{ kind: "heldBy", from: "secret:s", to: "person:mia" }],
    },
  });
}

const write = (store: Store<AnySchema>, primitives: readonly unknown[]) => store.applyPrimitives(primitives as never, { author: host });
const rename = (store: Store<AnySchema>, id: string, title: string) => write(store, [{ op: "patch-node", id, before: { title: (store.graph.getNode(id) as unknown as { title: string }).title }, after: { title } }]);

/** What a page keeps after it was served the whole state: the snapshot, where it ends, and the keys it was served under. */
function keep(live: ReturnType<typeof liveProtocol>, seat: Principal): { snapshot: GraphSnapshot; kept: KeptCopy } {
  const body = live.state({ seat, via: "web", opFormat: 3 }).body as { snapshot: GraphSnapshot; cursor: string; sight: string; version: number };
  const since = Number.parseInt(body.cursor.slice(1), 36) - 1;
  return { snapshot: body.snapshot, kept: { since, doc: body.version, sight: body.sight, held: heldDigestOf(body.snapshot) } };
}

const opened = (live: ReturnType<typeof liveProtocol>, seat: Principal, kept: KeptCopy) => live.state({ seat, via: "web", opFormat: 3, kept }).body as { since?: Operation[]; through?: string; dropped?: CopyDropped; snapshot?: GraphSnapshot; sight: string };
const whole = (live: ReturnType<typeof liveProtocol>, seat: Principal) => (live.state({ seat, via: "web", opFormat: 3 }).body as { snapshot: GraphSnapshot }).snapshot;

const folded = (from: GraphSnapshot, ops: readonly Operation[]): GraphSnapshot => {
  const graph = Graph.from(schema, from as never, { validate: false });
  for (const op of ops) graph.applyPrimitives(op.primitives);
  return graph.snapshot() as GraphSnapshot;
};
const sorted = (snapshot: GraphSnapshot) => ({ nodes: [...snapshot.nodes].sort((a, b) => a.id.localeCompare(b.id)), edges: [...snapshot.edges].map((edge) => JSON.stringify(edge)).sort() });

describe("a page that opens on its copy", () => {
  it("is sent only the ops since when nothing left its seat's sight, and they bring it to the whole state", () => {
    const store = made();
    const live = liveProtocol({ store, version: 1 });
    const copy = keep(live, ada);
    rename(store, "note:n", "Note, renamed");
    write(store, [{ op: "add-node", node: { id: "thread:u", kind: "thread", title: "Another", room: "room:r" } }]);
    // Something the seat never saw moves too: it is withheld in place, never shown.
    write(store, [{ op: "patch-node", id: "task:a", before: { status: "open" }, after: { status: "open" } }]);
    const answer = opened(live, ada, copy.kept);
    expect(answer.dropped).toBeUndefined();
    expect(answer.snapshot).toBeUndefined();
    expect(answer.since?.length).toBe(3);
    expect(answer.through).toBe(cursorAt(store.log.length - 1));
    expect(sorted(folded(copy.snapshot, answer.since!))).toEqual(sorted(whole(live, ada)));
  });

  it("is sent the whole state when a role was dropped", () => {
    const store = made();
    const live = liveProtocol({ store, version: 1 });
    const copy = keep(live, ada);
    expect(copy.snapshot.nodes.some((node) => node.id === "memo:m")).toBe(true);
    const answer = opened(live, adaReader, copy.kept);
    expect(answer.dropped).toBe("sight");
    expect(answer.since).toBeUndefined();
    expect(answer.snapshot!.nodes.some((node) => node.id === "memo:m")).toBe(false);
  });

  it("is sent the whole state when the seat's binding moved", () => {
    const store = made();
    bindPerson(store, mia, "person:mia", { author: host });
    const live = liveProtocol({ store, version: 1 });
    const copy = keep(live, mia);
    expect(copy.snapshot.nodes.some((node) => node.id === "secret:s")).toBe(true);
    const moved = new Store<AnySchema>({ schema, policy, snapshot: store.snapshot() as never, log: store.log.all() as never });
    rebindPerson(store, mia, "person:other", { author: host });
    const answer = opened(live, mia, copy.kept);
    expect(answer.dropped).toBe("sight");
    expect(answer.snapshot!.nodes.some((node) => node.id === "secret:s")).toBe(false);
    // And a binding ended.
    unbindPerson(moved, mia, { author: host });
    const ended = opened(liveProtocol({ store: moved, version: 1 }), mia, copy.kept);
    expect(ended.dropped).toBe("sight");
    expect(ended.snapshot!.nodes.some((node) => node.id === "secret:s")).toBe(false);
  });

  it("is sent the whole state when a record left a sight it follows", () => {
    const store = made();
    const live = liveProtocol({ store, version: 1 });
    const copy = keep(live, ada);
    // An op on the room alone, which the seat is no longer served: the thread and the note leave with it.
    write(store, [{ op: "patch-node", id: "room:r", before: { open: true }, after: { open: false } }]);
    const answer = opened(live, ada, copy.kept);
    expect(answer.dropped).toBe("sight");
    expect(answer.snapshot!.nodes.map((node) => node.id)).not.toContain("note:n");
  });

  it("is sent the whole state when a record left the sight a relation gave", () => {
    const store = made();
    bindPerson(store, mia, "person:mia", { author: host });
    const live = liveProtocol({ store, version: 1 });
    const copy = keep(live, mia);
    expect(copy.snapshot.nodes.some((node) => node.id === "secret:s")).toBe(true);
    write(store, [{ op: "remove-edge", edge: { kind: "heldBy", from: "secret:s", to: "person:mia" } }]);
    const answer = opened(live, mia, copy.kept);
    expect(answer.dropped).toBe("sight");
    expect(answer.snapshot!.nodes.some((node) => node.id === "secret:s")).toBe(false);
  });

  it("is sent the whole state when a record's own change took it from sight", () => {
    const store = made();
    const live = liveProtocol({ store, version: 1 });
    const copy = keep(live, ada);
    write(store, [{ op: "patch-node", id: "task:a", before: { status: "open" }, after: { status: "done" } }]);
    const answer = opened(live, ada, copy.kept);
    expect(answer.dropped).toBe("sight");
    expect(answer.snapshot!.nodes.some((node) => node.id === "task:a")).toBe(false);
  });

  it("is sent the whole state when a field is hidden from the seat", () => {
    const store = made();
    const live = liveProtocol({ store, version: 1 });
    const copy = keep(live, ada);
    expect(copy.snapshot.nodes.find((node) => node.id === "task:a")).toHaveProperty("cost", "40");
    const hiding: Policy = { ...policy, sees: policy.sees!.map((sight) => (sight.kinds.includes("task") ? { ...sight, hide: ["cost"] } : sight)) };
    const narrowed = new Store<AnySchema>({ schema, policy: hiding, snapshot: store.snapshot() as never, log: store.log.all() as never });
    const answer = opened(liveProtocol({ store: narrowed, version: 1 }), ada, copy.kept);
    expect(answer.dropped).toBe("sight");
    expect(answer.snapshot!.nodes.find((node) => node.id === "task:a")).not.toHaveProperty("cost");
  });

  it("is sent the whole state once the ops after it are behind the horizon", () => {
    const store = made();
    const live = liveProtocol({ store, version: 1 });
    const copy = keep(live, ada);
    rename(store, "note:n", "One");
    rename(store, "note:n", "Two");
    store.compact(store.checkpoint({ seq: store.log.length - 1 })!);
    expect(opened(live, ada, copy.kept).dropped).toBe("horizon");
  });

  it("is sent the whole state when the op it ends with is not the one this log holds there", () => {
    const store = made();
    const live = liveProtocol({ store, version: 1 });
    rename(store, "note:n", "One");
    const copy = keep(live, ada);
    expect(opened(live, ada, { ...copy.kept, last: store.log.all().at(-1)!.id }).dropped).toBeUndefined();
    expect(opened(live, ada, { ...copy.kept, last: "op-of-another-log" }).dropped).toBe("horizon");
    expect(opened(live, ada, { ...copy.kept, since: store.log.length + 4 }).dropped).toBe("horizon");
  });

  it("is sent the whole state when the declaration changed", () => {
    const store = made();
    const copy = keep(liveProtocol({ store, version: 1 }), ada);
    expect(opened(liveProtocol({ store, version: 2 }), ada, copy.kept).dropped).toBe("doc");
    expect(opened(liveProtocol({ store, version: 2 }), ada, { since: copy.kept.since, ...(copy.kept.sight ? { sight: copy.kept.sight } : {}) }).dropped).toBe("doc");
    // And one that does not say what it holds is never sent ops.
    expect(opened(liveProtocol({ store, version: 1 }), ada, { since: copy.kept.since, doc: 1, ...(copy.kept.sight ? { sight: copy.kept.sight } : {}) }).dropped).toBe("sight");
  });

  it("is sent the whole state when another person opens it on the same browser", () => {
    const store = made();
    const live = liveProtocol({ store, version: 1 });
    const copy = keep(live, ada);
    expect(opened(live, bo, copy.kept).dropped).toBe("sight");
    expect(opened(live, bo, { since: copy.kept.since, doc: 1 }).dropped).toBe("sight");
  });

  it("is sent the whole state when the seat reads what was published", () => {
    const task2 = defineNode("task", { fields: z.object({ title: z.string() }) });
    const published = createSchema([task2]) as unknown as AnySchema;
    const store = new Store<AnySchema>({ schema: published, policy: { roles: ["editor", "visitor"], grants: [{ roles: ["editor"], mutations: "*" }] }, publishing: { mode: "on-publish", working: ["editor"] }, snapshot: { nodes: [{ id: "task:one", kind: "task", title: "One" }], edges: [] } as never });
    const editor: Principal = { kind: "human", id: "eve", roles: ["editor"] };
    const visitor: Principal = { kind: "human", id: "vic", roles: ["visitor"] };
    store.apply({ name: PUBLISH, args: {} } as never, { author: editor });
    const live = liveProtocol({ store, version: 1 });
    const copy = keep(live, visitor);
    store.applyPrimitives([{ op: "add-node", node: { id: "task:two", kind: "task", title: "Two" } }] as never, { author: editor });
    const answer = opened(live, visitor, copy.kept);
    expect(answer.dropped).toBe("published");
    expect(answer.snapshot!.nodes.map((node) => node.id)).toEqual(["task:one"]);
    // A collaborator is served the head, and is sent the ops since.
    const working = keep(live, editor);
    store.applyPrimitives([{ op: "add-node", node: { id: "task:three", kind: "task", title: "Three" } }] as never, { author: editor });
    expect(opened(live, editor, working.kept).dropped).toBeUndefined();
  });

  it("is sent the whole state where the clock moves sight", () => {
    const timed = defineNode("event", { fields: z.object({ title: z.string(), ends: z.string() }) });
    const clocked = createSchema([timed]) as unknown as AnySchema;
    const store = new Store<AnySchema>({ schema: clocked, policy: { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["reader"], kinds: ["event"], where: { field: "ends", after: "now" } }] }, snapshot: { nodes: [{ id: "event:e", kind: "event", title: "Fair", ends: "2999-01-01T00:00:00.000Z" }], edges: [] } as never });
    const live = liveProtocol({ store, version: 1 });
    const copy = keep(live, adaReader);
    store.applyPrimitives([{ op: "patch-node", id: "event:e", before: { title: "Fair" }, after: { title: "The fair" } }] as never, { author: host });
    expect(opened(live, adaReader, copy.kept).dropped).toBe("sight");
  });

  it("says the key of what the seat is judged under with every whole state, as the store computes it", () => {
    const store = made();
    const live = liveProtocol({ store, version: 1 });
    expect((live.state({ seat: ada, via: "web" }).body as { sight: string }).sight).toBe(sightKeyOf(store, ada));
    expect(sightKeyOf(store, ada)).toMatch(/^[0-9a-f]{16}$/);
  });

  it("is read from the address a page asks, and answered over HTTP", async () => {
    expect(keptOf("/graview/state?since=s5&doc=3&sight=abcdef0123456789&held=0123456789abcdef&last=op9")).toEqual({ since: 4, doc: 3, sight: "abcdef0123456789", held: "0123456789abcdef", last: "op9" });
    expect(keptOf(`/graview/state?since=s5&doc=3&sight=k&held=h&back=${encodeURIComponent(JSON.stringify({ "note:n": ["title"] }))}`)?.back).toEqual({ "note:n": ["title"] });
    // A held-back list named badly holds nothing that could be checked.
    expect(keptOf("/graview/state?since=s5&doc=3&sight=k&held=h&back=%5B1%5D")?.held).toBeUndefined();
    expect(keptOf("/graview/state")).toBeUndefined();
    expect(keptOf("/graview/state?since=nonsense")).toBeUndefined();
    const store = made();
    const app = defineApp({ name: "copies", schema, mutations: [], policy, version: 1 } as never);
    const served = await createStoreHandler({ app, store, trustSeatHeaders: true } as never);
    const headers = { [SEAT_HEADERS.seat]: "ada", [SEAT_HEADERS.roles]: "reader,editor" };
    const first = (await (await served.handle(new Request("http://store/graview/state?opFormat=3", { headers }))).json()) as { cursor: string; sight: string; version: number };
    rename(store, "note:n", "Over the wire");
    const held = heldDigestOf((first as unknown as { snapshot: GraphSnapshot }).snapshot);
    const again = (await (await served.handle(new Request(`http://store/graview/state?opFormat=3&since=${first.cursor}&doc=${first.version}&sight=${first.sight}&held=${held}`, { headers }))).json()) as { since?: Operation[]; snapshot?: unknown };
    expect((again as { dropped?: string }).dropped).toBeUndefined();
    expect(again.snapshot).toBeUndefined();
    expect(again.since?.length).toBe(1);
    const reader = (await (await served.handle(new Request(`http://store/graview/state?opFormat=3&since=${first.cursor}&doc=${first.version}&sight=${first.sight}&held=${held}`, { headers: { ...headers, [SEAT_HEADERS.roles]: "reader" } }))).json()) as { dropped?: string; snapshot?: unknown };
    expect(reader.dropped).toBe("sight");
    await served.close();
  });

  it("is sent the whole state when its log was restored and grew again, though its cursor and ids line up", () => {
    const seed = made().snapshot();
    const before = new Store<AnySchema>({ schema, policy, snapshot: seed as never });
    write(before, [{ op: "patch-node", id: "task:a", before: { title: "Paint" }, after: { title: "Pasted by mistake" } }]);
    const copy = keep(liveProtocol({ store: before, version: 1 }), ada);
    // Restored to before that op, and grown again to past where the copy ends: the same seqs, the same op ids.
    const restored = new Store<AnySchema>({ schema, policy, snapshot: seed as never });
    rename(restored, "note:n", "One");
    rename(restored, "note:n", "Two");
    expect(restored.log.all()[0]!.id).toBe(before.log.all()[0]!.id);
    const answer = opened(liveProtocol({ store: restored, version: 1 }), ada, { ...copy.kept, last: before.log.all()[0]!.id });
    expect(answer.dropped).toBe("sight");
    expect(JSON.stringify(answer)).not.toContain("Pasted by mistake");
  });

  it("is sent only the ops since while it still holds long text back, as the host sent it", () => {
    const long = `A long note, ${"with many words in it ".repeat(30)}and an end.`;
    const store = made();
    write(store, [{ op: "patch-node", id: "note:n", before: { title: "Note" }, after: { title: long } }]);
    const live = liveProtocol({ store, version: 1, openDeferAbove: 300 });
    const body = live.state({ seat: ada, via: "web", opFormat: 3 }).body as { snapshot: GraphSnapshot; cursor: string; sight: string; deferred?: Record<string, readonly string[]> };
    expect(body.deferred?.["note:n"]).toEqual(["title"]);
    const held = heldDigestOf(body.snapshot, undefined, (id, field) => body.deferred?.[id]?.includes(field) === true, (text) => text);
    rename(store, "thread:t", "Thread, renamed");
    const since = Number.parseInt(body.cursor.slice(1), 36) - 1;
    const answer = opened(live, ada, { since, doc: 1, sight: body.sight, held, back: body.deferred! });
    expect(answer.dropped).toBeUndefined();
    expect(answer.since).toHaveLength(1);
    // Said as held whole, it holds only its first words: the whole state.
    expect(opened(live, ada, { since, doc: 1, sight: body.sight, held: heldDigestOf(body.snapshot) }).dropped).toBe("sight");
  });

  it("is sent the whole state when a long text it holds whole differs only past its first words", () => {
    const long = `The plan for painting the hall, ${"with every step the crew will take ".repeat(10)}to the end.`;
    const seed = made().snapshot() as GraphSnapshot;
    const longer = { ...seed, nodes: seed.nodes.map((node) => (node.id === "task:a" ? { ...node, title: long } : node)) };
    const before = new Store<AnySchema>({ schema, policy, snapshot: longer as never });
    write(before, [{ op: "patch-node", id: "task:a", before: { title: long }, after: { title: `${long} Pasted by mistake` } }]);
    const copy = keep(liveProtocol({ store: before, version: 1 }), ada);
    const restored = new Store<AnySchema>({ schema, policy, snapshot: longer as never });
    write(restored, [{ op: "patch-node", id: "task:a", before: { title: long }, after: { title: `${long} (restored)` } }]);
    rename(restored, "note:n", "Two");
    const answer = opened(liveProtocol({ store: restored, version: 1 }), ada, { ...copy.kept, last: before.log.all()[0]!.id });
    expect(answer.dropped).toBe("sight");
    expect(JSON.stringify(answer)).not.toContain("Pasted by mistake");
  });

  /*
   * A PAGE'S CURSOR SAYS WHICH OPS IT WAS SENT, NOT WHAT IT HOLDS. A page that
   * polled `/graview/since` past a record leaving its sight still holds the
   * record (a poll sends that op withheld, and never the whole state): its
   * copy is not what the seat was served at its cursor, and it is sent the
   * whole state, whether ops came after or none did.
   */
  for (const [what, leaves] of [
    ["by its own change", (store: Store<AnySchema>) => write(store, [{ op: "patch-node", id: "task:a", before: { status: "open" }, after: { status: "done" } }])],
    ["with the room it follows", (store: Store<AnySchema>) => write(store, [{ op: "patch-node", id: "room:r", before: { open: true }, after: { open: false } }])],
  ] as const) {
    it(`is sent the whole state when it polled past a record that left its sight ${what}`, () => {
      const store = made();
      const live = liveProtocol({ store, version: 1 });
      const copy = keep(live, ada);
      leaves(store);
      const polled = live.since(copy.kept.since, { seat: ada, via: "web", opFormat: 3 }).body as { ops: Operation[]; cursor: string; reset?: boolean };
      expect(polled.reset).toBeUndefined();
      const page = folded(copy.snapshot, polled.ops);
      const at = Number.parseInt(polled.cursor.slice(1), 36) - 1;
      const kept = { ...copy.kept, since: at, held: heldDigestOf(page) };
      expect(opened(live, ada, kept).dropped).toBe("sight");
      rename(store, "note:n", "Later");
      expect(opened(live, ada, kept).dropped).toBe("sight");
    });
  }
});
