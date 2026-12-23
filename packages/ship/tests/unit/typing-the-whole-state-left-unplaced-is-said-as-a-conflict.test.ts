import { createSchema, defineApp, defineNode, Store, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, openRemote, type LiveConnection, type LiveSocketLike, type RemoteConflict, type StoreHandler } from "../../src/index.js";

/**
 * TYPING THE WHOLE STATE LEFT UNPLACED IS SAID AS A CONFLICT, NOT LOST
 * (Graview HQ feature:f-typing-carried-over-a-compacted-log).
 *
 * Ben types while offline. Ana types where he was typing, and the server's
 * log is compacted past where Ben left off, so her words reach his page
 * only in the server's whole state. His runs cannot be placed in it for
 * sure: theirs stands, he is told once, with the text he showed as his,
 * and choosing his puts it back whole on the server.
 */
const note = defineNode("note", { fields: z.object({ title: z.string(), body: z.string().max(100_000).optional() }) });
const schema = createSchema([note]);
const app = defineApp({ name: "notes", schema, mutations: [], version: 1 });
const SEED = { nodes: [{ id: "n1", kind: "note", title: "Plan", body: "Hello world" }], edges: [] };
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

describe("typing the whole state left unplaced is said as a conflict, not lost", () => {
  it("tells the page once, with its text as yours, and puts it back when chosen", async () => {
    const store = new Store({ schema, mutations: [], snapshot: SEED as never });
    const handler = await createStoreHandler({ app, store, trustSeatHeaders: true });
    const page = pageOn(handler);
    const ana = await page(ANA);
    const ben = await page(BEN);
    const conflicts: RemoteConflict[] = [];
    const refusals: string[] = [];
    ben.remote.onConflict((conflict) => void conflicts.push(conflict));
    ben.remote.onRefusal((sentence) => void refusals.push(sentence));

    // Offline, Ben types after "Hello", in runs of a word.
    ben.network.cut();
    let caret = 5;
    for (const word of [" big", " wide"]) {
      for (const letter of word) {
        ben.typing.splice(caret, 0, letter);
        caret += 1;
      }
      ben.typing.flush();
      await tick();
    }
    expect(bodyOf(ben.remote.store)).toBe("Hello big wide world");

    // Ana types right where he was; then the server's log is compacted past everything Ben read.
    ana.typing.splice(5, 0, " there");
    ana.typing.flush();
    await until(() => bodyOf(store) === "Hello there world", "Ana's words on the server");
    ana.typing.splice(0, 0, "Oh. ");
    ana.typing.flush();
    await until(() => bodyOf(store) === "Oh. Hello there world", "Ana's second run on the server");
    store.compact(store.checkpoint({ seq: store.log.length })!);

    ben.network.offline = false;
    await until(() => ben.remote.status() === "online" && ben.typing.waiting() === 0 && conflicts.length + refusals.length > 0, "Ben's runs said", () => ({ status: ben.remote.status(), waiting: ben.typing.waiting(), text: bodyOf(ben.remote.store) }));
    await ben.remote.settled();

    // Nothing of his is placed where it may not belong, and he is told once.
    expect(refusals).toEqual([]);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.conflicts).toEqual([expect.objectContaining({ node: "n1", field: "body", yours: "Hello big wide world" })]);
    expect(bodyOf(store)).toBe("Oh. Hello there world");
    expect(bodyOf(ben.remote.store)).toBe("Oh. Hello there world");

    conflicts[0]!.useMine();
    await ben.remote.settled();
    await until(() => bodyOf(store) === "Hello big wide world", "his text back on the server", () => bodyOf(store));
    await until(() => bodyOf(ana.remote.store) === bodyOf(store), "Ana's page at the server's text");
    ana.remote.close();
    ben.remote.close();
    await handler.close();
  });
});
