import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "@graview/core";
import { interactionTurn, type AiInteraction } from "@graview/core/catalog";
import { createToolRuntime } from "../../src/index.js";

/**
 * AN AGENT READS ITS OWN PAST CONVERSATIONS (Graview HQ
 * feature:f-conversations-in-the-graph): `list_conversations` reads back
 * what the person it acts for asked the app's AI and what it said, as they
 * may see it — never somebody else's private one — and the acts that keep a
 * conversation are no tool of its.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const app = defineApp({ name: "chores", schema: createSchema([task]), mutations: [] });
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: [] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: [] };
const entry = (id: string, said: string): AiInteraction => ({ id, at: "2026-11-29T10:00:00Z", by: { kind: "human", id: "user:sam" }, target: { on: "record", id: "t-1" }, targetLabel: "Book the van", ask: { kind: "ask", said }, offered: [], outcome: "offered", answer: "Nobody yet." });

describe("an agent's conversations with the AI", () => {
  it("are read back by list_conversations as the person it acts for sees them", async () => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy!, snapshot: { nodes: [{ id: "t-1", kind: "task", label: "Book the van" }] as never, edges: [] } });
    store.apply(interactionTurn(store, entry("ai-1", "Who books the van?"))!, { author: { kind: "agent", id: "ai", name: "Graview", onBehalfOf: sam } });
    const samsAgent = createToolRuntime(store, { author: { kind: "agent", id: "claude", name: "Claude", onBehalfOf: sam } });
    expect(samsAgent.definitions.map((tool) => tool.name)).toContain("list_conversations");
    expect(samsAgent.definitions.map((tool) => tool.name)).not.toContain("keep-ai-turn");
    const read = (await samsAgent.call("list_conversations", {})) as { ok: true; data: { conversations: { room: string; about?: string; said: { by: string; text: unknown }[] }[]; total: number } };
    expect(read.data.total).toBe(1);
    expect(read.data.conversations[0]).toMatchObject({ room: "~asks", about: "t-1" });
    expect(read.data.conversations[0]!.said.map((one) => one.text)).toEqual(["Who books the van?", "Nobody yet."]);
    const norasAgent = createToolRuntime(store, { author: { kind: "agent", id: "claude", name: "Claude", onBehalfOf: nora } });
    expect(((await norasAgent.call("list_conversations", {})) as { data: { total: number } }).data.total).toBe(0);
  });
});
