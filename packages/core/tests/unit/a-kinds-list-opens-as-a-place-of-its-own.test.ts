import { describe, expect, it } from "vitest";
import { compileDocument } from "@graview/core/check";
import { diffDocuments, editDocument, type DocumentEdit, type GraviewDocument } from "@graview/core/document";
import { describeApp } from "../../src/cli/describe.js";
import { kindListOf, type ViewItem } from "../../src/view-items.js";
import tasks from "../document/fixtures/tasks.gdd.json";

/**
 * A KIND'S LIST OPENS AS A PICTURE (its list item's `opens`, a view's id), which is
 * what "Other ways to show this" keeps on a kind's list: the place it names
 * is drawn under the list's own heading at the list's own address, and the
 * list the app draws by itself stays one link away.
 */
const document = tasks as unknown as GraviewDocument;
const board: DocumentEdit = { op: "add-view", title: "Tasks by status", draws: "columns", of: "task", bindings: { task: { column: "status" } } };
/** The view a kind's list opens as: its list item's `opens`, by id. */
const opensOf = (doc: GraviewDocument, kind: string) => kindListOf((doc.views as { items?: ViewItem[] } | undefined)?.items, kind)?.opens;
const edited = (from: GraviewDocument, ...edits: DocumentEdit[]) => {
  const answer = editDocument(from, edits);
  if (!answer.ok) throw new Error(JSON.stringify(answer.findings));
  return answer;
};

describe("a kind's list opens as a place of its own", () => {
  it("is one edit, said as a person reads it, and the compiled app carries it", () => {
    const answer = edited(document, board, { op: "arrange-pages", opens: { task: "Tasks by status" } });
    expect(opensOf(answer.document, "task")).toBe("tasks-by-status");
    expect(diffDocuments(document, answer.document).sentences.join(" ")).toMatch(/task list opens as "Tasks by status"/);
    const compiled = compileDocument(answer.document);
    expect(compiled.ok).toBe(true);
    if (compiled.ok) expect(kindListOf(compiled.app.viewItems, "task")?.opens).toBe("tasks-by-status");
  });

  it("names a place of that kind, and nothing else", () => {
    const refused = editDocument(document, [{ op: "arrange-pages", opens: { task: "No such place" } }]);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.findings[0]!.message).toMatch(/No such place/);
    expect(editDocument(document, [{ op: "arrange-pages", opens: { nothing: "Tasks by status" } }]).ok).toBe(false);
  });

  it("gives the list back when asked, or when its place goes", () => {
    const opened = edited(document, board, { op: "arrange-pages", opens: { task: "Tasks by status" } }).document;
    expect(opensOf(edited(opened, { op: "arrange-pages", opens: { task: null } }).document, "task")).toBeUndefined();
    expect(opensOf(edited(opened, { op: "remove-view", title: "Tasks by status" }).document, "task")).toBeUndefined();
  });

  it("follows its place when the place takes another title: the place keeps its id, which the list names", () => {
    const opened = edited(document, board, { op: "arrange-pages", opens: { task: "Tasks by status" } }).document;
    const renamed = edited(opened, { ...board, title: "The new board", replace: "Tasks by status" });
    expect(opensOf(renamed.document, "task")).toBe("tasks-by-status");
    expect((renamed.document.views as { items: ViewItem[] }).items.find((item) => item.id === "tasks-by-status")?.title).toBe("The new board");
  });

  it("changes only the list of the kind whose lens it is, when another kind has a lens of that title", () => {
    const two = edited(document, board, { op: "add-view", title: "Tasks by status", draws: "blocks", of: "person", options: { blocks: [{ list: "all('person')" }] } }, { op: "arrange-pages", opens: { task: "Tasks by status", person: "Tasks by status" } }).document;
    const removed = edited(two, { op: "remove-view", title: "Tasks by status", of: "task" }).document;
    expect(opensOf(removed, "task")).toBeUndefined();
    // The second place of that title takes an id of its own, which its kind's list names.
    expect(opensOf(removed, "person")).toBe("tasks-by-status-2");
    const renamed = edited(two, { ...board, title: "The new board", replace: "Tasks by status" }).document;
    expect(opensOf(renamed, "task")).toBe("tasks-by-status");
    expect(opensOf(renamed, "person")).toBe("tasks-by-status-2");
    expect((renamed.views as { items: ViewItem[] }).items.filter((item) => item.id.startsWith("tasks-by-status")).map((item) => [item.id, item.title])).toEqual([["tasks-by-status", "The new board"], ["tasks-by-status-2", "Tasks by status"]]);
  });

  it("is named when arrange-pages is asked for nothing", () => {
    const refused = editDocument(document, [{ op: "arrange-pages" }]);
    if (refused.ok) throw new Error("refused");
    expect(refused.findings[0]!.message).toMatch(/"opens"/);
  });

  it("is said by describeApp, so an agent can tell what the list's address shows", () => {
    const compiled = compileDocument(edited(document, board, { op: "arrange-pages", opens: { task: "Tasks by status" } }).document);
    if (!compiled.ok) throw new Error("it compiles");
    const said = describeApp(compiled.app as never);
    expect(said).toMatch(/\/tasks opens as "Tasks by status"; the list itself is at \/tasks\?drawn=built-in\./);
    const plain = compileDocument(document);
    if (!plain.ok) throw new Error("it compiles");
    expect(describeApp(plain.app as never)).not.toMatch(/opens as/);
  });

  it("is warned of by the checker when written by hand to name no place", () => {
    const bad = { ...document, views: { ...(document.views ?? {}), items: [{ id: "tasks", of: "task", draws: "list", opens: "nowhere" }] } } as GraviewDocument;
    const compiled = compileDocument(bad);
    if (!compiled.ok) throw new Error("the document compiles, with a warning");
    expect(compiled.findings.some((finding) => finding.code === "check:list-opens-no-place")).toBe(true);
  });
});
