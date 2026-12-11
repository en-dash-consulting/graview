import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, rememberUpload, Store, z, type AnySchema, type FileValue, type Principal } from "@graview/core";
import { createToolRuntime } from "../../src/index.js";

/**
 * AN AGENT SEES THE PICTURES IN A THREAD IT MAY READ (Graview HQ
 * feature:f-chat-pictures): a message's pictures come to an agent as a
 * reference it can open (an href on the host, its name and what it shows)
 * when it reads the message and when it reads back a conversation with the
 * AI, as the person it acts for may see them; it attaches one with
 * post-message; and an agent for somebody who may not read the message is
 * told nothing of it.
 */
const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const app = defineApp({ name: "chores", schema: createSchema([task, ...installation.kinds]), mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }] }) });
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const ada: Principal = { kind: "human", id: "user:ada", name: "Ada", roles: ["member"] };
const screenshot: FileValue = { href: "/graview/files/3f9a.png", name: "screenshot.png", type: "image/png", bytes: 48_213, caption: "The booking page" };
// Uploaded from this page: a store whose host says nothing of pictures lets a seat attach it.
rememberUpload(screenshot.href);

function open() {
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy!,
    talk: true,
    snapshot: {
      nodes: [
        { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["member"], status: "active" },
        { id: "user:ada", kind: "user", label: "Ada", email: "ada@home.test", roles: ["member"], status: "active" },
        { id: "t-1", kind: "task", label: "Book the van" },
      ] as never,
      edges: [],
    },
  });
}

const agentFor = (store: Store<AnySchema>, person: Principal) => createToolRuntime(store, { author: { kind: "agent", id: "claude", name: "Claude", onBehalfOf: person } });

describe("an agent and the pictures in what was said", () => {
  it("attaches one with post-message, and reads it back on the message as whoever may read it", async () => {
    const store = open();
    const sams = agentFor(store, sam);
    const posted = (await sams.call("post-message", { room: "owners", body: "This is what I see", pictures: [screenshot] })) as { ok: boolean };
    expect(posted.ok).toBe(true);
    // A picture nothing here stored for it: refused.
    const stray = (await sams.call("post-message", { room: "owners", body: "And this", pictures: [{ ...screenshot, href: "/graview/files/0b1c.png" }] })) as { ok: boolean };
    expect(stray.ok).toBe(false);
    const id = (store.graph.nodesOfKind("message")[0] as unknown as { id: string }).id;
    const read = (await sams.call("get_node", { id })) as { ok: boolean; data: { node: { pictures?: { href: string; name: string; caption?: string }[] } } };
    expect(read.ok).toBe(true);
    expect(JSON.stringify(read.data.node)).toContain(screenshot.href);
    // Ada's agent may not read a request Sam sent the owners: nothing of it, its picture included.
    const adas = (await agentFor(store, ada).call("get_node", { id })) as { ok: boolean };
    expect(adas.ok).toBe(false);
    expect(JSON.stringify(adas)).not.toContain(screenshot.href);
  });

  it("reads the pictures of its own conversations with the AI back with list_conversations", async () => {
    const store = open();
    store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "What is wrong here?", askPictures: [screenshot], answer: "The date is in the past." } }, { author: { kind: "agent", id: "ai", name: "Graview", onBehalfOf: sam } });
    const read = (await agentFor(store, sam).call("list_conversations", {})) as { data: { conversations: { said: { pictures?: unknown }[] }[] } };
    expect(read.data.conversations[0]!.said[0]!.pictures).toEqual([{ href: screenshot.href, name: screenshot.name, type: screenshot.type, caption: screenshot.caption }]);
    const adas = (await agentFor(store, ada).call("list_conversations", {})) as { data: { total: number } };
    expect(adas.data.total).toBe(0);
  });
});
