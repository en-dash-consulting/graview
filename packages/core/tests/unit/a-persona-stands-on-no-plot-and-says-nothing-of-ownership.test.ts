import { describe, expect, it } from "vitest";
import { cityMap } from "../../src/city.js";
import { createSchema, defineNode, personaKind, z } from "../../src/index.js";
import { hasTrait } from "../../src/traits.js";
import type { GraviewDocument } from "../../src/document/index.js";

/*
 * A PERSONA STANDS ON NO PLOT, AND SAYS NOTHING OF OWNERSHIP (Graview HQ
 * feature:f-mention-any-marked-kind-and-act-as). An agent's persona is said
 * in chat and listed on its pages, never a district of the app's work: an
 * app given one keeps the city it had. And its owner is whose agent it is,
 * not who has the work, so an app whose only link to a person is a
 * persona's owner still reads as one without people who own things.
 */

const task = defineNode("task", { fields: z.object({ title: z.string() }), plural: "Tasks", label: (node) => node.title });
const list = defineNode("list", { fields: z.object({ name: z.string() }), edges: { holds: { to: ["task"] } }, plural: "Lists", label: (node) => node.name });
const user = defineNode("user", { fields: z.object({ name: z.string() }), people: true, plural: "People", label: (node: { readonly name: string }) => node.name } as never);

describe("an app given a persona", () => {
  it("keeps the city it had: the persona kind stands on no plot", () => {
    const without = cityMap(createSchema([task, list, user]));
    const withPersona = cityMap(createSchema([task, list, user, personaKind()]));
    expect(withPersona.has("persona")).toBe(false);
    expect([...withPersona.entries()]).toEqual([...without.entries()]);
  });

  it("reads as having no people who own things when only a persona has an owner", () => {
    const document = {
      format: "graview-document",
      formatVersion: 1,
      name: "Errands",
      kinds: {
        member: { people: true, label: "{name}", fields: { name: { type: "string", required: true } } },
        errand: { label: "{title}", fields: { title: { type: "string", required: true } } },
        helper: { persona: true, label: "{name}", fields: { name: { type: "string", required: true } }, edges: { owner: { to: ["member"], cardinality: "one" } } },
      },
    } as unknown as GraviewDocument;
    expect(hasTrait(document, "owners")).toBe(false);
    const owned = { ...document, kinds: { ...document.kinds, errand: { ...(document.kinds as Record<string, object>)["errand"], edges: { owner: { to: ["member"], cardinality: "one" } } } } } as unknown as GraviewDocument;
    expect(hasTrait(owned, "owners"), "an errand's owner still says ownership").toBe(true);
  });
});
