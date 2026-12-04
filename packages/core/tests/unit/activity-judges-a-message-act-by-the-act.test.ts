import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { foldDigests } from "../../src/history.js";

/*
 * ACTIVITY JUDGES A MESSAGE ACT BY THE ACT (Graview HQ
 * feature:f-message-acts-judged-by-the-act). Activity's digest left out a
 * batch made only of `post-message`, `edit-message` and `remove-message` by
 * name, so an app that declares a `message` kind of its own never saw its
 * own posts in Activity. Talk in one of the framework's rooms is still the
 * room's to say; an app's own message acts are ordinary acts.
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

const ownMessages = (): GraviewApp<AnySchema> => defineApp({ name: "noticeboard", schema: createSchema([message]), mutations: [postMessage] as never });
const talking = (): GraviewApp<AnySchema> => defineApp({ name: "talking", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } } });

const open = (app: GraviewApp<AnySchema>) =>
  new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, ...(app.policy ? { policy: app.policy } : {}) });

const rowsOf = (store: Store<AnySchema>) => foldDigests(store.batches(), (id) => store.log.get(id), (name) => store.declaredAct(name));

describe("Activity's digest", () => {
  it("lists a post, an edit and a removal of an app's own message kind as ordinary acts", () => {
    const store = open(ownMessages());
    store.apply({ name: "post-message", args: { body: "The hall is booked" } }, { author: sam });
    const [posted] = store.graph.nodesOfKind("message" as never) as unknown as { id: string }[];
    store.apply({ name: "edit-message", args: { id: posted!.id, body: "The hall is booked for Friday" } }, { author: sam });
    store.apply({ name: "remove-message", args: { id: posted!.id } }, { author: sam });
    const rows = rowsOf(store);
    expect(rows.map((row) => ("batch" in row ? row.batch.ops[0]?.mutation?.name : undefined))).toEqual(["post-message", "edit-message", "remove-message"]);
  });

  it("still leaves talk in one of the framework's rooms to the room", () => {
    const store = open(talking());
    store.apply({ name: "post-message", args: { room: "household", body: "Hello" } }, { author: sam });
    expect(store.batches().length).toBeGreaterThan(0);
    expect(rowsOf(store)).toEqual([]);
  });
});
