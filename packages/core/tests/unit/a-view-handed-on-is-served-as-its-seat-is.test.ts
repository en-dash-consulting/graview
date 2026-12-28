import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import "../../src/publishing.js";
import { bindSchema, nodeRef, Store, z, type AnySchema, type Principal } from "../../src/index.js";
import { PUBLISH } from "../../src/publish.js";
import { member, MUTATIONS, policy, schema, visitor } from "../support/kept-billing.js";

/**
 * A VIEW HANDED ON IS SERVED AS ITS SEAT IS. A seat's view asked for a
 * seat's view again, or for the store it is judged on, answers what the
 * store's own view of that seat answers: a field the seat's sight keeps is
 * no more said through the view than through the store.
 */
function misfit(billing: number): Store<AnySchema> {
  return new Store<AnySchema>({ schema: schema as never, mutations: MUTATIONS as never, policy, snapshot: { nodes: [{ id: "workspace:acme", kind: "workspace", name: "Acme", slug: "acme", billing }], edges: [] } as never });
}

/** What each way of reaching the visitor's view says of the store's problems. */
function said(store: Store<AnySchema>, seat: Principal): Record<string, string> {
  const viewOf = (view: Store<AnySchema>) => JSON.stringify(view.findings());
  /** The store a seat's view is judged on, asked without naming a seat: the view's own. */
  const judgedOf = (view: Store<AnySchema>) => (view as unknown as { judgedAs(other?: Principal): Store<AnySchema> }).judgedAs();
  return {
    store: viewOf(store.seenBy(seat)),
    again: viewOf(store.seenBy(seat).seenBy(seat)),
    fromMember: viewOf(store.seenBy(member).seenBy(seat)),
    bounded: viewOf(store.seenBy(seat).seenBy(member)),
    agent: viewOf(store.seenBy(seat).seenBy({ kind: "agent", id: "agent:helper", roles: ["member"] })),
    agentJudged: viewOf(judgedOf(store.seenBy({ kind: "agent", id: "agent:helper", roles: ["member"], onBehalfOf: seat }))),
    judged: viewOf(store.seenBy(seat).judgedAs(seat) as Store<AnySchema>),
    judgedUnnamed: viewOf(judgedOf(store.seenBy(seat))),
    judgedAgain: viewOf(store.seenBy(seat).seenBy(seat).judgedAs(seat) as Store<AnySchema>),
  };
}

describe("a view handed on is served as its seat is", () => {
  it("says the visitor's problems through a view of a view, or the store it is judged on, as the store's own view of the visitor says them", () => {
    const one = said(misfit(4040), visitor);
    for (const [way, text] of Object.entries(one)) {
      expect({ way, text }).toEqual({ way, text: one.store });
      expect(text).not.toContain("4040");
    }
    expect(one).toEqual(said(misfit(5050), visitor));
  });

  it("tells a reader of an app that publishes nothing of a kept field once the record is gone from the head", () => {
    const { defineMutation } = bindSchema(schema);
    const remove = defineMutation("remove-workspace", {
      title: "Remove the workspace",
      subject: { kinds: ["workspace"], arg: "id" },
      input: z.object({ id: nodeRef(["workspace"]) }),
      apply(ctx, args) {
        ctx.removeNode(args.id);
      },
    });
    const told = (billing: number) => {
      const store = new Store<AnySchema>({
        schema: schema as never,
        mutations: [...MUTATIONS, remove] as never,
        policy,
        publishing: { mode: "on-publish", working: ["member"], publishers: ["member"] },
        snapshot: { nodes: [{ id: "workspace:acme", kind: "workspace", name: "Acme", slug: "acme", billing }], edges: [] } as never,
      });
      store.apply({ name: PUBLISH, args: {} }, { author: member });
      store.apply({ name: "remove-workspace", args: { id: "workspace:acme" } }, { author: member });
      return [store.seenBy(visitor).findings(), store.seenBy(visitor).seenBy(visitor).findings()].map((findings) => JSON.stringify(findings));
    };
    const one = told(4040);
    for (const text of one) expect(text).not.toContain("4040");
    expect(one).toEqual(told(5050));
  });

  it("still tells the member, who sees the field, of the problem through a view of a view", () => {
    const store = misfit(4040);
    expect(store.seenBy(member).seenBy(member).findings()).toContainEqual(expect.objectContaining({ detail: "billing" }));
  });
});
