import { createSchema, defineApp, defineNode, Graph, movedElsewhere, Store, type AnySchema, type GraphSnapshot, type Operation, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, heldDigestOf, liveProtocol, openRemote, type LiveClientMessage, type LivePeer, type LiveServerMessage, type LiveSocketLike } from "../../src/runtime.js";

/**
 * A PAGE COMING BACK IS SENT THE OPS IT MISSED, UNLESS A RECORD LEFT ITS
 * SIGHT (Graview HQ feature:f-reconnect-sends-missed-ops).
 *
 * Every app whose sights follow another record — the built-in conversations
 * with the AI follow what they are about — used to send a sighted seat the
 * whole state on every reconnect, because nothing could say whether a
 * followed record left its sight while the page was away. A page now says
 * what its seat was judged under (`sight`, from its last welcome), and the
 * server works out whether the ops it missed bring it to exactly what it is
 * served now: then it is sent those ops; if a record left (or joined) its
 * sight with no op it is served, or its seat is judged under anything else
 * now, it is sent the whole state. A page that says nothing is judged as
 * before.
 */
const room = defineNode("room", { fields: z.object({ title: z.string(), open: z.boolean() }) });
const thread = defineNode("thread", { fields: z.object({ title: z.string(), room: z.string().optional() }) });
const note = defineNode("note", { fields: z.object({ title: z.string(), thread: z.string().optional() }) });
const memo = defineNode("memo", { fields: z.object({ title: z.string() }) });
const task = defineNode("task", { fields: z.object({ title: z.string(), status: z.string() }) });
const schema = createSchema([room, thread, note, memo, task]) as unknown as AnySchema;
const policy: Policy = {
  grants: [{ roles: "*", mutations: "*" }],
  sees: [
    { roles: ["reader", "editor"], kinds: ["room"], where: { field: "open", is: [true] } },
    { roles: ["reader", "editor"], kinds: ["thread"], follows: "room" },
    { roles: ["reader", "editor"], kinds: ["note"], follows: "thread" },
    { roles: ["editor"], kinds: ["memo"] },
    { roles: ["reader", "editor"], kinds: ["task"], where: { field: "status", is: ["open"] } },
  ],
};
const host: Principal = { kind: "system", id: "host" };
const ada: Principal = { kind: "human", id: "ada", roles: ["reader", "editor"] };
const adaReader: Principal = { ...ada, roles: ["reader"] };

const made = () =>
  new Store<AnySchema>({
    schema,
    policy,
    snapshot: {
      nodes: [
        { id: "room:r", kind: "room", title: "Room", open: true },
        { id: "thread:t", kind: "thread", title: "Thread", room: "room:r" },
        { id: "note:n", kind: "note", title: "Note", thread: "thread:t" },
        { id: "memo:m", kind: "memo", title: "Editors only" },
        { id: "task:a", kind: "task", title: "Paint", status: "open" },
      ] as never,
      edges: [],
    },
  });
const write = (store: Store<AnySchema>, primitives: readonly unknown[]) => store.applyPrimitives(primitives as never, { author: host });

const folded = (from: GraphSnapshot, ops: readonly Operation[]): GraphSnapshot => {
  const graph = Graph.from(schema, from as never, { validate: false });
  for (const op of ops) graph.applyPrimitives(op.primitives);
  return graph.snapshot() as GraphSnapshot;
};
const ids = (snapshot: GraphSnapshot) => snapshot.nodes.map((node) => node.id).sort();

/** A page on a socket: what it holds, and what it was told, from a welcome on. */
async function page(store: Store<AnySchema>, seat: Principal, from?: { held: GraphSnapshot; seq: number; sight?: string; unsaid?: true }) {
  const live = liveProtocol({ store, version: 1 });
  let held: GraphSnapshot = from?.held ?? { nodes: [], edges: [] };
  let whole = 0;
  let sight: string | undefined;
  let missed = 0;
  const peer: LivePeer = {
    ...live.open(seat, "web"),
    send: (text) => {
      const message = JSON.parse(text) as LiveServerMessage;
      if (message.t !== "welcome") return;
      sight = message.sight;
      if (message.state) {
        held = message.state.snapshot;
        whole++;
      }
      missed += message.ops.length;
      held = folded(held, message.ops);
    },
  };
  await live.receive(peer, JSON.stringify(from ? { t: "hello", seq: from.seq, ...(from.sight ? { sight: from.sight, ...(from.unsaid ? {} : { held: heldDigestOf(from.held) }) } : {}) } : { t: "hello" }));
  return { held: () => held, whole: () => whole, missed: () => missed, sight: () => sight, away: () => ({ held, seq: store.log.length - 1, ...(sight ? { sight } : {}) }) };
}

describe("a page coming back after a gap", () => {
  it("is sent the ops it missed when no record left its seat's sight, and holds what it is served now", async () => {
    const store = made();
    const first = await page(store, ada);
    expect(first.sight()).toMatch(/^[0-9a-f]{16}$/);
    const away = first.away();
    write(store, [{ op: "patch-node", id: "note:n", before: { title: "Note" }, after: { title: "Note, renamed" } }]);
    write(store, [{ op: "add-node", node: { id: "thread:u", kind: "thread", title: "Another", room: "room:r" } }]);
    const back = await page(store, ada, away);
    expect(back.whole()).toBe(0);
    expect(back.missed()).toBe(2);
    expect(ids(back.held())).toEqual(ids(store.seenBy(ada).snapshot() as GraphSnapshot));
    expect(back.held().nodes.find((node) => node.id === "note:n")).toMatchObject({ title: "Note, renamed" });
  });

  it("is sent the whole state when a record it holds left the sight it follows", async () => {
    const store = made();
    const away = (await page(store, ada)).away();
    write(store, [{ op: "patch-node", id: "room:r", before: { open: true }, after: { open: false } }]);
    const back = await page(store, ada, away);
    expect(back.whole()).toBe(1);
    expect(ids(back.held())).toEqual(["memo:m", "task:a"]);
  });

  it("is sent the whole state when a record it holds left its sight by its own change", async () => {
    const store = made();
    const away = (await page(store, ada)).away();
    write(store, [{ op: "patch-node", id: "task:a", before: { status: "open" }, after: { status: "done" } }]);
    const back = await page(store, ada, away);
    expect(back.whole()).toBe(1);
    expect(ids(back.held())).not.toContain("task:a");
  });

  it("is sent the whole state when its seat lost a role while it was away", async () => {
    const store = made();
    const away = (await page(store, ada)).away();
    write(store, [{ op: "patch-node", id: "note:n", before: { title: "Note" }, after: { title: "Note, renamed" } }]);
    const back = await page(store, adaReader, away);
    expect(back.whole()).toBe(1);
    expect(ids(back.held())).not.toContain("memo:m");
  });

  it("is sent the whole state when it took a push and lost the whole state that followed it", async () => {
    const store = made();
    const live = liveProtocol({ store, version: 1 });
    let held: GraphSnapshot = { nodes: [], edges: [] };
    let seq = -1;
    let sight: string | undefined;
    let gone = false;
    const peer: LivePeer = {
      ...live.open(ada, "web"),
      send: (text) => {
        if (gone) return;
        const message = JSON.parse(text) as LiveServerMessage;
        if (message.t === "welcome") {
          sight = message.sight;
          if (message.state) held = message.state.snapshot;
          held = folded(held, message.ops);
          seq = Number.parseInt(message.seq.slice(1), 36) - 1;
        }
        if (message.t === "ops") {
          // The push arrives; the socket drops before the whole state that follows it.
          held = folded(held, message.ops);
          seq = Number.parseInt(message.seq.slice(1), 36) - 1;
          gone = true;
        }
      },
    };
    await live.receive(peer, JSON.stringify({ t: "hello" }));
    write(store, [{ op: "patch-node", id: "room:r", before: { open: true }, after: { open: false } }]);
    live.publish(store.log.opsFrom(store.log.length - 1), [peer]);
    expect(ids(held)).toContain("thread:t");
    const back = await page(store, ada, { held, seq, ...(sight ? { sight } : {}) });
    expect(back.whole()).toBe(1);
    expect(ids(back.held())).toEqual(ids(store.seenBy(ada).snapshot() as GraphSnapshot));
  });

  it("is sent the whole state when it says its sight but not what it holds, wherever its sight moves only with a record's own fields", async () => {
    const sights: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["reader", "editor"], kinds: ["task"], where: { field: "status", is: ["open"] } }] };
    const store = new Store<AnySchema>({ schema, policy: sights, snapshot: made().snapshot() as never });
    expect(movedElsewhere(sights)).toEqual([]);
    const away = (await page(store, ada)).away();
    write(store, [{ op: "patch-node", id: "task:a", before: { status: "open" }, after: { status: "done" } }]);
    const back = await page(store, ada, { ...away, unsaid: true });
    expect(back.whole()).toBe(1);
    expect(ids(back.held())).not.toContain("task:a");
  });

  it("is sent the whole state when it was made for another version of the app", async () => {
    const store = made();
    const away = (await page(store, ada)).away();
    const live = liveProtocol({ store, version: 2 });
    let whole = false;
    const peer: LivePeer = { ...live.open(ada, "web"), send: (text) => { const message = JSON.parse(text) as LiveServerMessage; if (message.t === "welcome" && message.state) whole = true; } };
    await live.receive(peer, JSON.stringify({ t: "hello", seq: `s${(away.seq + 1).toString(36)}`, sight: away.sight, held: heldDigestOf(away.held), doc: 1 }));
    expect(whole).toBe(true);
  });

  it("is sent the whole state, as before, when it says nothing of its sight", async () => {
    const store = made();
    const { held, seq } = (await page(store, ada)).away();
    write(store, [{ op: "patch-node", id: "note:n", before: { title: "Note" }, after: { title: "Note, renamed" } }]);
    const back = await page(store, ada, { held, seq });
    expect(back.whole()).toBe(1);
  });
});

/*
 * THE BUILT-IN CONVERSATIONS, SERVED (the apps the feature was filed for):
 * an app with rooms has the framework's message sights, which follow what a
 * conversation is about, so its sighted seats were sent the whole state on
 * every reconnect. Served over a socket that drops and comes back.
 */
const chore = defineNode("chore", { fields: z.object({ label: z.string(), status: z.string() }), plural: "Chores" });
const choresApp = defineApp({
  name: "chores",
  schema: createSchema([chore]),
  mutations: [],
  rooms: { household: { title: "Household" } },
  policy: { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["member"], kinds: ["chore"], where: { field: "status", is: ["open"] } }] },
  version: 1,
} as never);
const ana: Principal = { kind: "human", id: "ana", name: "Ana", roles: ["member"] };
const tick = (ms = 10) => new Promise((done) => setTimeout(done, ms));

async function served() {
  const store = new Store<AnySchema>({ schema: choresApp.schema as AnySchema, mutations: choresApp.mutations as never, policy: choresApp.policy, snapshot: { nodes: [{ id: "chore:bins", kind: "chore", label: "Bins", status: "open" }, { id: "chore:dishes", kind: "chore", label: "Dishes", status: "open" }], edges: [] } as never });
  const handler = await createStoreHandler({ app: choresApp, store, seatOf: () => ana } as never);
  /** While set, a change posted over HTTP is never answered: it stays this page's own, unanswered. */
  const stalled = { on: false };
  const fetcher = ((url: string, init?: RequestInit) => (stalled.on && init?.method === "POST" ? new Promise<Response>(() => {}) : handler.handle(new Request(url, init)))) as typeof fetch;
  const said: LiveClientMessage[] = [];
  const heard: LiveServerMessage[] = [];
  const sockets: LiveSocketLike[] = [];
  const socket = (url: string): LiveSocketLike => {
    const fake: LiveSocketLike & { readyState: number } = {
      readyState: 0,
      onopen: null,
      onmessage: null,
      onclose: null,
      onerror: null,
      send: (text) => {
        said.push(JSON.parse(text) as LiveClientMessage);
        void connected.then((connection) => connection.receive(text));
      },
      close(code = 1000, reason = "") {
        if (fake.readyState === 3) return;
        fake.readyState = 3;
        void connected.then((connection) => connection.close());
        setTimeout(() => fake.onclose?.({ code, reason }), 0);
      },
    };
    const connected = handler
      .connect(new Request(url.replace(/^ws/, "http")), {
        send: (text) =>
          setTimeout(() => {
            if (fake.readyState !== 1) return;
            heard.push(JSON.parse(text) as LiveServerMessage);
            fake.onmessage?.({ data: text });
          }, 0),
        close: (code, reason) => fake.close(code, reason),
      })
      .then((connection) => {
        if (connection instanceof Response) throw new Error("refused");
        fake.readyState = 1;
        setTimeout(() => fake.onopen?.({}), 0);
        return connection;
      });
    sockets.push(fake);
    return fake;
  };
  const remote = await openRemote({ app: choresApp as never, url: "https://store.example", principal: ana, fetch: fetcher, live: true, pollMs: 0, socket, backoff: () => 5 });
  await tick(30);
  // A message said: from here on the framework's sights keep things, and the seat is a sighted one.
  await remote.send([{ name: "post-message", args: { room: "household", body: "The bins are out" } }]);
  await tick(30);
  /** The socket drops; `gap` is written while it is down; it comes back. */
  const away = async (gap: () => void, atOnce?: () => void) => {
    const welcomes = heard.filter((message) => message.t === "welcome").length;
    const resyncs = remote.counters().resyncs;
    sockets.at(-1)!.close(1006, "gone");
    atOnce?.();
    await tick(5);
    gap();
    await until(() => heard.filter((message) => message.t === "welcome").length > welcomes);
    if (!atOnce) await remote.settled();
    await tick(30);
    const welcome = heard.filter((message) => message.t === "welcome").at(-1) as Extract<LiveServerMessage, { t: "welcome" }>;
    return { welcome, resynced: remote.counters().resyncs > resyncs };
  };
  return { store, handler, remote, said, away, stalled };
}

async function until(check: () => boolean, ms = 2000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out");
    await tick(5);
  }
}

describe("a served page of an app with the built-in conversations, coming back", () => {
  it("follows what it is about: its sights move with records they never touch", () => {
    expect(movedElsewhere(choresApp.policy).length).toBeGreaterThan(0);
  });

  it("is sent the ops it missed when nothing left its sight, and the whole state when a record did", async () => {
    const { store, handler, remote, said, away } = await served();
    const renamed = await away(() => {
      store.applyPrimitives([{ op: "patch-node", id: "chore:bins", before: { label: "Bins" }, after: { label: "Bins, both of them" } }] as never, { author: host });
    });
    expect(renamed.welcome.state).toBeUndefined();
    expect(renamed.welcome.ops.length).toBe(1);
    expect(renamed.resynced).toBe(false);
    expect(said.filter((message) => message.t === "hello").at(-1)).toMatchObject({ sight: expect.stringMatching(/^[0-9a-f]{16}$/) });
    expect(remote.store.graph.getNode("chore:bins")).toMatchObject({ label: "Bins, both of them" });

    const done = await away(() => {
      store.applyPrimitives([{ op: "patch-node", id: "chore:dishes", before: { status: "open" }, after: { status: "done" } }] as never, { author: host });
    });
    expect(done.welcome.state).toBeDefined();
    expect(done.resynced).toBe(true);
    expect(remote.store.graph.getNode("chore:dishes")).toBeUndefined();
    expect(remote.store.graph.allNodes().filter((node) => node.kind === "chore").map((node) => node.id)).toEqual(["chore:bins"]);
    remote.close();
    await handler.close();
  });

  it("says what it holds even while a change of its own is unanswered, and is sent the whole state when a record left its sight", async () => {
    const { store, handler, remote, said, away, stalled } = await served();
    stalled.on = true;
    const done = await away(
      () => {
        store.applyPrimitives([{ op: "patch-node", id: "chore:dishes", before: { status: "open" }, after: { status: "done" } }] as never, { author: host });
      },
      // Typed as the socket drops: unanswered when it comes back.
      () => void remote.store.applyAll([{ name: "post-message", args: { room: "household", body: "Back soon" } }] as never),
    );
    const hello = said.filter((message) => message.t === "hello").at(-1) as Extract<LiveClientMessage, { t: "hello" }>;
    expect(hello.held).toMatch(/^[0-9a-f]{16}$/);
    expect(done.welcome.state).toBeDefined();
    expect(remote.store.graph.getNode("chore:dishes")).toBeUndefined();
    remote.close();
    await handler.close();
  });
});
