import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { HostView } from "../../src/index.js";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";
import { composeAppChange } from "../../src/composer.js";
import { composeAppChange as composeWithTheChecker } from "../../src/compose.js";
import { actsFromCode } from "../../src/index.js";

/*
 * A CHANGE TO WHO SEES WHAT SAYS WHAT IT KEEPS, BEFORE IT APPLIES (Graview
 * HQ feature:f-sights-sharp-edges).
 *
 * Building a form with sights met three things nobody had said: the first
 * sight kept every kind it did not name from everybody, the owner too, in
 * a sentence of prose only; a sight that keeps records to each seat's own
 * left the owner every record; and three kept views that asked for acts
 * from their code stopped working, since once some members may not see
 * some records such an act applies only when pressed. Each is now a notice
 * the change carries, naming what it reaches, and is said in its words.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "fixtures/tasks.gdd.json"), "utf8")) as GraviewDocument;
const open = { ...tasks, policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["viewer"], mutations: ["set-status"] }] } } as GraviewDocument;

const CLICKS = `graview.draw(({ nodes }) => graview.html\`<button id="done">Done</button>\`);
document.addEventListener("click", () => graview.act("set-status", { task: "t1", status: "done" }));`;
const PRESSES = `graview.draw(({ nodes }) => graview.html\`<button data-act="set-status" data-record="t1">Done</button>\`);`;
const DESK: HostView = { name: "desk", title: "The desk", attach: "task", cardinality: "many", acts: ["set-status"], source: CLICKS };
const BOARD: HostView = { name: "board", title: "The board", attach: "task", cardinality: "many", acts: ["set-status"], source: PRESSES };
const NOTES: HostView = { name: "notes", attach: "home", acts: ["add-task"], source: `const { act } = graview;\nact("add-task", { title: "x" });` };

const notice = (outcome: ReturnType<typeof editDocument>, code: string) => (outcome.ok ? outcome.notices?.find((one) => one.code === code) : undefined);

describe("a change that adds the first sight", () => {
  it("names each kept view that asks for acts from its own code, and none that binds them to a press", () => {
    const edited = editDocument(open, [{ op: "add-sight", roles: "*", kinds: ["person"] }], { views: [DESK, BOARD, NOTES] });
    if (!edited.ok) throw new Error(JSON.stringify(edited.findings));
    const views = notice(edited, "view-acts-from-code");
    expect(views).toMatchObject({ severity: "warning", names: ["desk", "notes"] });
    expect(views?.message).toContain('"The desk" and "notes" ask for acts from their own code');
    expect(views?.fix).toContain("data-act");
    expect(edited.said.join(" ")).toContain('"The desk" and "notes" ask for acts from their own code');
  });

  it("names no view files are dropped on, whose act with the dropped files alone the host lets through", () => {
    const dropped: HostView = { ...DESK, name: "drop", accepts: [{ kind: "task", field: "title" }] };
    expect(notice(editDocument(open, [{ op: "add-sight", roles: "*", kinds: ["person"] }], { views: [dropped] }), "view-acts-from-code")).toBeUndefined();
  });

  it("names no view where the app's sight stays whole: everybody sees every kind", () => {
    const edited = editDocument(open, [{ op: "add-sight", roles: "*", kinds: ["task", "person"] }], { views: [DESK] });
    expect(notice(edited, "view-acts-from-code")).toBeUndefined();
  });

  it("names each kind no sight names, the owner's included, as a notice and in its words", () => {
    const edited = editDocument(open, [{ op: "add-sight", roles: ["viewer"], kinds: ["person"] }]);
    if (!edited.ok) throw new Error(JSON.stringify(edited.findings));
    const kinds = notice(edited, "kinds-no-sight-names");
    expect(kinds).toMatchObject({ severity: "warning", path: "policy.sees", names: ["task"] });
    expect(kinds).not.toHaveProperty("edits");
    expect(kinds?.message).toBe("No sight names tasks, so once this applies nobody sees them, the app's owner included: a kind no sight names is seen by nobody but the system.");
    expect(edited.said.join(" ")).toContain("No sight names tasks");
  });

  it("names no kind where every kind is named", () => {
    expect(notice(editDocument(open, [{ op: "add-sight", roles: ["viewer"], kinds: ["person", "task"] }]), "kinds-no-sight-names")).toBeUndefined();
  });

  it("carries the notices through the composer's change, the page's and the host's", () => {
    for (const compose of [composeAppChange, composeWithTheChecker]) {
      const composed = compose({ document: open, edits: [{ op: "add-sight", roles: ["owner", "viewer"], kinds: ["person"] }], views: [DESK] });
      if (!composed.ok) throw new Error(composed.refused);
      expect(composed.notices?.map((one) => [one.code, one.names])).toEqual([
        ["kinds-no-sight-names", ["task"]],
        ["view-acts-from-code", ["desk"]],
      ]);
    }
  });
});

describe("a sight that keeps records to each seat's own", () => {
  it("says the owner still sees every record of the kind, and how to hold them to it", () => {
    const edited = editDocument(open, [{ op: "add-sight", roles: "*", kinds: ["task"], own: true }, { op: "add-sight", roles: "*", kinds: ["person"] }]);
    if (!edited.ok) throw new Error(JSON.stringify(edited.findings));
    const owner = notice(edited, "owner-sees-every-record");
    expect(owner).toMatchObject({ severity: "warning", names: ["task"] });
    expect(edited.said.join(" ")).toContain("The app's owner still sees every one of the tasks");
    expect(edited.said.join(" ")).toContain('say owner: "bound" on the sight');
  });

  it("says nothing of the owner where the sight binds them", () => {
    const edited = editDocument(open, [{ op: "add-sight", roles: "*", kinds: ["task"], own: true, owner: "bound" }]);
    expect(notice(edited, "owner-sees-every-record")).toBeUndefined();
  });
});

describe("a view's script read for acts from its code", () => {
  it("reads graview.act and an act taken from graview, and not a press, a comment or another act", () => {
    expect(actsFromCode(CLICKS)).toBe(true);
    expect(actsFromCode(NOTES.source!)).toBe(true);
    expect(actsFromCode(PRESSES)).toBe(false);
    expect(actsFromCode("// graview.act('x')\n/* graview.act('y') */ graview.draw(() => '')")).toBe(false);
    expect(actsFromCode("const act = (x) => x; act(1);")).toBe(false);
  });
});

describe("set-lens-roles on a kind and no title", () => {
  it("is refused in a sentence that says the kind's list takes no roles, never a schema message", () => {
    const list = editDocument(tasks, [{ op: "set-lens-roles", on: "task", roles: ["owner"] }]);
    expect(list.ok).toBe(false);
    if (list.ok) return;
    expect(list.findings[0]).toMatchObject({ code: "place-roles-shape", path: "edits.0.title" });
    expect(list.findings[0]!.message).toMatch(/the list of tasks is drawn for every seat that sees tasks, so it takes no roles of its own/);
    expect(list.findings[0]!.fix).toContain('"op": "add-sight"');
  });

  it("is refused in a sentence naming the lenses where it names neither a title nor a kind", () => {
    const none = editDocument(tasks, [{ op: "set-lens-roles", roles: ["owner"] }]);
    expect(none.ok).toBe(false);
    if (none.ok) return;
    expect(none.findings[0]).toMatchObject({ code: "place-roles-shape", path: "edits.0.title" });
    expect(none.findings[0]!.message).toContain("names none");
    expect(none.findings[0]!.fix).toContain('"The board"');
  });
});
