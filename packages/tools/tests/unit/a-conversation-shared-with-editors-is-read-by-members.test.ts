import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "@graview/core";
import { interactionTurn, type AiInteraction } from "@graview/core/catalog";
import { createToolRuntime } from "../../src/index.js";

/**
 * A CONVERSATION SHARED WITH THE APP'S EDITORS IS READ BY ITS MEMBERS WHO
 * HOLD AN EDITOR ROLE (Graview HQ
 * feature:f-ai-conversation-shared-with-editors-is-members-only):
 * `list_conversations` reads one back for an agent acting for a member with
 * an editor role, and not for one acting for a person on a link who is not
 * a member (`Principal.linkVisitor`), whatever the link's role — on the
 * store's own view and on a store handed the whole graph alike.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const app = defineApp({ name: "chores", schema: createSchema([task]), mutations: [], policy: { grants: [{ roles: ["keeper"], mutations: "*" }, { roles: "*", mutations: [] }] } });
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["keeper"] };
const otto: Principal = { kind: "human", id: "user:otto", name: "Otto", roles: ["keeper"], linkVisitor: true };
const ottoJoined: Principal = { kind: "human", id: "user:otto", name: "Otto", roles: ["keeper"] };
const entry = (id: string, said: string): AiInteraction => ({ id, at: "2026-12-04T10:00:00Z", by: { kind: "human", id: "user:sam" }, target: { on: "record", id: "t-1" }, targetLabel: "Book the van", ask: { kind: "ask", said }, offered: [], outcome: "offered", answer: "Nobody yet." });

function shared(): Store<AnySchema> {
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy!, snapshot: { nodes: [{ id: "t-1", kind: "task", label: "Book the van" }] as never, edges: [] } });
  store.apply(interactionTurn(store, entry("ai-1", "Who books the van?"))!, { author: { kind: "agent", id: "ai", name: "Graview", onBehalfOf: sam } });
  const opener = (store.graph.nodesOfKind("message" as never) as unknown as { readonly id: string; readonly replyTo?: string }[]).find((one) => one.replyTo === undefined)!;
  store.apply({ name: "share-conversation", args: { id: opener.id, with: "editors" } }, { author: sam });
  return store;
}

/** The store as a host hands a page the whole graph: every seat is served all of it. */
function whole(store: Store<AnySchema>): Store<AnySchema> {
  const handed: Store<AnySchema> = new Proxy(store, {
    get(target, key) {
      if (key === "seenBy") return () => handed;
      const value = Reflect.get(target, key, target) as unknown;
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value;
    },
  });
  return handed;
}

const listed = async (store: Store<AnySchema>, person: Principal) =>
  ((await createToolRuntime(store, { author: { kind: "agent", id: "claude", name: "Claude", roles: ["keeper"], onBehalfOf: person } }).call("list_conversations", {})) as { data: { total: number } }).data.total;

describe("list_conversations, for a conversation shared with the app's editors", () => {
  for (const [handed, given] of [["served the seat's view", (store: Store<AnySchema>) => store], ["handed the whole graph", whole]] as const) {
    it(`reads it for a member with an editor role and not for a person on a link with it, ${handed}`, async () => {
      expect(await listed(given(shared()), ottoJoined)).toBe(1);
      expect(await listed(given(shared()), sam)).toBe(1);
      expect(await listed(given(shared()), otto)).toBe(0);
    });
    it(`reads every one for the host's own seat, ${handed}`, async () => {
      const store = given(shared());
      const read = (await createToolRuntime(store, { author: { kind: "system", id: "host" } }).call("list_conversations", {})) as { data: { total: number } };
      expect(read.data.total).toBe(1);
    });
  }
});
