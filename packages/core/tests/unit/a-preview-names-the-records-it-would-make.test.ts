import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineInvariant, defineMutation, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { answerSeenBy } from "../../src/seat.js";
import "../../src/lines.js";

/*
 * A PREVIEW NAMES THE RECORDS IT WOULD MAKE (Graview HQ
 * feature:f-host-turns-chat-off). Asked of a seat, a preview's problems
 * are judged over what the seat would be served after the change: a record
 * the change would make, of a kind the seat sees, is in that world, and a
 * rule it would break names it. 0.2.17 said so; 0.2.18 folded a sight
 * over the framework's own talk into every app, which made every seat a
 * sighted one, and a preview of several calls — its ops marked not kept —
 * was judged as a change already made, taken back from a world that never
 * held what it would make: the problems naming that record went quiet.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1), owner: z.string().optional() }), plural: "Tasks" });
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
const owned = defineInvariant("a-task-has-an-owner", {
  scope: { kind: "task" },
  evaluate: ({ subject }) =>
    (subject as unknown as { owner?: string }).owner ? [] : [{ invariant: "a-task-has-an-owner", label: "A task has an owner", message: `${(subject as unknown as { label: string }).label} has no owner`, subjectId: subject.id, nodeIds: [subject.id], repairs: [] }],
});

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["editor"] };
const samsAi: Principal = { kind: "agent", id: "ai", name: "Helper", onBehalfOf: sam };

const plain = (): GraviewApp<AnySchema> => defineApp({ name: "plain", schema: createSchema([task]), mutations: [addTask] as never, invariants: [owned] as never });
const sighted = (): GraviewApp<AnySchema> =>
  defineApp({ name: "sighted", schema: createSchema([task]), mutations: [addTask] as never, invariants: [owned] as never, policy: { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: "*", kinds: ["task"] }] } });

const open = (app: GraviewApp<AnySchema>) =>
  new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, invariants: app.invariants as never, ...(app.policy ? { policy: app.policy } : {}), snapshot: { nodes: [], edges: [] } });

const call = { name: "add-task", args: { label: "Book the van" } };
const said = (told: { readonly introduces?: readonly { readonly message: string }[] }) => (told.introduces ?? []).map((one) => one.message.split(" — ")[0]);
// A single call's preview, and a preview of several calls as one gesture (`previewAll`, whose ops are marked not kept), each as the seat is told it.
const named = (store: Store<AnySchema>) => ({
  one: said(answerSeenBy(store as never, sam, store.preview(call, undefined, { author: sam }))),
  several: said(answerSeenBy(store as never, sam, store.previewAll([call], { author: sam }) as never)),
});
const both = { one: ["Book the van has no owner"], several: ["Book the van has no owner"] };

describe("a preview, as a seat is told it", () => {
  it("names the record the change would make, in an app that declares no sight", () => {
    expect(named(open(plain()))).toEqual(both);
  });

  it("names it still once somebody has kept a conversation with the AI", () => {
    const store = open(plain());
    store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "What is open?", answer: "Nothing yet." } }, { author: samsAi });
    expect(named(store)).toEqual(both);
  });

  it("names it in an app whose sight lets the seat see what it would make", () => {
    expect(named(open(sighted()))).toEqual(both);
  });
});
