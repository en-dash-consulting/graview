import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStudio } from "../../src/index.js";

/*
 * THE STUDIO JUDGES A CHANGE WITH WHAT THE APP HOLDS (Graview HQ
 * feature:f-host-turns-chat-off). Handed the store's graph (`held`), a
 * change that names a kind of the app's own `message` over the
 * conversations the app keeps with its AI is an error before Apply, not a
 * store that will not open afterwards.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({ name: "plain", schema: createSchema([task]), mutations: [] });
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam" };

function holding() {
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never });
  store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "What is open?", answer: "Nothing yet." } }, { author: { kind: "agent", id: "ai", name: "Helper", onBehalfOf: sam } });
  return store.graph;
}

describe("a change in the studio, handed what the app holds", () => {
  it("is refused where it names a kind of the app's own message over kept conversations, and not where the app holds none", () => {
    const codes = (studio: ReturnType<typeof createStudio>) => studio.check().findings.filter((one) => one.code.endsWith("ai-room-kind-taken")).map((one) => one.severity);
    const held = createStudio(app, { held: holding() });
    held.store.apply({ name: "add-kind", args: { label: "message", plural: "messages" } });
    expect(codes(held)).toEqual(["error"]);
    const quiet = createStudio(app);
    quiet.store.apply({ name: "add-kind", args: { label: "message", plural: "messages" } });
    expect(codes(quiet)).toEqual(["warning"]);
  });
});
