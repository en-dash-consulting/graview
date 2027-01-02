import { describe, expect, it } from "vitest";
import { z } from "zod";
import { bindSchema, createSchema, defineApp, defineNode, PUBLISH, Store, withhold, type Principal } from "../../src/index.js";
import "../../src/publishing.js";
import "../../src/serving-present.js";

/**
 * A WITHHELD PUBLISH SAYS HOW FAR READERS ARE SERVED (Roadmap
 * f-publishing-lifecycle). A seat kept from who published — a reader on
 * the app's link, served the app as it is now — is served the publish
 * withheld, and the op still says the seq readers are served through: the
 * one thing a reader's own copy draws the app by. Nothing else of it is
 * served: no author, call, sentence or count of what it published.
 */
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }) });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  describe: (args) => `Add “${args.label}”`,
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.label });
  },
});
const app = defineApp({ name: "withheld-publish", schema, mutations: [add], policy: { roles: ["owner"], grants: [{ roles: ["owner"], mutations: "*" }] }, publishing: { mode: "on-publish", working: ["owner"] }, version: 1 });
const owner: Principal = { kind: "human", id: "acct-olive", name: "Olive Owner", roles: ["owner"] };
const signedOut: Principal = { kind: "human", id: "visitor:v1", shared: true, visitorKey: "v1" };
const linkVisitor: Principal = { kind: "human", id: "acct-lina", name: "Lina", linkVisitor: true };

/** The same app with a sight declared: a seat's view of the log is judged by it, and a publish withheld through `withhold`. */
const sighted = { ...app.policy!, sees: [{ roles: "*" as const, kinds: ["task"] }] };

const published = (policy = app.policy!) => {
  const store = new Store({ schema, mutations: app.mutations ?? [], policy, publishing: app.publishing!, snapshot: { nodes: [], edges: [] } as never });
  store.apply({ name: "add", args: { id: "t1", label: "One" } }, { author: owner });
  store.apply({ name: "add", args: { id: "t2", label: "Two" } }, { author: owner });
  store.apply({ name: PUBLISH, args: {} }, { author: owner });
  return store;
};

describe("a withheld publish says how far readers are served", () => {
  it("keeps the seq it publishes through, and nothing else of who published or what", () => {
    const store = published();
    const publish = store.log.all().at(-1)!;
    const kept = withhold(publish, () => true);
    expect(kept).toMatchObject({ withheld: true, publishedThrough: 3, mutation: null, primitives: [], reads: [], writes: [] });
    expect(kept.intent).not.toContain("2 changes");
    expect(JSON.stringify(kept)).not.toMatch(/acct-olive|Olive|owner|Publish/);
  });

  for (const [sight, policy] of [["", app.policy!], [", with a sight declared", sighted]] as const) {
    for (const [who, reader] of [["a signed-out reader", signedOut], ["a signed-in link visitor", linkVisitor]] as const) {
      it(`is how ${who} is served the publish${sight}, and its copy of the log says the same seq the store does`, () => {
        const store = published(policy);
        const served = store.seenBy(reader).log.all();
        const publish = served.find((op) => op.seq === 2)!;
        expect(publish).toMatchObject({ withheld: true, publishedThrough: 3 });
        expect(JSON.stringify(publish)).not.toMatch(/acct-olive|Olive|owner|Publish/);
        const copy = new Store({ schema, mutations: app.mutations ?? [], policy, publishing: app.publishing!, snapshot: store.seenBy(reader).snapshot() as never, log: served });
        expect(copy.publishedSeq).toBe(store.publishedSeq);
        expect(copy.seenBy(reader).graph.allNodes().map((node) => node.id).sort()).toEqual(["t1", "t2"]);
      });
    }
  }
});
