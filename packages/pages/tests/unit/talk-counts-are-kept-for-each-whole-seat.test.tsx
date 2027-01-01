// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import "@graview/core/serving";
import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { talkCountsOf, useTalkCounts } from "../../src/talk-door.js";

/*
 * TALK COUNTS ARE KEPT FOR EACH WHOLE SEAT. The counts on a list are read
 * once per store and seat; the same account viewing the app bounded by
 * another seat's sight is another seat, counted as both see the app.
 */
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People", people: true } as never);
const app = defineApp({ name: "household", schema: createSchema([task, person]), mutations: [], policy: { grants: [{ roles: ["keeper"], mutations: "*" }, { roles: "*", mutations: [] }] } });
const sam: Principal = { kind: "human", id: "p-sam", name: "Sam", roles: ["keeper"] };
const otto: Principal = { kind: "human", id: "p-otto", name: "Otto", roles: ["keeper"] };
/** Otto on a link, not a member: a conversation shared with the editors is not his to read. */
const ottoOnALink: Principal = { ...otto, linkVisitor: true };
/** Otto's seat, bounded by his seat on the link. */
const ottoWithin: Principal = { ...otto, boundBy: ottoOnALink };

function household() {
  let clock = 0;
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-04T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [{ id: "t-van", kind: "task", label: "Book the van" }, { id: "p-sam", kind: "person", label: "Sam" }, { id: "p-otto", kind: "person", label: "Otto" }], edges: [] } as never,
  });
  store.apply({ name: "keep-ai-turn", args: { room: "~asks", about: "t-van", ask: "When is the van booked?", answer: "It is not booked yet.", door: "menu" } }, { author: { kind: "agent", id: "ai", name: "Helper", onBehalfOf: sam } });
  const opener = (store.graph.nodesOfKind("message" as never) as unknown as readonly { readonly id: string; readonly replyTo?: string }[]).find((one) => one.replyTo === undefined)!;
  store.apply({ name: "share-conversation", args: { id: opener.id, with: "editors" } }, { author: sam });
  return store;
}

const roots: { unmount(): void }[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = "";
});

function Counted({ store, principal }: { readonly store: Store<AnySchema>; readonly principal: Principal }) {
  const counts = useTalkCounts(store, principal.roles, principal.id, principal);
  return <output>{String(counts.get("t-van") ?? 0)}</output>;
}

function counted(store: Store<AnySchema>, principal: Principal): string {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(<Counted store={store} principal={principal} />));
  return host.textContent ?? "";
}

describe("talk counts", () => {
  it("are counted again for the same account bounded by another seat", () => {
    const store = household();
    expect(talkCountsOf(store, ottoWithin.roles, ottoWithin.id, ottoWithin).get("t-van")).toBeUndefined();
    expect(counted(store, otto)).toBe("2");
    expect(counted(store, ottoWithin)).toBe("0");
  });
});
