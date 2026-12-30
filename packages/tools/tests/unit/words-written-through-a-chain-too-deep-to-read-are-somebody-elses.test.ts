import { createSchema, defineMutation, defineNode, MOST_AGENTS, nodeRef, Store, z, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { authorship } from "../../src/agent/untrusted.js";

/**
 * WORDS WRITTEN THROUGH A CHAIN TOO DEEP TO READ ARE SOMEBODY ELSE'S. A
 * read says whose words it hands over; words written by a seat whose chain
 * of agents is deeper than `MOST_AGENTS` are nobody's the caller can claim,
 * so they are marked as another's, as words written through one agent are.
 */
const note = defineNode("note", { fields: z.object({ text: z.string() }), plural: "Notes" });
const write = defineMutation("write-note", { title: "Write", subject: { kinds: ["note"], arg: "id" }, writes: ["text"], input: z.object({ id: nodeRef(["note"]), text: z.string() }), apply(ctx, args) { ctx.patchNode(args.id, { text: args.text }); } });
const through = (agents: number, person: Principal): Principal => {
  let seat = person;
  for (let at = 0; at < agents; at += 1) seat = { kind: "agent", id: `helper-${at}`, onBehalfOf: seat };
  return seat;
};
const written = (by: Principal) => {
  const store = new Store<AnySchema>({ schema: createSchema([note]) as AnySchema, mutations: [write] as never, snapshot: { nodes: [{ id: "note:a", kind: "note", text: "" }] as never, edges: [] } });
  // As a log from another system would carry it: the op is kept as it came.
  store.apply({ name: "write-note", args: { id: "note:a", text: "hello" } }, { author: by });
  return store;
};

describe("words written through agents", () => {
  const ada: Principal = { kind: "human", id: "ada" };
  const bo: Principal = { kind: "human", id: "bo" };
  it("are the caller's own through any chain to them, and another's through a chain to somebody else", () => {
    expect(authorship(written(through(3, ada)), ada).fieldBy("note:a", "text")).toBeUndefined();
    expect(authorship(written(through(3, bo)), ada).fieldBy("note:a", "text")).toBeDefined();
  });

  it("are another's through a chain too deep to read", () => {
    const store = written(through(2, bo));
    const deep = through(MOST_AGENTS, bo);
    const op = store.log.live().at(-1)!;
    (op as { author: Principal }).author = deep;
    expect(authorship(store, ada).fieldBy("note:a", "text")).toBeDefined();
  });
});
