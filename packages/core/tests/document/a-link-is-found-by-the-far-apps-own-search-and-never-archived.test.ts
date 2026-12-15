import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { Store, type AnySchema, type GraviewApp, type LinkedRecord, type LinkedViewer } from "../../src/index.js";
import { findLinkedRecords, linkedRecordsOver } from "../../src/linked.js";

/*
 * A LINK IS FOUND BY THE FAR APP'S OWN SEARCH, AND NEVER AN ARCHIVED RECORD
 * (Graview HQ feature:f-universe-host-carries-cross-app). Picking a record
 * of another app to link matched labels as substrings; Graview Cloud ranked
 * with the far room's full search and left archived records out. The
 * framework now does what Cloud did: core's search over the far app as the
 * viewer is served it — every field it may read, ranked as that app's own
 * Find box ranks — and an archived record is never offered, asked for or not.
 */

const houses = (): GraviewApp<AnySchema> => {
  const result = compileDocument(
    {
      format: "graview-document",
      formatVersion: 1,
      name: "House hunt",
      roles: ["owner", "buyer"],
      policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner"], kinds: ["house"] }, { roles: ["buyer"], kinds: ["house"], hide: ["secret"] }] },
      kinds: { house: { noun: "house", plural: "houses", label: "{name}", fields: { name: { type: "string", required: true }, notes: { type: "text" }, secret: { type: "string" } } } },
      acts: { "add-house": { title: "Add a house", creates: "house" } },
    },
    { today: () => "2026-12-15" },
  );
  if (!result.ok) throw new Error(JSON.stringify(result.findings));
  return result.app as GraviewApp<AnySchema>;
};

const ADDRESS = "@nick/houses";
const OWNER: LinkedViewer = { kind: "human", id: "u:nick", roles: ["owner"] };
const BUYER: LinkedViewer = { kind: "human", id: "u:bea", roles: ["buyer"] };

function store(): Store<AnySchema> {
  const app = houses();
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: {
      nodes: [
        { id: "house:elm", kind: "house", name: "12 Elm Street", notes: "A big kitchen and a garden", secret: "lockbox 4471" },
        { id: "house:oak", kind: "house", name: "Oak", notes: "Near the oak park" },
        { id: "house:oaks", kind: "house", name: "4 Oaks Lane" },
        { id: "house:old", kind: "house", name: "Old Oak Mill", notes: "kitchen gutted", $archived: true },
      ],
      edges: [],
    } as never,
  });
}

const labels = (found: readonly LinkedRecord[] | { readonly denied: true }) => ("denied" in found ? "denied" : found.map((one) => one.label));
const search = (query: string) => ({ address: ADDRESS, kinds: ["house"], query, limit: 10 });

describe("a link is found by the far app's own search", () => {
  it("finds a record by words in any field the viewer may read, not only its name", async () => {
    const host = linkedRecordsOver({ [ADDRESS]: { store: store() } });
    expect(labels(await host.find(search("kitchen"), OWNER))).toEqual(["12 Elm Street"]);
  });

  it("ranks as the far app's own search does: the record named exactly first", async () => {
    const host = linkedRecordsOver({ [ADDRESS]: { store: store() } });
    expect(labels(await host.find(search("oak"), OWNER))[0]).toBe("Oak");
  });

  it("never offers an archived record: not for words it matches, not when asked is:archived, not among the first few", async () => {
    const host = linkedRecordsOver({ [ADDRESS]: { store: store() } });
    expect(labels(await host.find(search("mill"), OWNER))).toEqual([]);
    expect(labels(await host.find(search("is:archived"), OWNER))).toEqual([]);
    expect(labels(await host.find(search(""), OWNER))).not.toContain("Old Oak Mill");
  });

  it("matches nothing by a field kept from the viewer", async () => {
    const host = linkedRecordsOver({ [ADDRESS]: { store: store() } });
    expect(labels(await host.find(search("lockbox"), OWNER))).toEqual(["12 Elm Street"]);
    expect(labels(await host.find(search("lockbox"), BUYER))).toEqual([]);
  });

  it("is the same search a host holding the store answers with findLinkedRecords", () => {
    const one = store();
    expect(findLinkedRecords(one, search("kitchen"), BUYER, { app: "House hunt", href: (ref) => `/houses/${ref.id}` }).map((r) => [r.label, r.app, r.href])).toEqual([["12 Elm Street", "House hunt", "/houses/house:elm"]]);
  });
});
