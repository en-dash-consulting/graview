import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineNode, z } from "../../src/index.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { documentJsonSchema } from "../../src/cli/document-schema.js";
import { findableFieldsOf, findableOfApp } from "../../src/findable.js";

/**
 * THE CHECKER HOLDS `findable` TO THE DECLARATION (Graview HQ
 * feature:f-app-found-by-search-and-ai): a kind, a place, a property or a
 * field it names that the app has not got is said before anyone searches
 * for the app, in the same words for a TypeScript app and a document; and
 * `false` and a whole object are what a document may say.
 */
const game = defineNode("game", { fields: z.object({ title: z.string(), kickoff: z.string(), pitch: z.string().optional() }), plural: "Games" });
const schema = createSchema([game]);
const codes = (findable: unknown) =>
  checkApp(defineApp({ name: "Lions", schema, findable: findable as never }))
    .findings.filter((finding) => finding.code.startsWith("findable-"))
    .map((finding) => `${finding.code} ${finding.where}`);

const doc = (findable: unknown) => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Lions",
  kinds: { game: { plural: "games", fields: { title: { type: "string", required: true }, kickoff: { type: "datetime" }, answer: { type: "text" } } } },
  findable,
});

describe("the checker on findable", () => {
  it("says nothing of one that names only what the app has, or of false", () => {
    expect(codes({ title: "Lions", ai: false, hide: { kinds: ["game"], places: ["games"] }, kinds: { game: { is: "event", fields: { startDate: "kickoff", location: "pitch" } } } })).toEqual([]);
    expect(codes(false)).toEqual([]);
  });

  it("names a kind, a place, a property and a field the app has not got", () => {
    expect(codes({ hide: { kinds: ["match"], places: ["fixtures"] }, kinds: { game: { is: "event", fields: { kickoff: "kickoff", startDate: "start" } }, match: { is: "event" } } })).toEqual([
      "findable-kind defineApp(…).findable.hide.kinds.0",
      "findable-place defineApp(…).findable.hide.places.0",
      "findable-property defineApp(…).findable.kinds.game.fields.kickoff",
      "findable-field defineApp(…).findable.kinds.game.fields.startDate",
      "findable-kind defineApp(…).findable.kinds.match",
    ]);
  });

  it("warns of a question with no answer, and a title longer than a result shows", () => {
    expect(codes({ title: "x".repeat(61), kinds: { game: { is: "faq" } } })).toEqual(["findable-answer defineApp(…).findable.kinds.game", "findable-long defineApp(…).findable.title"]);
  });

  it("says a TypeScript app's malformed findable as its shape, and reads it as off", () => {
    expect(codes({ kinds: { game: { is: "Event" } } })).toEqual(["findable-shape defineApp(…).findable.kinds.game.is"]);
    expect(codes({ hide: "game" })).toEqual(["findable-shape defineApp(…).findable.hide"]);
    expect(findableOfApp({ findable: { kinds: { game: { is: "Event" } } } })).toBe(false);
    expect(findableOfApp({})).toEqual({});
  });

  it("judges a document's at its own paths, its shape first", () => {
    const shape = compileDocument(doc({ kinds: { game: { is: "concert" } }, index: true }));
    expect(shape.ok).toBe(false);
    if (!shape.ok) expect(shape.findings.map((finding) => finding.path)).toEqual(expect.arrayContaining(["findable"]));
    const named = compileDocument(doc({ kinds: { game: { is: "event", fields: { startDate: "when" } } } }));
    expect(named.ok).toBe(false);
    if (!named.ok) expect(named.findings.map((finding) => `${finding.code} ${finding.path}`)).toContain("findable-field findable.kinds.game.fields.startDate");
    const fine = compileDocument(doc({ description: "Saturday games", kinds: { game: { is: "faq", fields: { answer: "answer" } } } }));
    expect(fine.ok).toBe(true);
    if (fine.ok) expect(fine.app.findable).toEqual({ description: "Saturday games", kinds: { game: { is: "faq", fields: { answer: "answer" } } } });
    const off = compileDocument(doc(false));
    expect(off.ok && off.app.findable).toBe(false);
  });

  it("guesses a document's date for when an event starts, and never a phone or an address to write to", () => {
    const compiled = compileDocument(doc({ kinds: { game: { is: "event" } } }));
    if (!compiled.ok) throw new Error("compiles");
    expect(findableFieldsOf(compiled.app.schema.tryDefinition("game") as never, { is: "event" })).toMatchObject({ startDate: "kickoff" });
    const person = defineNode("person", { fields: z.object({ name: z.string(), email: z.string(), telephone: z.string(), role: z.string() }) });
    expect(findableFieldsOf(person as never, { is: "person" })).toEqual({ jobTitle: "role" });
  });

  it("is said in the document's JSON schema", () => {
    const said = (documentJsonSchema("0.0.0") as { properties: Record<string, { anyOf?: unknown[] }> }).properties["findable"];
    expect(said?.anyOf?.[0]).toEqual({ const: false });
    expect(JSON.stringify(said)).toContain('"faq"');
  });
});
