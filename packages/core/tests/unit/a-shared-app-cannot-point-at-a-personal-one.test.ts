import { describe, expect, it } from "vitest";
import { checkApp, compileDocument, personalLinkRefusal, personalLinks, type AppPlaces } from "../../src/check.js";
import { createSchema, defineApp, defineNode, linkedKeyOf, linkedRecordField, refusalOf, Store, z, type AnySchema, type GraviewApp } from "../../src/index.js";

/**
 * A SHARED APP CANNOT POINT AT A PERSONAL ONE (Graview HQ
 * feature:f-any-record-reference). An app kept in a repository travels with
 * it; one outside any (the Graverse app in `~/.graview/graverse/`) is this
 * machine's alone, and a link from the first to the second breaks for
 * everyone else with the repository. The declaration cannot know where
 * apps live, so the host that does says (`AppPlaces`): `graview check`
 * refuses a relation that names a personal app (`linked-personal`), and the
 * store refuses a value that links a record of one (`refusesLinkTo`).
 */
const PLACES: AppPlaces = {
  here: "shared",
  placeOf: (address) => ({ "@me/graverse": "personal" as const, "@nick/house": "shared" as const })[address],
};

const linking = (to: string, cardinality: "one" | "many" = "many") =>
  ({
    format: "graview-document",
    formatVersion: 1,
    name: "Team notes",
    kinds: { note: { fields: { title: { type: "string", required: true } }, edges: { about: { to: [to], cardinality } }, label: "{title}" } },
    acts: { "add-note": { title: "Add a note", creates: "note" } },
  }) as const;

function compiled(doc: unknown): GraviewApp<AnySchema> {
  const result = compileDocument(doc, { today: () => "2026-12-15" });
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((f) => f.severity === "error")));
  return result.app as GraviewApp<AnySchema>;
}

describe("graview check, told where apps live", () => {
  it("refuses a shared app's relation to a personal app's kind, naming the relation", () => {
    const result = checkApp(compiled(linking("@me/graverse/bookmark")), { places: PLACES, design: false });
    const said = result.findings.filter((f) => f.code === "linked-personal");
    expect(said).toEqual([expect.objectContaining({ severity: "error", where: "kinds.note.edges.about.to", message: expect.stringMatching(/^note's about links records of @me\/graverse: @me\/graverse is an app personal to this machine/) })]);
    expect(result.ok).toBe(false);
  });

  it("says nothing of a relation to a shared app, one the host does not hold, or any record in any app — nor of a personal app linking anything", () => {
    for (const to of ["@nick/house/house", "@ana/elsewhere/thing", "@*"]) expect(personalLinks(compiled(linking(to)).schema, PLACES), to).toEqual([]);
    expect(personalLinks(compiled(linking("@me/graverse/bookmark")).schema, { ...PLACES, here: "personal" })).toEqual([]);
    expect(personalLinks(compiled(linking("@me/graverse/bookmark")).schema, { ...PLACES, here: undefined })).toEqual([]);
    expect(checkApp(compiled(linking("@me/graverse/bookmark")), { design: false }).findings.map((f) => f.code)).not.toContain("linked-personal");
  });

  it("names a code app's field the same way", () => {
    const note = defineNode("note", { fields: z.object({ title: z.string(), about: linkedRecordField("@me/graverse/bookmark").optional() }) });
    const app = defineApp({ name: "Team notes", schema: createSchema([note]) } as never) as GraviewApp<AnySchema>;
    expect(checkApp(app, { places: PLACES, design: false }).findings.filter((f) => f.code === "linked-personal").map((f) => f.where)).toEqual(['defineNode("note").fields.about']);
  });
});

describe("the store, told where apps live", () => {
  it("refuses an act that links a record of a personal app from a shared one, in the host's words, and takes a shared app's", () => {
    const app = compiled(linking("@*"));
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], refusesLinkTo: personalLinkRefusal(PLACES)!, snapshot: { nodes: [{ id: "n1", kind: "note", title: "Pricing" }], edges: [] } as never });
    let error: unknown;
    try {
      store.apply({ name: "edit-note", args: { id: "n1", about: [linkedKeyOf({ address: "@nick/house", kind: "house", id: "h1" }), linkedKeyOf({ address: "@me/graverse", kind: "bookmark", id: "b1" })] } });
    } catch (thrown) {
      error = thrown;
    }
    expect(refusalOf(error)).toMatchObject({ reason: "forbidden", sentence: expect.stringMatching(/can't link that record: @me\/graverse is an app personal to this machine \(it is in no repository\)/) });
    expect(store.graph.getNode("n1")?.["about"]).toBeUndefined();
    store.apply({ name: "edit-note", args: { id: "n1", about: [linkedKeyOf({ address: "@nick/house", kind: "house", id: "h1" })] } });
    expect(store.graph.getNode("n1")?.["about"]).toEqual(["@nick/house/house:h1"]);
  });

  it("is given no refusal where the app itself is personal, or the host cannot say", () => {
    expect(personalLinkRefusal({ ...PLACES, here: "personal" })).toBeUndefined();
    expect(personalLinkRefusal({ ...PLACES, here: undefined })).toBeUndefined();
  });
});
