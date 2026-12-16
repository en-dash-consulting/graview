import { describe, expect, it } from "vitest";
import { editDocument, upgradeDocument } from "../../src/document/index.js";
import { viewsOfDocument } from "../../src/view-items.js";

/*
 * ONE RULE FOR WHERE A VIEW STANDS (Graview Cloud's shape asks on the 0.3.0
 * preview). A view that does not say `of` stands on the kinds its bindings
 * name; the format's upgrade and `add-view` write `of` by the same rule
 * (`lens-stands-on.ts`), so a view added and the same lens upgraded say the
 * same thing.
 */

const kinds = {
  shift: { fields: { name: { type: "string" }, on: { type: "date" }, ends: { type: "date" }, status: { type: "enum", options: ["open", "done"] } } },
  person: { fields: { name: { type: "string" } }, relations: { works: { to: "shift", many: true } } },
};
const format2 = upgradeDocument({ format: "graview-document", formatVersion: 1, name: "Rota", kinds }).document as never;

const LENSES = [
  { name: "calendar", title: "The month", bindings: { shift: { start: "on" } } },
  { name: "columns", title: "By status", bindings: { shift: { column: "status" } } },
  { name: "coverage", title: "Who works when", bindings: { rows: { kind: "shift" }, columns: { kind: "person" }, link: { edge: "works" } } },
];

describe("a view added without of, and the same lens upgraded from format 1", () => {
  for (const lens of LENSES) {
    it(`say the same of for a ${lens.name}`, () => {
      const upgraded = viewsOfDocument({ format: "graview-document", formatVersion: 1, name: "Rota", kinds, lenses: [lens] }).find((item) => item["title"] === lens.title);
      const added = editDocument(format2, [{ op: "add-view", title: lens.title, draws: lens.name, bindings: lens.bindings }]);
      expect(added.ok).toBe(true);
      if (!added.ok) return;
      const item = viewsOfDocument(added.document).find((one) => one["title"] === lens.title);
      expect(upgraded?.["of"]).toBe("shift");
      expect(item?.["of"]).toEqual(upgraded?.["of"]);
    });
  }
});
