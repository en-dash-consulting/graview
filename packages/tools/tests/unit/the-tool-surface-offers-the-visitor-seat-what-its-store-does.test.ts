import { bindSchema, createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { toolDefinitions } from "../../src/index.js";

/*
 * THE TOOL SURFACE OFFERS THE VISITOR SEAT WHAT ITS STORE DOES. An act done
 * as its author's own record (`doneAsMe`) is not offered to the seat every
 * signed-out visitor shares, by the store or by the tools a model is handed
 * from the declaration alone; what the visitor made is offered them to edit
 * by both.
 */
const rsvp = defineNode("rsvp", { fields: z.object({ label: z.string() }), plural: "RSVPs" });
const schema = createSchema([rsvp]);
const { defineMutation } = bindSchema(schema);
const reply = defineMutation("reply", {
  title: "RSVP",
  creates: ["rsvp"],
  doneAsMe: true,
  input: z.object({ label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId("rsvp"), kind: "rsvp", label: `${args.label} (${ctx.me})` });
  },
});
const note = defineMutation("note", {
  title: "Leave a note",
  creates: ["rsvp"],
  input: z.object({ label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId("rsvp"), kind: "rsvp", label: args.label });
  },
});
const app = defineApp({ name: "Party", schema, mutations: [reply, note], policy: { grants: [{ roles: "*", visitors: true, mutations: ["reply", "note"] }] } });
const visitor: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "first" };

describe("the visitor seat's tools", () => {
  it("leave out what the store does not offer it", () => {
    const store = new Store<AnySchema>({ schema, mutations: app.mutations as never, policy: app.policy });
    const offered = store.permittedMutations(visitor).map((one) => one.name);
    expect(offered).toContain("note");
    expect(offered).not.toContain("reply");
    // What the visitor made is theirs to edit, by the store and by the tools alike.
    expect(offered).toContain("edit-rsvp");
    const tools = toolDefinitions(app as never, visitor).definitions.map((tool) => tool.name);
    expect(tools).toContain("note");
    expect(tools).toContain("edit-rsvp");
    expect(tools).not.toContain("reply");
  });
});
