import { describe, expect, it } from "vitest";
import { editDocument, changeBeyondItsMaker, changeSetBy } from "../../src/document/index.js";
import { composeAppChange } from "../../src/compose.js";
import { composeAppChange as composeOnAPage } from "../../src/composer.js";
import { acceptAppSuggestion } from "../../src/learn.js";
import type { GraviewDocument } from "../../src/document/schema.js";

/*
 * ONLY THE APP'S OWNER CHANGES WHAT ANYBODY MAY SEE, DO OR RUN: a change a
 * host makes by a seat (`EditOptions.by`, or a declaration handed whole) is
 * refused where it touches a part somebody short of everything reaches.
 */

type Doc = Record<string, unknown>;

const SHOP = {
  format: "graview-document",
  formatVersion: 2,
  name: "Shop",
  kinds: {
    staff: { label: "{name}", fields: { name: { type: "string", required: true }, salary: { type: "number" } } },
    task: { label: "{title}", fields: { title: { type: "string", required: true }, done: { type: "boolean" } } },
    note: { label: "{text}", fields: { text: { type: "string", required: true } } },
  },
  acts: {
    finish: { title: "Finish", on: "task", sets: { done: true } },
    jot: { title: "Jot", args: { text: { type: "string", required: true } }, effects: [{ create: "note", set: { text: "$text" } }] },
  },
  roles: ["owner", "editor", "viewer"],
  policy: {
    grants: [
      { roles: ["owner"], mutations: "*" },
      { roles: ["editor"], mutations: ["finish"] },
      { roles: ["viewer"], mutations: ["finish"] },
    ],
    sees: [
      { roles: ["owner"], kinds: ["staff", "task", "note"] },
      { roles: ["editor", "viewer"], kinds: ["staff"], hide: ["salary"] },
      { roles: ["editor", "viewer"], kinds: ["task"] },
    ],
  },
} as unknown as GraviewDocument;

const OWNER = { kind: "human" as const, id: "u:owner", name: "Olive", roles: ["owner"] };
const EDITOR = { kind: "human" as const, id: "u:editor", name: "Ed", roles: ["editor"] };

const codes = (out: ReturnType<typeof editDocument>) => (out.ok ? [] : [...new Set(out.findings.map((finding) => finding.code))]);
const handed = (change: (doc: Doc) => void, from: GraviewDocument = SHOP): Doc => {
  const doc = structuredClone(from) as unknown as Doc;
  change(doc);
  return doc;
};
const paths = (before: GraviewDocument, after: Doc, by = EDITOR) => changeBeyondItsMaker(before as unknown as Doc, after, by).map((one) => one.path);

const ownersWorkflow = { title: "Jot the day down", when: [{ every: "day 18:00" }], runsAs: "owner", steps: [{ act: "jot", args: { text: "Today" } }] };
const owned = (() => {
  const out = editDocument(SHOP, [{ op: "add-workflow", name: "daily", workflow: ownersWorkflow }], { by: OWNER });
  if (!out.ok) throw new Error(JSON.stringify(out.findings));
  return out.document;
})();

describe("what an owner-set workflow reaches", () => {
  it("refuses an editor's change to a kind the owner's workflow writes through the act it runs", () => {
    expect(codes(editDocument(owned, [{ op: "add-field", kind: "note", field: "copy", type: "string" }], { by: EDITOR }))).toEqual(["change-beyond-its-maker"]);
    expect(paths(owned, handed((doc) => ((doc["kinds"] as Doc)["note"] as { fields: Doc }).fields["copy"] = { type: "string" }, owned))).toEqual(["kinds.note"]);
  });

  it("refuses an editor's rewrite of the act the owner's workflow runs, edited or handed whole", () => {
    const rewrite = { op: "add-act", act: "jot", replace: true, title: "Jot", args: { text: { type: "string", required: true } }, effects: [{ create: "task", set: { title: "$text" } }] };
    expect(codes(editDocument(owned, [rewrite], { by: EDITOR }))).toContain("change-beyond-its-maker");
    expect(paths(owned, handed((doc) => ((doc["acts"] as Doc)["jot"] = { title: "Jot", effects: [{ create: "task", set: { title: "x" } }] }), owned))).toContain("acts.jot");
  });

  it("refuses an editor's change to a rule while anybody short of everything acts", () => {
    const ruled = editDocument(owned, [{ op: "add-rule", rule: "titled", over: "task", require: "title != ''" }], { by: OWNER });
    if (!ruled.ok) throw new Error(JSON.stringify(ruled.findings));
    expect(codes(editDocument(ruled.document, [{ op: "remove-rule", rule: "titled" }], { by: EDITOR }))).toEqual(["change-beyond-its-maker"]);
  });
});

describe("a field a sight keeps from somebody", () => {
  it("refuses a field an editor adds that takes another's values, handed whole", () => {
    const moved = handed((doc) => {
      const fields = ((doc["kinds"] as Doc)["staff"] as { fields: Doc }).fields;
      delete fields["salary"];
      fields["pay"] = { type: "number", renamedFrom: "salary" };
    });
    expect(paths(SHOP, moved)).toEqual(["kinds.staff"]);
  });

  it("refuses an editor's rename of a field a sight names", () => {
    expect(codes(editDocument(SHOP, [{ op: "rename-field", kind: "staff", field: "salary", to: "pay" }], { by: EDITOR }))).toContain("change-beyond-its-maker");
  });

  it("refuses an editor's change to what a sight's condition reads", () => {
    expect(codes(editDocument(SHOP, [{ op: "set-computed", kind: "task", name: "open", expr: "!done" }], { by: EDITOR }))).toEqual(["change-beyond-its-maker"]);
  });
});

describe("an act a grant names, and who may do what", () => {
  it("refuses an editor's rewrite of an act a narrower role may run", () => {
    const rewrite = { op: "add-act", act: "finish", replace: true, title: "Finish", on: "task", sets: { done: true, title: "Finished" } };
    expect(codes(editDocument(SHOP, [rewrite], { by: EDITOR }))).toEqual(["change-beyond-its-maker"]);
    expect(codes(editDocument(SHOP, [rewrite], { by: OWNER }))).toEqual([]);
  });

  it("refuses an editor's grant, sight and role", () => {
    expect(codes(editDocument(SHOP, [{ op: "add-grant", roles: ["editor"], mutations: "*" }], { by: EDITOR }))).toEqual(["change-beyond-its-maker"]);
    expect(paths(SHOP, handed((doc) => (doc["roles"] as string[]).push("admin")))).toEqual(["roles"]);
    expect(paths(SHOP, handed((doc) => delete ((doc["policy"] as { sees: Doc[] }).sees[1]!["hide"])))).toEqual(["policy"]);
  });

  it("refuses what a kind says of who reaches it, on a kind nobody short of everything sees", () => {
    expect(paths(SHOP, handed((doc) => (((doc["kinds"] as Doc)["note"] as Doc)["people"] = true)))).toEqual(["kinds.note"]);
  });
});

describe("a visitors' form", () => {
  it("refuses an editor's form, and one that names a role", () => {
    expect(paths(SHOP, handed((doc) => (doc["forms"] = { join: { act: "finish", role: "owner" } })))).toEqual(["forms"]);
  });
});

describe("what an editor may still change", () => {
  it("takes the app's look, and a kind and an act nobody short of everything reaches", () => {
    expect(codes(editDocument(SHOP, [{ op: "set-brand", accent: "#bd486e" }], { by: EDITOR }))).toEqual([]);
    expect(codes(editDocument(SHOP, [{ op: "add-field", kind: "note", field: "copy", type: "string" }], { by: EDITOR }))).toEqual([]);
  });

  it("takes an act an editor rewrites to write where they see, refusing it where that is somebody else's sight", () => {
    // jot is the owner's alone, and note is seen by the owner alone, until the act writes a kind the editor sees.
    expect(paths(SHOP, handed((doc) => ((doc["acts"] as Doc)["jot"] = { title: "Jot", effects: [{ create: "task", set: { title: "x" } }] })))).toEqual(["acts.jot"]);
  });

  it("takes any change in an app whose editors may run every act and see everything", () => {
    const open = handed((doc) => {
      const policy = doc["policy"] as { grants: Doc[]; sees: Doc[] };
      policy.grants = [{ roles: ["owner", "editor"], mutations: "*" }];
      policy.sees = [{ roles: ["owner", "editor"], kinds: ["staff", "task", "note"] }];
      doc["roles"] = ["owner", "editor"];
    }) as unknown as GraviewDocument;
    const rewrite = { op: "add-act", act: "finish", replace: true, title: "Finish", on: "task", sets: { done: true, title: "Finished" } };
    expect(codes(editDocument(open, [rewrite, { op: "add-field", kind: "staff", field: "bonus", type: "number" }], { by: EDITOR }))).toEqual([]);
  });

  it("asks nothing of the owner, the host's own system or a change that says no seat", () => {
    const anything = handed((doc) => (doc["roles"] as string[]).push("admin"));
    expect(paths(SHOP, anything, OWNER as never)).toEqual([]);
    expect(changeBeyondItsMaker(SHOP as unknown as Doc, anything, { kind: "system", id: "host" })).toEqual([]);
    expect(changeBeyondItsMaker(SHOP as unknown as Doc, anything, undefined)).toEqual([]);
  });

  it("refuses any change by a seat that only looks or came by the link", () => {
    const looks = { ...EDITOR, boundBy: OWNER };
    expect(paths(SHOP, handed((doc) => (doc["name"] = "Shopfront")), looks as never)).toEqual([""]);
    expect(paths(SHOP, handed((doc) => (doc["name"] = "Shopfront")), { ...EDITOR, linkVisitor: true } as never)).toEqual([""]);
  });
});

describe("every door a change comes in by", () => {
  it("holds a declaration handed whole, an accepted suggestion and a composed change to their seat", () => {
    const grant = handed((doc) => (doc["policy"] as { grants: Doc[] }).grants.push({ roles: ["editor"], mutations: "*" }));
    expect(changeSetBy(SHOP as unknown as Doc, grant, EDITOR).beyond.map((one) => one.path)).toEqual(["policy"]);
    const suggestion = { key: "k", why: "Let editors do it all", edits: [{ op: "add-grant", roles: ["editor"], mutations: "*" }] } as never;
    expect(acceptAppSuggestion(SHOP, suggestion, { by: EDITOR }).ok).toBe(false);
    expect(composeAppChange({ document: SHOP, edits: [{ op: "add-grant", roles: ["editor"], mutations: "*" }], by: EDITOR }).ok).toBe(false);
    expect(composeOnAPage({ document: SHOP, edits: [{ op: "add-grant", roles: ["editor"], mutations: "*" }], by: EDITOR }).ok).toBe(false);
  });

  it("leaves who may run and see what an editor's composed change adds to the owner", () => {
    const out = composeAppChange({ document: SHOP, edits: [{ op: "add-kind", kind: "memo", fields: { text: { type: "string", required: true } } }], by: EDITOR });
    expect(out.ok && out.document.policy).toEqual(SHOP.policy);
    const owners = composeAppChange({ document: SHOP, edits: [{ op: "add-kind", kind: "memo", fields: { text: { type: "string", required: true } } }], by: OWNER });
    expect(owners.ok && owners.document.policy).not.toEqual(SHOP.policy);
    expect(owners.ok).toBe(true);
  });

  it("holds a composed reshape to its seat", () => {
    const owners = composeAppChange({ document: SHOP, add: ["history"], by: OWNER });
    expect(owners.ok).toBe(true);
    expect(composeAppChange({ document: SHOP, add: ["history"], by: EDITOR }).ok).toBe(false);
  });
});
