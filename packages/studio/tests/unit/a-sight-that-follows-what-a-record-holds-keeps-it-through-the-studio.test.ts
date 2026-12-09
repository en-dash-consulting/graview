import { readFileSync } from "node:fs";
import { readDocument, type GraviewDocument } from "@graview/core/document";
import { compileDocument } from "@graview/core/check";
import { describe, expect, it } from "vitest";
import { createStudio } from "../../src/index.js";

/*
 * A SIGHT THAT FOLLOWS WHAT A RECORD HOLDS KEEPS IT THROUGH THE STUDIO
 * (Graview HQ feature:f-sight-follows-record-state). An exit interview's
 * editors see an interview once it is submitted (`where`) and its answers
 * with it (`follows`). The studio opens the declaration as a graph and
 * writes it back: a sight it changes is said with what it asks of a
 * record, and one it leaves alone is written back as it was.
 */
const form: GraviewDocument = readDocument(JSON.parse(readFileSync(new URL("../../../core/tests/document/fixtures/exit-interview.gdd.json", import.meta.url), "utf8"))).document!;
const compiled = compileDocument(form);
if (!compiled.ok) throw new Error("the fixture must compile");

describe("a sight that follows what a record holds, in the studio", () => {
  it("is written back as it was, where and follows and all", () => {
    const studio = createStudio(compiled.app as never, { document: form });
    expect(studio.edits().filter((edit) => /sight/.test(edit.op))).toEqual([]);
    const sees = studio.declaration().policy?.sees ?? [];
    expect(sees).toContainEqual(expect.objectContaining({ kinds: ["interview"], where: { field: "submitted", is: [true] }, owner: "bound" }));
    expect(sees).toContainEqual(expect.objectContaining({ kinds: ["answer"], follows: "forInterview", owner: "bound" }));
  });

  it("a sight changed is said with what it asks of a record, so the new one shows no more than the old", () => {
    const studio = createStudio(compiled.app as never, { document: form });
    studio.store.apply({ name: "change-sight", args: { id: "sight:3", hide: ["title"] } } as never);
    const sights = studio.edits().filter((edit) => /sight/.test(edit.op));
    expect(sights).toEqual([
      { op: "remove-sight", roles: ["editor", "owner"], kinds: ["interview"], own: false, owner: "bound", where: { field: "submitted", is: [true] } },
      { op: "add-sight", roles: ["editor", "owner"], kinds: ["interview"], hide: ["title"], owner: "bound", where: { field: "submitted", is: [true] } },
    ]);
    const outcome = studio.document();
    if (!outcome?.ok) throw new Error(JSON.stringify(outcome));
    expect(outcome.document.policy!.sees!.filter((sight) => sight.kinds.includes("interview") && sight.roles !== "*" && sight.roles.includes("editor"))).toEqual([
      { roles: ["editor", "owner"], kinds: ["interview"], hide: ["title"], owner: "bound", where: { field: "submitted", is: [true] } },
    ]);
  });
});
