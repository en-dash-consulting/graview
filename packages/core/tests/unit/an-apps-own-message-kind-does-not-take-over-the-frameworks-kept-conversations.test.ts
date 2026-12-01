import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { checkApp, compileDocument } from "../../src/check.js";

/*
 * AN APP'S OWN MESSAGE KIND DOES NOT TAKE OVER THE FRAMEWORK'S KEPT
 * CONVERSATIONS (Graview HQ feature:f-host-turns-chat-off). An app keeps
 * what its people ask its AI as records of the framework's `message` kind.
 * A later declaration that says a `message` kind of its own is not given
 * the framework's, and those records are not made the app's own: the store
 * will not open so, and `graview check`, told what the app holds, says so
 * as an error first.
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
// The app's own kind, by the framework's name, with fields a kept conversation's records would fit.
const ownMessage = defineNode("message", {
  fields: z.object({ room: z.string(), body: z.string(), author: z.string(), at: z.string(), authorName: z.string().optional(), authorKind: z.string().optional(), asker: z.string().optional(), door: z.string().optional(), replyTo: z.string().optional(), interaction: z.string().optional(), about: z.string().optional() }).passthrough(),
  plural: "Messages",
});

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["editor"] };
const samsAi: Principal = { kind: "agent", id: "ai", name: "Helper", onBehalfOf: sam };

const before = (): GraviewApp<AnySchema> => defineApp({ name: "plain", schema: createSchema([task]), mutations: [addTask] as never });
const after = (): GraviewApp<AnySchema> => defineApp({ name: "plain", schema: createSchema([task, ownMessage]), mutations: [addTask] as never });

const open = (app: GraviewApp<AnySchema>, from?: { snapshot?: unknown; log?: unknown }) =>
  new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, ...(app.policy ? { policy: app.policy } : {}), ...(from?.snapshot ? { snapshot: from.snapshot as never } : {}), ...(from?.log ? { log: from.log as never } : {}) });

/** A store of the app before, where Sam kept a conversation with the AI. */
function holding() {
  const store = open(before());
  store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "What is open?", answer: "Nothing yet." } }, { author: samsAi });
  return store;
}

describe("an app's own message kind", () => {
  it("does not open over the framework's kept conversations as its own records", () => {
    const store = holding();
    expect(() => open(after(), { snapshot: store.graph.snapshot() })).toThrow(/of its own/);
    expect(() => open(after(), { log: store.log.all() })).toThrow(/of its own/);
  });

  it("opens over a graph that keeps none, as it did", () => {
    expect(() => open(after(), { snapshot: open(before()).graph.snapshot() })).not.toThrow();
  });

  it("is an error to graview check once the app holds kept conversations, and a warning while it holds none", () => {
    const held = holding().graph;
    const judged = (options?: { held: typeof held }) => checkApp(after(), options).findings.filter((finding) => finding.code === "ai-room-kind-taken").map((finding) => finding.severity);
    expect(judged({ held })).toEqual(["error"]);
    expect(judged()).toEqual(["warning"]);
  });

  it("is an error to a document's checked compile once the app holds them", () => {
    const held = holding().graph;
    const document = { format: "graview-document", formatVersion: 1, name: "Plain", kinds: { task: { fields: { label: { type: "string", required: true } } }, message: { fields: { body: { type: "string" } } } } };
    const compiled = compileDocument(document as never, { held });
    expect(compiled.ok).toBe(false);
    expect(compiled.findings.filter((finding) => finding.code === "ai-room-kind-taken").map((finding) => finding.severity)).toEqual(["error"]);
    const quiet = compileDocument(document as never);
    expect(quiet.findings.filter((finding) => finding.code === "ai-room-kind-taken").map((finding) => finding.severity)).toEqual(["warning"]);
  });
});
