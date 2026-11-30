import { createSchema, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "@graview/core";
import { threadsIn, messagesIn } from "@graview/core/rooms";
import { describe, expect, it } from "vitest";
import { createToolRuntime, toolDefinitions } from "../../src/index.js";

/*
 * AN AGENT'S SEAT REPLIES IN A THREAD (Graview HQ
 * feature:f-chat-threads-and-plain-words): `post-message` is a tool that
 * takes the message it answers, and a reply the seat posts is filed under
 * that message as a person's is.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const app = defineApp({ name: "household", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } } });

describe("an agent's seat in a room", () => {
  it("is given post-message with replyTo, and its reply is filed under the message it answers", async () => {
    const tool = toolDefinitions(app as never).definitions.find((one) => one.name === "post-message");
    expect(Object.keys((tool?.inputSchema as { properties?: Record<string, unknown> }).properties ?? {})).toContain("replyTo");
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never });
    const sam: Principal = { kind: "human", id: "p-sam", name: "Sam" };
    store.apply({ name: "post-message", args: { room: "household", body: "Who has the van keys?" } }, { author: sam });
    const first = messagesIn(store.graph as never, "household")[0]!;
    const agent: Principal = { kind: "agent", id: "agent:helper", name: "Helper", onBehalfOf: sam };
    const runtime = createToolRuntime(store, { author: agent });
    const said = await runtime.call("post-message", { room: "household", body: "They are on the hook.", replyTo: first.id });
    expect(JSON.stringify(said)).not.toMatch(/refused|error/i);
    const [thread] = threadsIn(messagesIn(store.graph as never, "household"));
    expect(thread!.replies.map((one) => [one.author, one.body])).toEqual([["agent:helper", "They are on the hook."]]);
  });
});
