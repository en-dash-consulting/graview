import { createSchema, defineNode, Graph, personaKind } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { EMPTY_VIEW, kindCardId, layout } from "../../src/index.js";

/**
 * A PERSONA STANDS ON NO DISTRICT (Graview HQ
 * feature:f-mention-any-marked-kind-and-act-as). An agent's persona is said
 * in chat and listed on its pages: the city lays out the app's work, and an
 * app given a persona keeps the districts it had.
 */
const task = defineNode("task", { fields: z.object({ title: z.string() }), plural: "Tasks" });
const user = defineNode("user", { fields: z.object({ name: z.string() }), plural: "People" });
const schema = createSchema([task, user, personaKind()]);
const graph = Graph.from(schema, {
  nodes: [
    { id: "t1", kind: "task", label: "Buy soap", title: "Buy soap" },
    { id: "u1", kind: "user", label: "Nora", name: "Nora" },
    { id: "p1", kind: "persona", label: "Planner", name: "Planner" },
  ] as never,
  edges: [],
});

describe("an app given a persona", () => {
  it("draws a district for its work and none for the persona", () => {
    const ids = layout(graph, schema, EMPTY_VIEW, { width: 1440, height: 788, unit: 16 }).nodes.map((node) => node.id);
    expect(ids).toContain(kindCardId("task"));
    expect(ids).not.toContain(kindCardId("persona"));
  });
});
