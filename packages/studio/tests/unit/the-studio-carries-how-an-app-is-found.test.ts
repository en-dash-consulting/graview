import { createSchema, defineApp, defineNode, z } from "@graview/core";
import { describe, expect, it } from "vitest";
import { createStudio } from "../../src/index.js";

/*
 * THE STUDIO CARRIES HOW AN APP IS FOUND (Graview HQ
 * feature:f-app-found-by-search-and-ai): it does not edit `findable` yet,
 * so an app opened in it and handed back keeps what it said to search and
 * AI — `false` too — rather than going back to the default.
 */
const game = defineNode("game", { fields: z.object({ title: z.string(), kickoff: z.string() }), plural: "Games" });
const schema = createSchema([game]);

describe("the studio and findable", () => {
  it("hands back what the app said, off or on", () => {
    const said = { ai: false, hide: { kinds: ["game"] }, kinds: { game: { is: "event" as const, fields: { startDate: "kickoff" } } } };
    expect(createStudio(defineApp({ name: "Lions", schema, findable: said })).declaration().findable).toEqual(said);
    expect(createStudio(defineApp({ name: "Lions", schema, findable: false })).declaration().findable).toBe(false);
    expect(createStudio(defineApp({ name: "Lions", schema })).declaration().findable).toBeUndefined();
  });
});
