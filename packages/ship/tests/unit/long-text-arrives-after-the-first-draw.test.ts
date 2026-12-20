import { gzipSync } from "node:zlib";
import {
  bindSchema,
  createSchema,
  defineApp,
  defineNode,
  nodeRef,
  Store,
  textPreview,
  whenFilled,
  type Policy,
  type Principal,
} from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  createStoreHandler,
  FIELDS_PATH,
  idsOf,
  idsQuery,
  openRemote,
  type LiveConnection,
  type LiveServerMessage,
  type LiveSocketLike,
} from "../../src/index.js";
import { deferLongTextOf } from "../../src/cli.js";

/*
 * LONG TEXT ARRIVES AFTER THE FIRST DRAW (Graview HQ
 * feature:f-page-keeps-its-copy, part 2): the wire's half. With
 * `openDeferAbove`, `/graview/state` and a fresh welcome carry each long
 * text as its first words and name them; `/graview/fields` answers the
 * whole values under exactly the sight the state is served under; and a
 * page's store fills them as no op, never acting on a preview as a value.
 */
/** Prose as a brief is written: words drawn from a long vocabulary, so it compresses as text does, not as a pattern. */
const VOCABULARY = Array.from({ length: 3000 }, (_, n) => {
  let x = (n + 1) * 2654435761;
  let word = "";
  for (let at = 0; at < 3 + (n % 8); at++) {
    x = (x ^ (x >>> 13)) * 1274126177;
    word += "etaoinshrdlcumwfgypbvkjxqz"[Math.abs(x) % 26];
  }
  return word;
});
const words = (n: number, seed: number) => {
  let x = seed * 2246822519 + 3266489917;
  return Array.from({ length: n }, () => {
    x = (Math.imul(x ^ (x >>> 15), 2246822519) + 374761393) | 0;
    return VOCABULARY[Math.abs(x) % VOCABULARY.length];
  }).join(" ");
};

const brief = defineNode("brief", {
  fields: z.object({
    title: z.string(),
    status: z.string(),
    body: z.string().max(100_000).optional(),
    notes: z.string().max(100_000).optional(),
  }),
  plural: "Briefs",
});
const schema = createSchema([brief]);
const { defineMutation } = bindSchema(schema);
const setBody = defineMutation("set-body", {
  title: "Set the body",
  subject: { kinds: ["brief"], arg: "id" },
  writes: ["body"],
  input: z.object({ id: nodeRef(["brief"]), body: z.string().max(100_000) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { body: args.body });
  },
});
const setStatus = defineMutation("set-status", {
  title: "Set the status",
  subject: { kinds: ["brief"], arg: "id" },
  writes: ["status"],
  input: z.object({ id: nodeRef(["brief"]), status: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: args.status });
  },
});
const policy: Policy = {
  roles: ["staff", "guest"],
  grants: [{ roles: ["staff", "guest"], mutations: "*" }],
  sees: [
    { roles: ["staff"], kinds: ["brief"] },
    {
      roles: ["guest"],
      kinds: ["brief"],
      where: { field: "status", is: ["public"] },
      hide: ["notes"],
    },
  ],
};
const app = defineApp({
  name: "briefs",
  schema,
  mutations: [setBody, setStatus],
  invariants: [],
  policy,
});
const staff: Principal = { kind: "human", id: "sam", roles: ["staff"] };
const guest: Principal = { kind: "human", id: "gus", roles: ["guest"] };

const BODY = (n: number) => `Brief ${n}. ${words(500, n)} the end of ${n}`;
const NOTES = (n: number) => `Notes ${n}. ${words(400, n + 1000)} private`;

function storeOf(count = 3) {
  const nodes = Array.from({ length: count }, (_, n) => ({
    id: `b${n}`,
    kind: "brief",
    title: `Brief ${n}`,
    status: n === 1 ? "private" : "public",
    body: BODY(n),
    notes: NOTES(n),
  }));
  return new Store({
    schema,
    mutations: [setBody, setStatus],
    policy,
    snapshot: { nodes, edges: [] } as never,
  });
}
const seatOf = (request: Request): Principal =>
  request.headers.get("x-graview-seat-id") === "gus" ? guest : staff;
const asking = (seat: Principal) => ({ "x-graview-seat-id": seat.id! });
const fetcherFor = (
  handler: { handle(request: Request): Promise<Response> },
  seat: Principal,
) =>
  (async (url: string, init?: RequestInit) =>
    handler.handle(
      new Request(url, {
        ...init,
        headers: {
          ...(init?.headers as Record<string, string> | undefined),
          ...asking(seat),
        },
      }),
    )) as typeof fetch;
const read = async (
  handler: { handle(request: Request): Promise<Response> },
  path: string,
  seat: Principal,
) =>
  (
    await handler.handle(
      new Request(`http://x${path}`, { headers: asking(seat) }),
    )
  ).json() as Promise<Record<string, unknown>>;
const tick = (ms = 5) => new Promise((done) => setTimeout(done, ms));
async function until(done: () => boolean, ms = 2000): Promise<void> {
  const by = Date.now() + ms;
  while (!done()) {
    if (Date.now() > by) throw new Error("never came to pass");
    await tick();
  }
}
const field = (store: Store<never>, id: string, name: string) =>
  (store.graph.getNode(id) as Record<string, unknown> | undefined)?.[name];

describe("an open sends long text as its first words (openDeferAbove)", () => {
  it("in /graview/state: previews and the fields they stand for; short fields and the log as ever", async () => {
    const store = storeOf();
    store.apply(
      { name: "set-body", args: { id: "b0", body: `${BODY(0)} again` } },
      { author: staff },
    );
    const handler = await createStoreHandler({
      app,
      store,
      seatOf,
      openDeferAbove: 280,
    });
    const state = (await read(handler, "/graview/state", staff)) as {
      snapshot: { nodes: Record<string, unknown>[] };
      deferred?: Record<string, string[]>;
      log: { primitives: { after?: Record<string, unknown> }[] }[];
    };
    expect(state.deferred).toEqual({
      b0: ["body", "notes"],
      b1: ["body", "notes"],
      b2: ["body", "notes"],
    });
    const b0 = state.snapshot.nodes.find((node) => node.id === "b0")!;
    expect(b0.body).toBe(textPreview(`${BODY(0)} again`));
    expect(b0.title).toBe("Brief 0");
    // An op is sent whole.
    expect(state.log.at(-1)!.primitives[0]!.after).toEqual({
      body: `${BODY(0)} again`,
    });
    // The guest is sent only what it sees, and names only that.
    const theirs = (await read(handler, "/graview/state", guest)) as {
      deferred?: Record<string, string[]>;
    };
    expect(theirs.deferred).toEqual({ b0: ["body"], b2: ["body"] });
    // Asked again by a page that holds the app already (a resync), whole: what it holds, and typing in it, never go back to previews.
    const again = (await read(handler, "/graview/state?whole=1", staff)) as {
      snapshot: { nodes: Record<string, unknown>[] };
      deferred?: unknown;
    };
    expect(again.deferred).toBeUndefined();
    expect(again.snapshot.nodes.find((node) => node.id === "b0")!.body).toBe(
      `${BODY(0)} again`,
    );
    await handler.close();
  });

  it("in a fresh welcome, and unset, nothing changes", async () => {
    const handler = await createStoreHandler({
      app,
      store: storeOf(),
      seatOf: () => staff,
      openDeferAbove: 280,
    });
    const heard: LiveServerMessage[] = [];
    const connection = await handler.connect(
      new Request("https://store.example/graview/live"),
      {
        send: (text) => void heard.push(JSON.parse(text) as LiveServerMessage),
      },
    );
    if (connection instanceof Response) throw new Error("refused");
    connection.receive(JSON.stringify({ t: "hello" }));
    await tick();
    const welcome = heard.find((message) => message.t === "welcome") as Extract<
      LiveServerMessage,
      { t: "welcome" }
    >;
    expect(welcome.state?.deferred?.b0).toEqual(["body", "notes"]);
    expect(
      (
        welcome.state?.snapshot.nodes.find(
          (node) => node.id === "b0",
        ) as Record<string, unknown>
      ).body,
    ).toBe(textPreview(BODY(0)));
    await handler.close();
    const plain = await createStoreHandler({
      app,
      store: storeOf(),
      seatOf: () => staff,
    });
    const whole = (await read(plain, "/graview/state", staff)) as {
      deferred?: unknown;
      snapshot: { nodes: Record<string, unknown>[] };
    };
    expect(whole.deferred).toBeUndefined();
    expect(whole.snapshot.nodes.find((node) => node.id === "b0")!.body).toBe(
      BODY(0),
    );
    await plain.close();
  });

  it("opens with far fewer bytes on an app of long briefs", async () => {
    const store = storeOf(300);
    const sizeOf = async (above?: number) => {
      const handler = await createStoreHandler({
        app,
        store,
        seatOf,
        ...(above !== undefined ? { openDeferAbove: above } : {}),
      });
      const text = await (
        await handler.handle(
          new Request("http://x/graview/state", { headers: asking(staff) }),
        )
      ).text();
      await handler.close();
      return gzipSync(text).length;
    };
    const before = await sizeOf();
    const after = await sizeOf(280);
    console.log(
      `An open of 300 briefs, gzipped: ${before} bytes whole, ${after} bytes with openDeferAbove 280.`,
    );
    expect(after).toBeLessThan(before / 3);
  });
});

describe("/graview/fields answers the whole text under the seat's own sight", () => {
  it("two seats: each is answered what its state would have held whole, and nothing it may not see", async () => {
    const handler = await createStoreHandler({
      app,
      store: storeOf(),
      seatOf,
      openDeferAbove: 280,
    });
    const mine = (await read(
      handler,
      `${FIELDS_PATH}?ids=b0,b1,b2,nope`,
      staff,
    )) as { values: Record<string, Record<string, string>>; cursor: unknown };
    expect(mine.values).toEqual({
      b0: { body: BODY(0), notes: NOTES(0) },
      b1: { body: BODY(1), notes: NOTES(1) },
      b2: { body: BODY(2), notes: NOTES(2) },
    });
    expect(mine.cursor).toBeDefined();
    const theirs = (await read(
      handler,
      `${FIELDS_PATH}?ids=b0,b1,b2,nope`,
      guest,
    )) as { values: Record<string, Record<string, string>> };
    // A record it may not see answers as one that is not there; a field it may not see is never said.
    expect(theirs.values).toEqual({
      b0: { body: BODY(0) },
      b2: { body: BODY(2) },
    });
    expect(JSON.stringify(theirs)).not.toContain("private");
    expect(JSON.stringify(theirs)).not.toContain("Notes ");
    await handler.close();
  });

  it("refuses more than it answers at once, and reads ids as a list or one by one", async () => {
    const handler = await createStoreHandler({
      app,
      store: storeOf(),
      seatOf,
      openDeferAbove: 280,
    });
    const many = Array.from({ length: 201 }, (_, n) => `x${n}`).join(",");
    expect(
      (await handler.handle(new Request(`http://x${FIELDS_PATH}?ids=${many}`)))
        .status,
    ).toBe(400);
    expect(
      (
        await handler.handle(
          new Request(`http://x${FIELDS_PATH}?ids=b0`, { method: "POST" }),
        )
      ).status,
    ).toBe(405);
    await handler.close();
    expect(idsOf(new URL(`http://x/?${idsQuery(["a", "b,c", "d"])}`))).toEqual([
      "a",
      "d",
      "b,c",
    ]);
  });

  it("answers by sight as it is now, after a change takes a record from the seat", async () => {
    const store = storeOf();
    const handler = await createStoreHandler({
      app,
      store,
      seatOf,
      openDeferAbove: 280,
    });
    store.apply(
      { name: "set-status", args: { id: "b0", status: "private" } },
      { author: staff },
    );
    const theirs = (await read(handler, `${FIELDS_PATH}?ids=b0,b2`, guest)) as {
      values: Record<string, unknown>;
    };
    expect(Object.keys(theirs.values)).toEqual(["b2"]);
    await handler.close();
  });
});

describe("a page's store opened on previews", () => {
  async function opened(seat: Principal = staff, store = storeOf()) {
    const handler = await createStoreHandler({
      app,
      store,
      seatOf,
      openDeferAbove: 280,
    });
    // As a page: nothing fetched before the shell asks.
    (globalThis as { document?: unknown }).document = {};
    try {
      const remote = await openRemote({
        app,
        url: "https://store.example",
        principal: seat,
        fetch: fetcherFor(handler, seat),
        pollMs: 0,
      });
      return { handler, store, remote };
    } finally {
      delete (globalThis as { document?: unknown }).document;
    }
  }

  it("reads previews until asked, then fills the records asked first, as no op", async () => {
    const { handler, remote } = await opened();
    const page = remote.store as unknown as Store<never>;
    expect(field(page, "b0", "body")).toBe(textPreview(BODY(0)));
    expect(remote.store.isDeferred("b0", "body")).toBe(true);
    await whenFilled(remote.store, ["b2"]);
    expect(field(page, "b2", "body")).toBe(BODY(2));
    expect(remote.store.isDeferred("b0", "body")).toBe(true);
    await remote.fillDeferred();
    expect(field(page, "b0", "notes")).toBe(NOTES(0));
    expect(remote.store.deferredIds()).toEqual([]);
    expect(remote.store.log.length).toBe(0);
    remote.close();
    await handler.close();
  });

  it("an edit form saved on a preview never reaches the server; saved on the whole text, it lands", async () => {
    const { handler, store, remote } = await opened();
    const preview = field(
      remote.store as unknown as Store<never>,
      "b0",
      "body",
    ) as string;
    expect(() =>
      remote.store.apply({
        name: "set-body",
        args: { id: "b0", body: `${preview} edited` },
      }),
    ).toThrow(/not finished loading/);
    await remote.settled();
    expect(field(store as never, "b0", "body")).toBe(BODY(0));
    await whenFilled(remote.store, ["b0"]);
    remote.store.apply({
      name: "set-body",
      args: {
        id: "b0",
        body: `${field(remote.store as unknown as Store<never>, "b0", "body") as string} edited`,
      },
    });
    await remote.settled();
    expect(field(store as never, "b0", "body")).toBe(`${BODY(0)} edited`);
    remote.close();
    await handler.close();
  });

  it("undo of a write made once the text arrived puts the whole text back, on the server and the page", async () => {
    const { handler, store, remote } = await opened();
    // Written before the text is here, refused: the page writes over a long text only once it holds it whole.
    expect(() =>
      remote.store.apply({
        name: "set-body",
        args: { id: "b2", body: "Short now" },
      }),
    ).toThrow(/not finished loading/);
    await whenFilled(remote.store, ["b2"]);
    remote.store.apply({
      name: "set-body",
      args: { id: "b2", body: "Short now" },
    });
    await remote.settled();
    expect(field(store as never, "b2", "body")).toBe("Short now");
    remote.store.undo(remote.store.log.all().at(-1)!.batch);
    await remote.settled();
    expect(field(store as never, "b2", "body")).toBe(BODY(2));
    await remote.pull();
    await whenFilled(remote.store, ["b2"]);
    // The page holds the whole text the server's undo put back, never the preview as a value.
    expect(field(remote.store as unknown as Store<never>, "b2", "body")).toBe(
      BODY(2),
    );
    remote.close();
    await handler.close();
  });

  it("somebody else's write of a held-back field fills it whole", async () => {
    const { handler, store, remote } = await opened();
    store.apply(
      { name: "set-body", args: { id: "b0", body: `${BODY(0)} by Sam` } },
      { author: staff },
    );
    await remote.pull();
    // Written whole, or typed together and so sent as a splice the preview cannot take: either way the whole text is fetched again at once.
    await whenFilled(remote.store, ["b0"]);
    expect(field(remote.store as unknown as Store<never>, "b0", "body")).toBe(
      `${BODY(0)} by Sam`,
    );
    expect(remote.store.isDeferred("b0", "body")).toBe(false);
    remote.close();
    await handler.close();
  });

  it("a seat whose sight changes mid-session is never filled with what it no longer sees, and is sent what it newly sees whole", async () => {
    const store = storeOf();
    const handler = await createStoreHandler({
      app,
      store,
      trustSeatHeaders: true,
      openDeferAbove: 280,
    });
    const socket = (
      url: string,
      headers: Readonly<Record<string, string>>,
    ): LiveSocketLike => {
      let connection: LiveConnection | undefined;
      const client: LiveSocketLike & { readyState: number } = {
        readyState: 0,
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
        send: (text) =>
          void (
            client.readyState === 1 &&
            queueMicrotask(() => connection?.receive(text))
          ),
        close() {
          if (client.readyState === 3) return;
          client.readyState = 3;
          connection?.close();
        },
      };
      void handler
        .connect(new Request(url.replace(/^ws/, "http"), { headers }), {
          send: (text) =>
            queueMicrotask(
              () =>
                client.readyState === 1 && client.onmessage?.({ data: text }),
            ),
          close: () => client.close(),
        })
        .then((made) => {
          if (made instanceof Response)
            throw new Error(`refused: ${made.status}`);
          connection = made;
          client.readyState = 1;
          client.onopen?.({});
        });
      return client;
    };
    (globalThis as { document?: unknown }).document = {};
    const remote = await (async () => {
      try {
        return await openRemote({
          app,
          url: "https://store.example",
          principal: guest,
          live: true,
          socket,
          fetch: ((url: string, init?: RequestInit) =>
            handler.handle(new Request(url, init))) as typeof fetch,
          pollMs: 0,
        });
      } finally {
        delete (globalThis as { document?: unknown }).document;
      }
    })();
    const page = remote.store as unknown as Store<never>;
    await until(() => remote.status() === "online");
    expect(page.graph.getNode("b1")).toBeUndefined();
    expect(remote.store.isDeferred("b0", "body")).toBe(true);
    // b0 leaves the guest's sight, b1 comes into it: the host sends the page the whole state again.
    store.apply(
      { name: "set-status", args: { id: "b0", status: "private" } },
      { author: staff },
    );
    store.apply(
      { name: "set-status", args: { id: "b1", status: "public" } },
      { author: staff },
    );
    await until(
      () =>
        page.graph.getNode("b1") !== undefined &&
        page.graph.getNode("b0") === undefined,
    );
    // A page that holds the app already is sent the state again whole: its long text, and typing in it, never go back to previews.
    expect(remote.store.isDeferred("b1", "body")).toBe(false);
    expect(remote.store.deferredIds()).toEqual([]);
    await remote.fillDeferred(["b0", "b1"]);
    expect(field(page, "b1", "body")).toBe(BODY(1));
    expect(field(page, "b1", "notes")).toBeUndefined();
    expect(page.graph.getNode("b0")).toBeUndefined();
    expect(field(store as never, "b1", "body")).toBe(BODY(1));
    remote.close();
    await handler.close();
  });

  it("with no page to draw first, fetches the whole text from the start", async () => {
    const store = storeOf();
    const handler = await createStoreHandler({
      app,
      store,
      seatOf,
      openDeferAbove: 280,
    });
    const remote = await openRemote({
      app,
      url: "https://store.example",
      principal: staff,
      fetch: fetcherFor(handler, staff),
      pollMs: 0,
    });
    await whenFilled(remote.store);
    await tick(20);
    expect(remote.store.deferredIds()).toEqual([]);
    expect(field(remote.store as unknown as Store<never>, "b0", "body")).toBe(
      BODY(0),
    );
    remote.close();
    await handler.close();
  });
});

describe("graview serve takes it as a flag", () => {
  it("--defer-long-text <chars> is the handler's openDeferAbove", () => {
    expect(deferLongTextOf(["app.ts", "--defer-long-text", "280"])).toEqual({
      openDeferAbove: 280,
    });
    expect(deferLongTextOf(["app.ts", "--defer-long-text=300"])).toEqual({
      openDeferAbove: 300,
    });
    expect(deferLongTextOf(["app.ts"])).toEqual({});
    expect(deferLongTextOf(["app.ts", "--defer-long-text", "lots"])).toEqual(
      {},
    );
  });
});
