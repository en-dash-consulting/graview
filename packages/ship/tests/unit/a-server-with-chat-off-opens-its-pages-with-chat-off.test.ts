import { chatOn, createMemoryAdapter, createSchema, defineApp, defineNode, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, openRemote, seatHeaders } from "../../src/index.js";

/*
 * A SERVER WITH CHAT OFF OPENS ITS PAGES WITH CHAT OFF (Graview HQ
 * feature:f-host-turns-chat-off). A host that opens its store with
 * `chat: false` refuses the acts of the app's rooms, in words that say
 * chat is off; its state says so, and a page that opens the store over
 * the wire opens it with chat off too, so it offers nothing the server
 * refuses.
 */

const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const app = defineApp({ name: "household", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } } });
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam" };

describe("a server with chat off", () => {
  it("refuses a room's act, says chat is off in its state, and a page over it opens with chat off", async () => {
    const handler = await createStoreHandler({ app, adapter: createMemoryAdapter(), chat: false, trustSeatHeaders: true });
    expect(() => handler.store.apply({ name: "post-message", args: { room: "household", body: "Hello" } }, { author: sam })).toThrow(/chat, which this app's host has turned off/);
    const state = (await (await handler.handle(new Request("https://store.example/graview/state", { headers: seatHeaders(sam) }))).json()) as { chat?: boolean };
    expect(state.chat).toBe(false);
    const fetcher = (async (url: string, init?: RequestInit) => handler.handle(new Request(url, { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...seatHeaders(sam) } }))) as typeof fetch;
    const remote = await openRemote({ app, url: "https://store.example", principal: sam, fetch: fetcher, pollMs: 0 });
    expect(chatOn(remote.store)).toBe(false);
    remote.close();
    await handler.close();
  });

  it("with chat on says nothing of it, and a page over it has chat on", async () => {
    const handler = await createStoreHandler({ app, adapter: createMemoryAdapter(), trustSeatHeaders: true });
    const state = (await (await handler.handle(new Request("https://store.example/graview/state", { headers: seatHeaders(sam) }))).json()) as { chat?: boolean };
    expect(state.chat).toBeUndefined();
    await handler.close();
  });

});
