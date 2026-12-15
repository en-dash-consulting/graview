import { createSchema, defineNode, linkedRecordField, Store, type AnySchema } from "@graview/core";
import { linkedRecordsOver } from "@graview/core/linked";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createToolRuntime } from "../../src/index.js";

/**
 * A SEAT FINDS ANY RECORD IN ANY APP (Graview HQ
 * feature:f-any-record-reference). A relation to any record in any app
 * names no app to look in, so `find_linked` asks which app's kind (`in`,
 * "@nick/house/house"), and answers each record with the value the edit
 * takes: the record named whole.
 */
const house = defineNode("house", { fields: z.object({ street: z.string() }), label: (node: { street: string }) => node.street });
const houses = new Store<AnySchema>({ schema: createSchema([house]) as AnySchema, snapshot: { nodes: [{ id: "h1", kind: "house", street: "12 Elm Street" }], edges: [] } as never });
const shelf = defineNode("shelf", { fields: z.object({ name: z.string(), pinned: linkedRecordField("@*").optional() }) });
const shelves = () => new Store<AnySchema>({ schema: createSchema([shelf]) as AnySchema, snapshot: { nodes: [{ id: "s1", kind: "shelf", name: "Reading" }], edges: [] } as never });
const host = linkedRecordsOver({ "@nick/house": { store: houses, name: "House" } });

describe("an agent's seat and a relation to any record in any app", () => {
  it("is asked which app's kind to find in, finds there, and links the record named whole", async () => {
    const store = shelves();
    const seat = createToolRuntime(store, { author: { kind: "agent", id: "agent:helper" }, linked: host });
    expect(await seat.call("find_linked", { relation: "pinned", query: "elm" })).toMatchObject({ ok: false, error: expect.stringContaining('say which app\'s kind to find in with in, like "@nick/house/house"') });
    const found = await seat.call("find_linked", { relation: "pinned", in: "@nick/house/house", query: "elm" });
    expect(found).toMatchObject({ ok: true, data: { app: "@nick/house", records: [{ value: "@nick/house/house:h1", label: "12 Elm Street" }] } });
    expect((await seat.call("edit-shelf", { id: "s1", pinned: "@nick/house/house:h1" })).ok).toBe(true);
    expect(await seat.call("find_linked", { relation: "pinned", of: "s1" })).toMatchObject({ ok: true, data: { app: "any app", records: [{ value: "@nick/house/house:h1", label: "12 Elm Street" }] } });
  });
});
