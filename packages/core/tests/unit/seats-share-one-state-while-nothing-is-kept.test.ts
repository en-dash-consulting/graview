import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineMutation, defineNode, hidesFrom, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/*
 * SEATS SHARE ONE STATE WHILE NOTHING IS KEPT FROM THEM (Graview HQ
 * feature:f-host-turns-chat-off). The sights the framework folds into
 * every app over its own talk keep nothing until there is talk: until a
 * message is said, every seat is served the store's own answers, and may
 * share one reading of it, as before 0.2.18. Once one is said, the seats
 * are sighted ones, as an app's own sight makes them.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["editor"] };
const samsAi: Principal = { kind: "agent", id: "ai", name: "Helper", onBehalfOf: sam };

const plain = (): GraviewApp<AnySchema> => defineApp({ name: "plain", schema: createSchema([task]), mutations: [addTask] as never });
const sighted = (): GraviewApp<AnySchema> =>
  defineApp({ name: "sighted", schema: createSchema([task]), mutations: [addTask] as never, policy: { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: "*", kinds: ["task"] }] } });

const open = (app: GraviewApp<AnySchema>) =>
  new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, ...(app.policy ? { policy: app.policy } : {}), snapshot: { nodes: [], edges: [] } });

describe("a seat from whom nothing is kept", () => {
  it("is told the store's own answers in an app with no talk, as every seat was before the framework kept talk", () => {
    const store = open(plain());
    store.apply({ name: "add-task", args: { label: "Book the van" } }, { author: sam });
    expect(hidesFrom(store as never, sam)).toBe(false);
    // Two seats read one state, the store's own: the same records, not each a copy served to it.
    const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["owner"] };
    const [mine, hers] = [sam, nora].map((seat) => store.seenBy(seat).graph.snapshot().nodes);
    expect(mine![0]).toBe(store.graph.getNode("task:book-the-van"));
    expect(hers![0]).toBe(mine![0]);
  });

  it("is a sighted seat once there is talk it may not read, and stays one after that talk is taken back", () => {
    const store = open(plain());
    const kept = store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "What is open?", answer: "Nothing yet." } }, { author: samsAi });
    expect(hidesFrom(store as never, sam)).toBe(true);
    store.undo(kept.batch, { author: { kind: "system" } as never });
    expect(store.graph.nodesOfKind("message" as never)).toHaveLength(0);
    // The log still holds what was said: a seat that may not read it is still served the log redacted.
    expect(hidesFrom(store as never, sam)).toBe(true);
  });

  it("is sighted in an app that declares a sight of its own, talk or none", () => {
    expect(hidesFrom(open(sighted()) as never, sam)).toBe(true);
  });
});
