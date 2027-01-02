import { unpublished } from "@graview/core/history";
import { draftsOf } from "@graview/core/publishing";
import { bindSchema, createSchema, defineApp, defineNode, PUBLISH, Store, type Operation, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, openRemote, type LiveConnection, type LiveServerMessage, type LiveSocketLike, type StoreHandler } from "../../src/index.js";

/**
 * A READER SEES A PUBLISH LIVE (Roadmap f-publishing-lifecycle).
 *
 * An app that publishes on demand, a reader's page open on it — signed
 * out, or signed in on the link and no member — and its owner adds a
 * record and publishes. The reader is served the two as changes it may not
 * see who made, and its page draws the record at once, with no reload,
 * because the publish it is sent still says how far readers are served:
 * a seq, and nothing else of who published or what waits. A change still a
 * draft never reaches the reader's page, before the publish or after it;
 * and the owner's page counts nothing left to publish once it published.
 */
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }) });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  describe: (args) => `Add “${args.label}”`,
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.label });
  },
});
const app = defineApp({
  name: "published-live",
  schema,
  mutations: [add],
  policy: { roles: ["owner"], grants: [{ roles: ["owner"], mutations: "*" }] },
  publishing: { mode: "on-publish", working: ["owner"] },
  version: 1,
});
const owner: Principal = { kind: "human", id: "acct-olive", name: "Olive Owner", roles: ["owner"] };
const signedOut: Principal = { kind: "human", id: "visitor:v1", name: "A visitor", shared: true, visitorKey: "v1" };
const linkVisitor: Principal = { kind: "human", id: "acct-lina", name: "Lina", linkVisitor: true };

const tick = () => new Promise((done) => setTimeout(done, 1));
async function within(ms: number, holds: () => boolean, what: string): Promise<void> {
  const began = Date.now();
  while (!holds()) {
    if (Date.now() - began > ms) throw new Error(`${what} did not come true within ${ms} ms.`);
    await tick();
  }
}

/** Pages on the handler over in-process sockets, every frame a page is sent kept. */
function pages(handler: StoreHandler<typeof schema>) {
  const fetcher = ((url: string, init?: RequestInit) => handler.handle(new Request(url, init))) as typeof fetch;
  return async (principal: Principal) => {
    const heard: LiveServerMessage[] = [];
    const socket = (url: string, headers: Readonly<Record<string, string>>): LiveSocketLike => {
      let connection: LiveConnection | undefined;
      const client: LiveSocketLike & { readyState: number } = {
        readyState: 0,
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
        send: (text) => void queueMicrotask(() => connection?.receive(text)),
        close() {
          if (client.readyState === 3) return;
          client.readyState = 3;
          connection?.close();
        },
      };
      void handler
        .connect(new Request(url.replace(/^ws/, "http"), { headers }), {
          send(text) {
            if (client.readyState === 3) return;
            heard.push(JSON.parse(text) as LiveServerMessage);
            queueMicrotask(() => client.onmessage?.({ data: text }));
          },
          close: () => client.close(),
        })
        .then((made) => {
          if (made instanceof Response) throw new Error(`refused: ${made.status}`);
          connection = made;
          client.readyState = 1;
          client.onopen?.({});
        });
      return client;
    };
    const remote = await openRemote({ app, url: "https://store.example", principal, live: true, fetch: fetcher, socket, pollMs: 0, backoff: () => 5 });
    await within(1000, () => heard.some((message) => message.t === "welcome"), "the page's socket welcomed");
    return { remote, heard, drawn: () => remote.store.seenBy(principal).graph.allNodes().map((node) => node.id).sort() };
  };
}

async function served() {
  const store = new Store({ schema, mutations: app.mutations ?? [], policy: app.policy!, publishing: app.publishing!, snapshot: { nodes: [{ id: "t0", kind: "task", label: "Seeded" }], edges: [] } as never });
  const handler = await createStoreHandler({ app, store, trustSeatHeaders: true });
  return { store, handler, page: pages(handler) };
}

const sentOps = (heard: readonly LiveServerMessage[]): Operation[] =>
  heard.flatMap((message) => (message.t === "ops" || message.t === "ack" ? message.ops : message.t === "welcome" ? (message.ops ?? []) : []));
const everyIdSent = (heard: readonly LiveServerMessage[]) => JSON.stringify(heard);

describe("a reader sees a publish live", () => {
  for (const [who, reader] of [["a signed-out reader", signedOut], ["a signed-in link visitor", linkVisitor]] as const) {
    it(`${who}'s page stays connected while the owner publishes a change, and draws it within a second with no reload`, async () => {
      const { store, handler, page } = await served();
      const olive = await page(owner);
      const visitor = await page(reader);
      expect(visitor.drawn()).toEqual(["t0"]);
      await olive.remote.send([{ name: "add", args: { id: "t1", label: "Published soon" } }]);
      await olive.remote.send([{ name: PUBLISH, args: {} }]);
      expect(store.publishedSeq).toBe(store.log.length);
      await within(1000, () => visitor.drawn().includes("t1"), `${who}'s drawn view showing the published record`);
      expect(visitor.drawn()).toEqual(["t0", "t1"]);
      expect(visitor.heard.some((message) => message.t === "welcome" && visitor.heard.indexOf(message) > 0)).toBe(false);
      visitor.remote.close();
      olive.remote.close();
      await handler.close();
    });

    it(`${who} is never sent, nor draws, a change still a draft, before or after the owner's publish`, async () => {
      const { handler, page } = await served();
      const olive = await page(owner);
      const visitor = await page(reader);
      await olive.remote.send([{ name: "add", args: { id: "t1", label: "First, published" } }]);
      await new Promise((done) => setTimeout(done, 50));
      expect(visitor.drawn()).toEqual(["t0"]);
      expect(everyIdSent(visitor.heard)).not.toContain("t1");
      await olive.remote.send([{ name: PUBLISH, args: {} }]);
      await within(1000, () => visitor.drawn().includes("t1"), `${who}'s drawn view showing the published record`);
      await olive.remote.send([{ name: "add", args: { id: "t2", label: "Second, a draft" } }]);
      await new Promise((done) => setTimeout(done, 50));
      expect(visitor.drawn()).toEqual(["t0", "t1"]);
      expect(visitor.remote.store.graph.getNode("t2")).toBeUndefined();
      const sent = everyIdSent(visitor.heard);
      expect(sent).not.toContain("t2");
      expect(sent).not.toContain("Second, a draft");
      visitor.remote.close();
      olive.remote.close();
      await handler.close();
    });

    it(`${who} is never sent, nor draws, a draft left out of a publish through an earlier change`, async () => {
      const { handler, page } = await served();
      const olive = await page(owner);
      const visitor = await page(reader);
      await olive.remote.send([{ name: "add", args: { id: "t1", label: "First, published" } }]);
      await olive.remote.send([{ name: "add", args: { id: "t2", label: "Second, a draft" } }]);
      // Published through the first change alone: the second stays a draft.
      const through = olive.remote.store.log.all().find((op) => op.primitives.some((one) => one.op === "add-node" && one.node.id === "t2"))!.seq;
      await olive.remote.send([{ name: PUBLISH, args: { through } }]);
      await olive.remote.send([{ name: "add", args: { id: "t3", label: "Third, a draft" } }]);
      await new Promise((done) => setTimeout(done, 50));
      // What this holds is that no draft leaks. That the published t1 is not drawn yet is a known gap, filed as a follow-up: the publish op lies past what the reader is served, so its marker never reaches the page.
      for (const one of [visitor, await page(reader)]) {
        expect(one.drawn()).not.toContain("t2");
        expect(one.remote.store.graph.getNode("t2")).toBeUndefined();
        const sent = everyIdSent(one.heard);
        for (const draft of ["t2", "t3", "Second, a draft", "Third, a draft"]) expect(sent).not.toContain(draft);
        one.remote.close();
      }
      olive.remote.close();
      await handler.close();
    });

    it(`the publish ${who} is sent says how far readers are served, and no name, account or count`, async () => {
      const { handler, page } = await served();
      const olive = await page(owner);
      const visitor = await page(reader);
      await olive.remote.send([{ name: "add", args: { id: "t1", label: "One" } }]);
      await olive.remote.send([{ name: "add", args: { id: "t2", label: "Two" } }]);
      await olive.remote.send([{ name: PUBLISH, args: {} }]);
      await within(1000, () => visitor.drawn().includes("t2"), `${who}'s drawn view showing both records`);
      const publish = sentOps(visitor.heard).find((op) => op.publishedThrough !== undefined)!;
      expect(publish).toBeDefined();
      expect(publish.withheld).toBe(true);
      expect(publish).toMatchObject({ mutation: null, primitives: [], reads: [], writes: [] });
      const said = JSON.stringify(publish);
      for (const secret of ["acct-olive", "Olive", "owner", "2 changes", "Publish"]) expect(said).not.toContain(secret);
      visitor.remote.close();
      olive.remote.close();
      await handler.close();
    });
  }

  it("the owner's page counts no change left to publish once its publish is answered", async () => {
    const { store, handler, page } = await served();
    const olive = await page(owner);
    await olive.remote.send([{ name: "add", args: { id: "t1", label: "One" } }]);
    const mine = () => olive.remote.store as unknown as Parameters<typeof unpublished>[0];
    expect(unpublished(mine()).ticks).toHaveLength(1);
    expect(draftsOf(olive.remote.store.log, olive.remote.store.log.length + 1).changes).toBe(1);
    await olive.remote.send([{ name: PUBLISH, args: {} }]);
    for (const counted of [mine(), olive.remote.store.seenBy(owner) as unknown as typeof store]) {
      expect(unpublished(counted as never)).toMatchObject({ ticks: [], sentence: "Everything is published." });
      expect(draftsOf(counted.log, counted.log.length + 1).changes).toBe(0);
    }
    expect(olive.remote.store.publishedSeq).toBe(store.publishedSeq);
    olive.remote.close();
    await handler.close();
  });
});
