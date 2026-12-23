import "@graview/core/tidying";
import { bindSchema, createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createToolRuntime, toolDefinitions } from "../../src/index.js";

/*
 * THE TOOL SURFACE OFFERS PEOPLE WHO CAME BY THE LINK NO ACT, IN AN APP
 * THAT DECLARES NO PERMISSIONS. Its members are offered every act, as
 * before; a model acting for somebody on the link is handed the tools that
 * read, and none that changes the app, as the store offers them.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const jot = defineMutation("jot", {
  title: "Jot a note",
  creates: ["note"],
  input: z.object({ label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId("note"), kind: "note", label: args.label });
  },
});
const app = defineApp({ name: "Notes", schema, mutations: [jot] });
const member: Principal = { kind: "human", id: "ann", roles: [] };
const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "first" };
const linkVisitor: Principal = { kind: "human", id: "bo", roles: [], linkVisitor: true };
const agentFor = (one: Principal): Principal => ({ kind: "agent", id: "helper", onBehalfOf: one });

describe("the tools of somebody who came by the link, where no policy is declared", () => {
  it("offer a member's agent the app's acts", () => {
    expect(toolDefinitions(app as never, agentFor(member)).definitions.map((tool) => tool.name)).toEqual(expect.arrayContaining(["jot", "undo_batch"]));
  });

  it("offer no act to the shared seat or a person on the link, as the store does", () => {
    const store = new Store<AnySchema>({ schema, mutations: app.mutations as never, policy: app.policy });
    for (const one of [seat, linkVisitor, agentFor(seat), agentFor(linkVisitor)]) {
      expect(store.permittedMutations(one).map((act) => act.name)).not.toContain("jot");
      const tools = toolDefinitions(app as never, one).definitions.map((tool) => tool.name);
      for (const name of ["jot", "undo_batch", "act_on_several"]) expect(tools).not.toContain(name);
      const runtime = createToolRuntime(store, { author: one }).definitions.map((tool) => tool.name);
      for (const name of ["jot", "undo_batch", "act_on_several"]) expect(runtime).not.toContain(name);
    }
  });

  it("still hand them the way to vote on a suggestion where the store takes their vote", () => {
    const policy = { roles: ["member"], grants: [{ roles: ["member"], mutations: "*" as const }], sees: [{ roles: "*" as const, kinds: ["note"] }] };
    const store = new Store<AnySchema>({ schema, mutations: [jot] as never, policy, votes: { advisory: "visitors" }, tidying: {} as never, snapshot: { nodes: [], edges: [] } as never });
    for (const one of [{ ...seat, visitorKey: "one" }, linkVisitor, agentFor(linkVisitor)]) {
      const tools = createToolRuntime(store, { author: one }).definitions.map((tool) => tool.name);
      expect(tools).toEqual(expect.arrayContaining(["accept_suggestion", "decline_suggestion"]));
      expect(tools).not.toContain("undo_batch");
    }
  });
});
