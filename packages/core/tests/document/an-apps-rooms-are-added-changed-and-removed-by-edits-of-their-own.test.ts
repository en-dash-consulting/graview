import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyPatch, diffDocuments, editDocument, readDocument } from "../../src/document/index.js";
import { compileDocument } from "../../src/check.js";
import type { GraviewDocument } from "../../src/document/schema.js";

/*
 * AN APP'S ROOMS HAVE EDITS OF THEIR OWN (Graview HQ
 * feature:f-rooms-edit-ops-and-diff): `add-room`, `set-room` and
 * `remove-room`, each saying what it did, judged as `graview check` judges
 * rooms; and the preview of a change says the same sentence of a room
 * however the change was made. A room taken away takes what was said in it,
 * so the change is breaking.
 */

const vendors = readDocument(JSON.parse(readFileSync(new URL("./fixtures/vendors.gdd.json", import.meta.url), "utf8"))).document!;
const ok = (outcome: ReturnType<typeof editDocument>) => {
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.findings));
  return outcome;
};
const roomed = ok(editDocument(vendors, [{ op: "add-room", room: "planning", title: "Planning" }])).document;

describe("add-room, set-room and remove-room", () => {
  it("adds a room for the whole app and a thread on each record of a kind, and the app compiles", () => {
    const out = ok(editDocument(vendors, [{ op: "add-room", room: "planning", title: "Planning", read: ["owner", "planner"] }, { op: "add-room", room: "vendor-talk", title: "Comments", about: "vendor" }]));
    expect(out.said).toEqual(["A new room, “Planning”, where the app's people talk, read by “owner”, “planner”.", "A new room, “Comments”, a thread on each vendor."]);
    expect(out.document.rooms).toEqual({ planning: { title: "Planning", read: ["owner", "planner"] }, "vendor-talk": { title: "Comments", about: "vendor" } });
    expect(compileDocument(out.document).ok).toBe(true);
  });

  it("changes a room part by part under its address word, keeping what was said in it", () => {
    const out = ok(editDocument(roomed, [{ op: "set-room", room: "planning", title: "The plan", post: ["owner"], description: "Where we decide." }]));
    expect(out.said).toEqual(["The room “Planning”, now “The plan”, changes its title, what it says it is for and who posts in it; what was said in it is kept."]);
    expect(out.document.rooms?.["planning"]).toEqual({ title: "The plan", post: ["owner"], description: "Where we decide." });
    const cleared = ok(editDocument(out.document, [{ op: "set-room", room: "planning", post: null }]));
    expect(cleared.document.rooms?.["planning"]).toEqual({ title: "The plan", description: "Where we decide." });
    expect(cleared.said).toEqual(["The room “The plan” changes who posts in it; what was said in it is kept."]);
  });

  it("says what was said is shown only where a room now threads, and a change to nothing as nothing", () => {
    const thread = ok(editDocument(roomed, [{ op: "set-room", room: "planning", about: "vendor" }]));
    expect(thread.said).toEqual(["The room “Planning” changes what it is a thread on; what was said in it is kept, and shown only where the room now is."]);
    expect(diffDocuments(roomed, thread.document).sentences).toEqual(thread.said);
    expect(ok(editDocument(roomed, [{ op: "set-room", room: "planning", title: "Planning", mentions: true }])).said).toEqual(["The room “Planning” stays as it was."]);
  });

  it("finds a room called constructor by its address word alone", () => {
    expect(editDocument(roomed, [{ op: "set-room", room: "constructor", title: "C" }]).ok).toBe(false);
    expect(editDocument(roomed, [{ op: "remove-room", room: "constructor" }]).ok).toBe(false);
    expect(ok(editDocument(roomed, [{ op: "add-room", room: "constructor", title: "C" }])).document.rooms?.["constructor"]).toEqual({ title: "C" });
  });

  it("removes a room, and says what was said in it goes too", () => {
    const out = ok(editDocument(roomed, [{ op: "remove-room", room: "planning" }]));
    expect(out.said).toEqual(["The room “Planning” is removed, and what was said in it with it."]);
    expect(out.document.rooms).toBeUndefined();
  });

  it("refuses a room the checker would refuse, one already there, and one there is none of", () => {
    const thread = editDocument(vendors, [{ op: "add-room", room: "venue-talk", title: "Comments", about: "venue" }]);
    expect(thread.ok).toBe(false);
    if (!thread.ok) expect(thread.findings.map((finding) => [finding.code, finding.path])).toEqual([["room-about-unknown", "edits.0.about"]]);
    const role = editDocument(vendors, [{ op: "add-room", room: "staff", title: "Staff", read: ["cook"] }]);
    expect(role.ok ? [] : role.findings.map((finding) => finding.code)).toEqual(["room-role-unknown"]);
    expect(editDocument(roomed, [{ op: "add-room", room: "planning", title: "Again" }]).ok).toBe(false);
    const none = editDocument(roomed, [{ op: "set-room", room: "lobby", title: "Lobby" }]);
    expect(none.ok).toBe(false);
    if (!none.ok) expect(none.findings[0]!.message).toContain('the rooms are "planning"');
    expect(editDocument(roomed, [{ op: "set-room", room: "planning" }]).ok).toBe(false);
    expect(editDocument(roomed, [{ op: "remove-room", room: "lobby" }]).ok).toBe(false);
  });
});

describe("the preview says a room however it was changed", () => {
  it("says the edit's sentence of the edit and of a JSON patch alike", () => {
    const added = ok(editDocument(vendors, [{ op: "add-room", room: "planning", title: "Planning" }]));
    expect(diffDocuments(vendors, added.document).sentences).toEqual(added.said);
    expect(diffDocuments(vendors, applyPatch(vendors, [{ op: "add", path: "/rooms", value: { planning: { title: "Planning" } } }]) as GraviewDocument).sentences).toEqual(added.said);
    const changed = ok(editDocument(roomed, [{ op: "set-room", room: "planning", read: ["owner"] }]));
    expect(diffDocuments(roomed, changed.document).sentences).toEqual(changed.said);
    expect(diffDocuments(roomed, applyPatch(roomed, [{ op: "add", path: "/rooms/planning/read", value: ["owner"] }]) as GraviewDocument).sentences).toEqual(changed.said);
  });

  it("counts a room taken away as breaking, and a room changed or added as not", () => {
    const removed = ok(editDocument(roomed, [{ op: "remove-room", room: "planning" }]));
    const diff = diffDocuments(roomed, removed.document);
    expect(diff.sentences).toEqual(removed.said);
    expect(diff.breaking).toBe(true);
    expect(diff.removedRooms).toEqual(["planning"]);
    expect(diffDocuments(roomed, applyPatch(roomed, [{ op: "remove", path: "/rooms" }]) as GraviewDocument).breaking).toBe(true);
    expect(diffDocuments(vendors, roomed).breaking).toBe(false);
    expect(diffDocuments(roomed, ok(editDocument(roomed, [{ op: "set-room", room: "planning", title: "Plans" }])).document).breaking).toBe(false);
  });
});
