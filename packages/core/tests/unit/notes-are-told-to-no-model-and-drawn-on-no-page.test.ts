import { describe, expect, it } from "vitest";
import { compileDocument, describeApp } from "../../src/check.js";
import { aiContextOf, catalogOf } from "../../src/catalog.js";
import { describePlace } from "../../src/describe.js";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";
import { schemaJson } from "../../src/json-schema.js";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/**
 * NOTES ARE TOLD TO NO MODEL AND DRAWN ON NO PAGE (Graview HQ
 * feature:f-sights-say-a-control-plane). A kind, a field, a relation, a
 * rule and a sight may carry notes for the app's maintainers: why a sight
 * is there, whom to ask before changing it. They stay in the declaration
 * — the studio and a diff read them — and reach nothing a running app
 * says: not the compiled app, not what a model is handed, not a place
 * described, not a kind's JSON Schema.
 */
const SECRET = "MAINTAINERS-ONLY";
const note = (where: string) => `${SECRET} ${where}`;

const document: GraviewDocument = {
  format: "graview-document",
  formatVersion: 2,
  name: "Grants",
  kinds: {
    person: { noun: "person", plural: "people", fields: { name: { type: "string", required: true } } },
    grant: {
      noun: "grant",
      plural: "grants",
      notes: note("on the kind"),
      fields: {
        title: { type: "string", required: true, notes: note("on a field") },
        expiresAt: { type: "datetime" },
        revokedAt: { type: "datetime" },
      },
      edges: { holder: { to: ["person"], notes: note("on a relation") } },
    },
  },
  rules: { titled: { title: "A grant says what it is", over: "grant", require: "present(title)", notes: note("on a rule") } },
  acts: { "add-grant": { title: "Add a grant", creates: "grant" } },
  roles: ["admin", "staff"],
  policy: {
    grants: [{ roles: ["admin"], mutations: "*" }],
    sees: [
      { roles: ["admin"], kinds: ["grant", "person"] },
      {
        name: "live-grants",
        description: "Staff see a grant until it runs out or is revoked.",
        notes: note("on a sight"),
        roles: ["staff"],
        kinds: ["grant"],
        where: [{ field: "revokedAt", empty: true }, { field: "expiresAt", after: "now", ifEmpty: true }],
      },
    ],
  },
} as GraviewDocument;

const admin: Principal = { kind: "human", id: "admin:ada", roles: ["admin"] };
const staff: Principal = { kind: "human", id: "staff:bo", roles: ["staff"] };

/** Everything a value holds, functions said by their source too. */
const said = (value: unknown): string => {
  const seen = new WeakSet<object>();
  return JSON.stringify(value, (_key, inner) => {
    if (typeof inner === "function") return String(inner);
    if (inner instanceof Map) return [...inner.entries()];
    if (inner instanceof Set) return [...inner];
    if (inner && typeof inner === "object") {
      if (seen.has(inner)) return undefined;
      seen.add(inner);
    }
    return inner;
  });
};

describe("notes", () => {
  const out = compileDocument(document, { today: () => "2026-12-16" });
  if (!out.ok) throw new Error(JSON.stringify(out.findings));
  const app = out.app as GraviewApp<AnySchema>;
  const store = () => {
    const made = new Store<AnySchema>({ schema: app.schema, policy: app.policy!, mutations: app.mutations as never, sightClock: () => Date.parse("2026-12-16T12:00:00Z") });
    made.receive([{ id: "op1", seq: 0, batch: "batch:1", author: { kind: "system", id: "seed" }, intent: "seed", mutation: null, primitives: [{ op: "add-node", node: { id: "grant:g", kind: "grant", title: "Keys" } }], inverse: [], reads: [], writes: [], at: "2026-12-16T00:00:00.000Z" }] as never);
    return made;
  };

  it("are kept in the declaration, where a maintainer reads them", () => {
    expect(JSON.stringify(document)).toContain(SECRET);
  });

  it("reach nothing the running app holds", () => {
    expect(said(app)).not.toContain(SECRET);
  });

  it("are told to no model: the catalog, the state a model reads, the app described", () => {
    for (const seat of [admin, staff]) {
      expect(said(catalogOf(store(), { on: "record", id: "grant:g" }, { principal: seat }))).not.toContain(SECRET);
      expect(said(aiContextOf(store(), { on: "record", id: "grant:g" }, { principal: seat }))).not.toContain(SECRET);
    }
    expect(describeApp(app)).not.toContain(SECRET);
  });

  it("are drawn on no page and said in no schema", () => {
    for (const seat of [admin, staff]) for (const place of ["home", "grant"]) expect(said(describePlace(store(), seat, place, { app }))).not.toContain(SECRET);
    expect(said(schemaJson(app.schema))).not.toContain(SECRET);
  });

  it("are set and taken away by an edit, which says nothing a reader sees changed", () => {
    const set = editDocument(document, [{ op: "set-notes", sight: "live-grants", notes: "Ask the security lead first." }]);
    if (!set.ok) throw new Error(JSON.stringify(set));
    expect(set.document.policy!.sees!.find((sight) => sight.name === "live-grants")!.notes).toBe("Ask the security lead first.");
    const gone = editDocument(set.document, [{ op: "set-notes", kind: "grant", field: "title", notes: null }]);
    if (!gone.ok) throw new Error(JSON.stringify(gone));
    expect(gone.document.kinds.grant!.fields.title!.notes).toBeUndefined();
    expect(editDocument(document, [{ op: "set-notes", sight: "nobody", notes: "x" }]).ok).toBe(false);
  });
});
