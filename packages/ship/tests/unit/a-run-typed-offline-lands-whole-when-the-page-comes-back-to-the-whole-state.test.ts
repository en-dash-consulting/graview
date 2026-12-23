import { createSchema, defineApp, defineNode, Store, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, openRemote, type LiveConnection, type LiveSocketLike, type StoreHandler } from "../../src/index.js";

/**
 * A RUN TYPED OFFLINE LANDS WHOLE WHEN THE PAGE COMES BACK TO THE WHOLE
 * STATE (Roadmap f-collab-text; `verify-typed-together`'s
 * `aPageThatDropsOfflineMidRunComesBackAndItsRunLandsCarriedOver`).
 *
 * A page whose seat a sight bounds, in an app where a record can leave that
 * sight with no op on it (a sight that `follows` another record), is sent
 * the whole state when it comes back after one did, not the ops it missed.
 * Ben types a run that never reaches the server, goes offline, types three
 * more runs, and comes back while Ana's typing landed above his caret
 * meanwhile, and a comment left his sight with the note it follows. The
 * page takes the server's state, and every run it held goes after it,
 * claiming the revision the page holds once the state is taken and placed
 * where its text says the run is: the server ends up with his words whole,
 * after hers, and both pages hold the server's text.
 */
const note = defineNode("note", { fields: z.object({ title: z.string(), body: z.string().max(100_000).optional() }) });
const comment = defineNode("comment", { fields: z.object({ title: z.string(), note: z.string().optional() }) });
const schema = createSchema([note, comment]);
const app = defineApp({ name: "notes", schema, mutations: [], version: 1 });
const policy: Policy = {
  grants: [{ roles: "*", mutations: "*" }],
  sees: [
    { roles: ["writer"], kinds: ["note"] },
    { roles: ["writer"], kinds: ["comment"], follows: "note" },
  ],
};
const BODY = `${"The quick brown fox jumps over the lazy dog. ".repeat(20)}End.`;
const SEED = { nodes: [{ id: "n1", kind: "note", title: "Plan", body: BODY }, { id: "n2", kind: "note", title: "Aside" }, { id: "c2", kind: "comment", title: "On the aside", note: "n2" }], edges: [] };
const ANA: Principal = { kind: "human", id: "ana", name: "Ana", roles: ["writer"] };
const BEN: Principal = { kind: "human", id: "ben", name: "Ben", roles: ["writer"] };

const tick = () => new Promise((done) => setTimeout(done, 1));
async function until(holds: () => boolean, what: string, state: () => unknown = () => ""): Promise<void> {
  for (let tries = 0; !holds(); tries++) {
    if (tries > 2000) throw new Error(`${what} never came true: ${JSON.stringify(state())}`);
    await tick();
  }
}

/** A page's network: while `lost`, a frame sent goes nowhere; while `offline`, no socket opens and no fetch answers. */
interface Network {
  lost: boolean;
  offline: boolean;
  /** Every welcome the page was sent, and whether it carried the whole state. */
  readonly welcomes: boolean[];
  cut(): void;
}

function pageOn(handler: StoreHandler<typeof schema>) {
  return async (principal: Principal) => {
    const sockets: LiveSocketLike[] = [];
    const network: Network = {
      lost: false,
      offline: false,
      welcomes: [],
      cut() {
        network.offline = true;
        for (const one of sockets) one.close();
      },
    };
    const socket = (url: string, headers: Readonly<Record<string, string>>): LiveSocketLike => {
      let connection: LiveConnection | undefined;
      const client: LiveSocketLike & { readyState: number } = {
        readyState: 0,
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
        send(text) {
          if (client.readyState !== 1 || network.lost) return;
          queueMicrotask(() => connection?.receive(text));
        },
        close() {
          if (client.readyState === 3) return;
          client.readyState = 3;
          connection?.close();
          queueMicrotask(() => client.onclose?.({ code: 1006, reason: "" }));
        },
      };
      sockets.push(client);
      if (network.offline) {
        queueMicrotask(() => client.close());
        return client;
      }
      void handler
        .connect(new Request(url.replace(/^ws/, "http"), { headers }), {
          send(text) {
            if (client.readyState === 3) return;
            const said = JSON.parse(text) as { t?: string; state?: unknown };
            if (said.t === "welcome") network.welcomes.push(said.state !== undefined);
            queueMicrotask(() => client.readyState === 1 && client.onmessage?.({ data: text }));
          },
          close: () => client.close(),
        })
        .then((made) => {
          if (made instanceof Response) throw new Error(`refused: ${made.status}`);
          connection = made;
          if (client.readyState === 3) return void made.close();
          client.readyState = 1;
          client.onopen?.({});
        });
      return client;
    };
    const fetcher = ((url: string, init?: RequestInit) => (network.offline ? Promise.reject(new TypeError("Failed to fetch")) : handler.handle(new Request(url, init)))) as typeof fetch;
    const remote = await openRemote({ app, url: "https://store.example", principal, live: true, fetch: fetcher, socket, pollMs: 0, backoff: () => 5 });
    await until(() => remote.status() === "online", `${principal.id} online`);
    return { remote, network, typing: await remote.typing("n1", "body") };
  };
}

const bodyOf = (store: { readonly graph: { getNode(id: string): unknown } }) => ((store.graph.getNode("n1") as { body?: string } | undefined)?.body ?? "");

describe("a run typed offline lands whole when the page comes back to the whole state", () => {
  it("carried over what another typed above it meanwhile", async () => {
    const store = new Store({ schema, mutations: [], snapshot: SEED as never, policy });
    const handler = await createStoreHandler({ app, store, trustSeatHeaders: true });
    const page = pageOn(handler);
    const ana = await page(ANA);
    const ben = await page(BEN);

    // Ben's first run is sent as the network goes: it never reaches the server.
    const AWAY = "unsent words typed while away ";
    const HERE = "typed while here ";
    let caret = BODY.indexOf("End.");
    ben.network.lost = true;
    ben.typing.splice(caret, 0, AWAY.slice(0, 3));
    caret += 3;
    ben.typing.flush();
    await tick();
    ben.network.cut();
    ben.network.lost = false;

    // Offline, he types on in runs of a word; Ana types above him, and her words land.
    for (const word of AWAY.slice(3).split(/(?<= )/)) {
      for (const letter of word) {
        ben.typing.splice(caret, 0, letter);
        caret += 1;
      }
      await tick();
    }
    ana.typing.splice(10, 0, HERE);
    ana.typing.flush();
    await until(() => bodyOf(store).includes(HERE), "Ana's words on the server");
    // And the aside goes, taking the comment that follows it from Ben's sight with no op he is served.
    store.applyPrimitives([{ op: "remove-node", node: { id: "n2", kind: "note", title: "Aside" } as never }], { author: { kind: "system", id: "host" } });
    expect(bodyOf(ben.remote.store)).toContain(AWAY);
    expect(bodyOf(store)).not.toContain(AWAY.slice(0, 3) + "ent");

    // Back: the page is sent the whole state, and every run it held goes after it.
    ben.network.offline = false;
    await until(() => ben.remote.status() === "online" && ben.typing.waiting() === 0, "Ben's runs answered", () => ({ status: ben.remote.status(), waiting: ben.typing.waiting() }));
    await Promise.all([ana.remote.settled(), ben.remote.settled()]);
    await until(
      () => bodyOf(ana.remote.store) === bodyOf(store) && bodyOf(ben.remote.store) === bodyOf(store),
      "both pages at the server's text",
      () => ({ server: bodyOf(store).slice(-80), ben: bodyOf(ben.remote.store).slice(-80) }),
    );

    expect(ben.network.welcomes.at(-1)).toBe(true);
    const text = bodyOf(store);
    expect(text).toContain(HERE);
    expect(text).toContain(`${AWAY}End.`);
    expect(text.length).toBe(BODY.length + AWAY.length + HERE.length);
    ana.remote.close();
    ben.remote.close();
    await handler.close();
  });
});
