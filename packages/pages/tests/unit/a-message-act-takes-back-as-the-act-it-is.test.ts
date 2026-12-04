import { createSchema, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { onlySaid } from "../../src/take-back.js";

/*
 * A MESSAGE ACT TAKES BACK AS THE ACT IT IS (Graview HQ
 * feature:f-message-acts-judged-by-the-act). The routed face floats no
 * "Take back" over a message sent in one of the framework's rooms; it told
 * one by the name `post-message`, so an app's own `message` kind's post got
 * no offer either. Judged by the act, an app's own post is offered back like
 * any other act, and a room's is still not.
 */

const message = defineNode("message", { fields: z.object({ body: z.string().min(1) }), plural: "Messages" });
const postMessage = defineMutation("post-message", {
  title: "Post a message",
  creates: ["message"],
  input: z.object({ body: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.body, "message"), kind: "message", body: args.body } as never);
  },
});
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["editor"] };

const open = (app: GraviewApp<AnySchema>) =>
  new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, ...(app.policy ? { policy: app.policy } : {}) });

const lastBatch = (store: Store<AnySchema>) => store.batches().at(-1)!.id;

describe("the way back after a message", () => {
  it("is offered for a post of an app's own message kind", () => {
    const store = open(defineApp({ name: "noticeboard", schema: createSchema([message]), mutations: [postMessage] as never }));
    store.apply({ name: "post-message", args: { body: "The hall is booked" } }, { author: sam });
    expect(onlySaid(store, lastBatch(store))).toBe(false);
  });

  it("is not offered for a message sent in one of the framework's rooms", () => {
    const store = open(defineApp({ name: "talking", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } } }));
    store.apply({ name: "post-message", args: { room: "household", body: "Hello" } }, { author: sam });
    expect(onlySaid(store, lastBatch(store))).toBe(true);
  });
});
