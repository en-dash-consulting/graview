import { createMemoryAdapter, createSchema, defineApp, defineNode, roomsOfSchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, openRemote, seatHeaders } from "../../src/index.js";

/*
 * A SERVER THAT SUPPLIES TALK OPENS ITS PAGES WITH THE SAME ROOMS (Graview HQ
 * feature:f-talk-to-the-app). A host that opens its store with `talk` has
 * the standard rooms though the app declares none; its state says so, and a
 * page that opens the store over the wire folds the same rooms in, so what
 * one says the other reads.
 */

const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const app = defineApp({ name: "household", schema: createSchema([task]), mutations: [] });
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam" };

describe("a server that supplies talk", () => {
  it("has the standard rooms, says so in its state, and a page over it reads what is said there", async () => {
    const handler = await createStoreHandler({ app, adapter: createMemoryAdapter(), talk: true, trustSeatHeaders: true });
    handler.store.apply({ name: "post-message", args: { room: "everyone", body: "Hello" } }, { author: sam });
    const state = (await (await handler.handle(new Request("https://store.example/graview/state", { headers: seatHeaders(sam) }))).json()) as { talk?: unknown };
    expect(state.talk).toEqual({});
    const fetcher = (async (url: string, init?: RequestInit) => handler.handle(new Request(url, { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...seatHeaders(sam) } }))) as typeof fetch;
    const remote = await openRemote({ app, url: "https://store.example", principal: sam, fetch: fetcher, pollMs: 0 });
    expect(Object.keys(roomsOfSchema(remote.store.schema) ?? {})).toEqual(["everyone", "comments", "owners"]);
    expect((remote.store.graph.nodesOfKind("message" as never) as unknown as { body: string }[]).map((one) => one.body)).toEqual(["Hello"]);
    remote.close();
    await handler.close();
  });

  it("without it says nothing of talk", async () => {
    const handler = await createStoreHandler({ app, adapter: createMemoryAdapter(), trustSeatHeaders: true });
    const state = (await (await handler.handle(new Request("https://store.example/graview/state", { headers: seatHeaders(sam) }))).json()) as { talk?: unknown };
    expect(state.talk).toBeUndefined();
    await handler.close();
  });
});
