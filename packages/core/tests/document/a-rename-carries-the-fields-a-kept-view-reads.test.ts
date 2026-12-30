import { describe, expect, it } from "vitest";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";
import type { HostView } from "../../src/index.js";

/**
 * A RENAME CARRIES THE FIELDS A KEPT VIEW READS (Graview HQ
 * feature:f-view-declares-what-it-reads). A view's manifest may list, of a
 * kind it is handed, the only fields it reads (`reads.fields`). A field
 * renamed is read under its new name, and a kind renamed keeps its list, so
 * a view goes on being handed what it read rather than nothing of it.
 */
const tracker = (): GraviewDocument =>
  ({
    format: "graview-document",
    formatVersion: 2,
    name: "Checks",
    kinds: {
      check: { fields: { title: { type: "string", required: true }, notes: { type: "text" } } },
      person: { fields: { name: { type: "string", required: true } } },
    },
    acts: { "add-check": { title: "Add a check", creates: "check" } },
  }) as unknown as GraviewDocument;
const board: HostView = { name: "check-board", title: "Check board", attach: "check", cardinality: "many", reads: { kinds: ["person"], fields: { check: ["title", "notes"], person: ["name"] } } };

describe("a kept view's reads.fields", () => {
  it("follows a field renamed", () => {
    const edited = editDocument(tracker(), [{ op: "rename-field", kind: "check", field: "notes", to: "remarks" }], { views: [board] });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.views?.[0]?.reads?.fields).toEqual({ check: ["title", "remarks"], person: ["name"] });
  });

  it("follows a kind renamed", () => {
    const edited = editDocument(tracker(), [{ op: "rename-kind", kind: "person", to: "inspector" }], { views: [board] });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.views?.[0]?.reads).toMatchObject({ kinds: ["inspector"], fields: { check: ["title", "notes"], inspector: ["name"] } });
  });
});
