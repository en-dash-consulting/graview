import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { editDocument, changeBeyondItsMaker, changeSetBy, isOwnersChange } from "../../src/document/index.js";
import { composeAppChange } from "../../src/compose.js";
import { composeAppChange as composeOnAPage } from "../../src/composer.js";
import { acceptAppSuggestion } from "../../src/learn.js";
import { workflowOrigin, workflowSeat, workflowSetterOf, workflowsSetBy } from "../../src/workflows.js";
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
  it("takes the app's look from an editor short of everything, and nothing the owner reaches", () => {
    expect(codes(editDocument(SHOP, [{ op: "set-brand", accent: "#bd486e" }], { by: EDITOR }))).toEqual([]);
    // jot is the owner's alone: changed by somebody who does not reach everything, the owner's next press is the editor's act.
    expect(paths(SHOP, handed((doc) => ((doc["acts"] as Doc)["jot"] = { title: "Jot", effects: [{ create: "note", set: { text: "x" } }] })))).toEqual(["acts.jot"]);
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
    const OPEN = { ...structuredClone(SHOP), roles: ["owner", "editor"], policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*" }], sees: [{ roles: "*", kinds: ["staff", "task", "note"] }] } } as unknown as GraviewDocument;
    const out = composeAppChange({ document: OPEN, edits: [{ op: "add-kind", kind: "memo", fields: { text: { type: "string", required: true } } }], by: EDITOR });
    expect(out.ok && out.document.policy).toEqual(OPEN.policy);
    const owners = composeAppChange({ document: OPEN, edits: [{ op: "add-kind", kind: "memo", fields: { text: { type: "string", required: true } } }], by: OWNER });
    expect(owners.ok && owners.document.policy).not.toEqual(OPEN.policy);
    expect(owners.ok).toBe(true);
  });

  it("holds a composed reshape to its seat", () => {
    const owners = composeAppChange({ document: SHOP, add: ["history"], by: OWNER });
    expect(owners.ok).toBe(true);
    expect(composeAppChange({ document: SHOP, add: ["history"], by: EDITOR }).ok).toBe(false);
  });
});

describe("what is reached through what it names", () => {
  const signed = handed((doc) => {
    (doc["kinds"] as Doc)["signoff"] = { label: "{who}", fields: { who: { type: "string", required: true }, ok: { type: "boolean" } }, edges: { signs: { to: ["task"] } } };
    ((doc["acts"] as Doc)["finish"] as Doc)["allowedWhen"] = "some(in('signs'), ok)";
  }) as unknown as GraviewDocument;

  it("refuses a change to a kind a granted act reads through a relation it names alone", () => {
    const after = handed((doc) => {
      const signoff = (doc["kinds"] as Doc)["signoff"] as { fields: Doc; computed?: Doc };
      delete signoff.fields["ok"];
      signoff.computed = { ok: "true" };
    }, signed);
    expect(paths(signed, after)).toEqual(["kinds.signoff"]);
  });

  it("refuses a change by somebody short of everything to what only the owner reaches", () => {
    expect(codes(editDocument(SHOP, [{ op: "remove-field", kind: "note", field: "text" }], { by: EDITOR }))).not.toEqual([]);
    expect(paths(SHOP, handed((doc) => delete (doc["kinds"] as Doc)["note"]))).toContain("kinds.note");
  });

  it("refuses an owner's act rewritten to write through a relation to a kind somebody else sees", () => {
    const linked = handed((doc) => {
      ((doc["kinds"] as Doc)["note"] as Doc)["edges"] = { about: { to: ["task"] } };
      (doc["acts"] as Doc)["close"] = { title: "Close", on: "note", sets: { text: "closed" } };
    }) as unknown as GraviewDocument;
    expect(paths(linked, handed((doc) => (((doc["acts"] as Doc)["close"] as Doc)["setsLinked"] = { about: { done: true } }), linked))).toContain("acts.close");
  });

  it("refuses a relation that takes another kind's links, and a kind that takes another's records", () => {
    const staffed = handed((doc) => (((doc["kinds"] as Doc)["staff"] as Doc)["edges"] = { mentor: { to: ["staff"] } })) as unknown as GraviewDocument;
    const open = { ...structuredClone(staffed), policy: { grants: [{ roles: ["owner", "editor"], mutations: "*" }], sees: [{ roles: "*", kinds: ["staff", "task", "note"] }] }, roles: ["owner", "editor"] } as unknown as GraviewDocument;
    expect(paths(open, handed((doc) => (((doc["kinds"] as Doc)["note"] as Doc)["edges"] = { guide: { to: ["note"], renamedFrom: "mentor" } }), open))).toEqual(["kinds.note.edges.guide"]);
    expect(paths(open, handed((doc) => ((doc["kinds"] as Doc)["crew"] = { renamedFrom: "staff", fields: { name: { type: "string" } } }), open))).toEqual(["kinds.crew"]);
  });

  it("follows a relation whatever it is called", () => {
    const named = handed((doc) => (((doc["kinds"] as Doc)["task"] as Doc)["edges"] = { setBy: { to: ["note"] } })) as unknown as GraviewDocument;
    const open = { ...structuredClone(named), policy: { grants: [{ roles: ["owner", "editor"], mutations: "*" }, { roles: ["viewer"], mutations: ["finish"] }], sees: [{ roles: ["owner", "editor"], kinds: ["staff", "task", "note"] }, { roles: ["viewer"], kinds: ["task"] }] } } as unknown as GraviewDocument;
    expect(paths(open, handed((doc) => (((doc["kinds"] as Doc)["note"] as { fields: Doc }).fields["more"] = { type: "string" }), open))).toEqual(["kinds.note"]);
  });
});

describe("who counts as the owner, and the app's clock", () => {
  it("judges the owner by the app before the change: a role granted every act is not one while it is kept from something", () => {
    const shared = handed((doc) => {
      doc["roles"] = ["manager", "staffer"];
      doc["policy"] = { grants: [{ roles: ["manager", "staffer"], mutations: "*" }], sees: [{ roles: ["manager"], kinds: ["staff", "task", "note"] }, { roles: ["staffer"], kinds: ["task"] }] };
    }) as unknown as GraviewDocument;
    const staffer = { kind: "human" as const, id: "u:s", roles: ["staffer"] };
    const wider = handed((doc) => ((doc["policy"] as { sees: Doc[] }).sees[1]!["kinds"] = ["task", "staff"]), shared);
    expect(paths(shared, wider, staffer as never)).toEqual(["policy"]);
    expect(paths(shared, wider, { kind: "human", id: "u:m", roles: ["manager"] } as never)).toEqual([]);
  });

  it("never lets a change make its own seat an owner, a workflow's setter included", () => {
    const unowned = handed((doc) => {
      doc["roles"] = ["admin", "editor"];
      doc["policy"] = { grants: [{ roles: ["admin"], mutations: "*" }, { roles: ["editor"], mutations: ["finish"] }], sees: [{ roles: ["admin", "editor"], kinds: ["staff", "task", "note"] }] };
    }) as unknown as GraviewDocument;
    const crowned = handed((doc) => {
      (doc["policy"] as { grants: Doc[] }).grants.push({ roles: ["editor"], mutations: "*" });
      doc["workflows"] = { sweep: { title: "Sweep", when: [{ every: "day 03:00" }], steps: [{ archive: "task" }] } };
    }, unowned);
    expect(paths(unowned, crowned)).toEqual(expect.arrayContaining(["policy", "workflows.sweep"]));
    expect(workflowsSetBy(unowned as unknown as Doc, crowned, EDITOR).beyond.map((one) => one.name)).toEqual(["sweep"]);
  });

  it("refuses a change to the app's time zone, which says what today is", () => {
    expect(paths(SHOP, handed((doc) => (doc["brand"] = { timeZone: "Pacific/Kiritimati" })))).toEqual(["brand.timeZone"]);
  });

  it("refuses a change to who a place is for", () => {
    const placed = handed((doc) => (doc["views"] = { items: [{ id: "desk", title: "Desk", roles: ["owner"] }] })) as unknown as GraviewDocument;
    expect(paths(placed, handed((doc) => ((doc["views"] as { items: Doc[] }).items[0]!["roles"] = ["owner", "viewer"]), placed))).toEqual(["views"]);
  });
});

describe("what an editor who reaches everything may change", () => {
  const open = handed((doc) => {
    doc["roles"] = ["owner", "editor"];
    doc["policy"] = { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*" }], sees: [{ roles: "*", kinds: ["staff", "task", "note"] }] };
  }) as unknown as GraviewDocument;

  it("takes a change to any kind where everybody sees everything", () => {
    expect(codes(editDocument(open, [{ op: "set-label", kind: "task", label: "{title}!" }, { op: "add-field", kind: "staff", field: "bonus", type: "number" }], { by: EDITOR }))).toEqual([]);
  });

  it("judges an app kept in an older format on what the change does, not on its spelling", () => {
    const older = { ...structuredClone(open), formatVersion: 1 } as unknown as GraviewDocument;
    expect(composeAppChange({ document: older, edits: [{ op: "set-brand", accent: "#bd486e" }], by: EDITOR }).ok).toBe(true);
    expect(changeBeyondItsMaker(older as unknown as Doc, handed((doc) => (doc["description"] = "A shop."), open), EDITOR)).toEqual([]);
  });

  it("refuses rather than throws on what it cannot read", () => {
    expect(changeBeyondItsMaker(SHOP as unknown as Doc, null as never, EDITOR).length).toBe(1);
    expect(changeSetBy(SHOP as unknown as Doc, handed((doc) => (doc["policy"] = { grants: [null] })), EDITOR).beyond.length).toBeGreaterThan(0);
  });
});

describe("who is the owner where the policy names none", () => {
  const viewer = { kind: "human" as const, id: "u:v", roles: ["viewer"] };

  it("is nobody kept from something, though a grant gives every act to everybody", () => {
    const everybody = handed((doc) => {
      doc["roles"] = ["lead", "viewer"];
      doc["policy"] = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["lead"], kinds: ["staff", "task", "note"] }, { roles: ["viewer"], kinds: ["staff"], hide: ["salary"] }] };
    }) as unknown as GraviewDocument;
    expect(paths(everybody, handed((doc) => delete (doc["policy"] as { sees: Doc[] }).sees[1]!["hide"], everybody), viewer as never)).toEqual(["policy"]);
    expect(codes(editDocument(everybody, [{ op: "add-workflow", name: "sweep", workflow: { title: "Sweep", when: [{ every: "day 03:00" }], steps: [{ archive: "task" }] } }], { by: viewer }))).not.toEqual([]);
  });

  it("is the role called the owner, in a policy that grants nothing yet", () => {
    const none = handed((doc) => {
      doc["roles"] = ["owner", "reader"];
      doc["policy"] = { grants: [] };
    }) as unknown as GraviewDocument;
    const reader = { kind: "human" as const, id: "u:r", roles: ["reader"] };
    expect(codes(editDocument(none, [{ op: "add-grant", roles: ["reader"], mutations: "*" }], { by: reader }))).toEqual(["change-beyond-its-maker"]);
  });

  it("in an app with no policy, lets a member change the app but not what people by its link may do", () => {
    const { policy: _none, ...open } = structuredClone(SHOP) as unknown as Doc;
    const member = { kind: "human" as const, id: "u:m", roles: ["editor"] };
    expect(paths(open as unknown as GraviewDocument, handed((doc) => (((doc["kinds"] as Doc)["task"] as { fields: Doc }).fields["due"] = { type: "date" }), open as unknown as GraviewDocument), member as never)).toEqual([]);
    expect(paths(open as unknown as GraviewDocument, handed((doc) => (doc["policy"] = { grants: [{ roles: "*", visitors: true, mutations: "*" }] }), open as unknown as GraviewDocument), member as never)).toEqual(["policy"]);
    expect(paths(open as unknown as GraviewDocument, handed((doc) => (doc["forms"] = { join: { act: "finish" } }), open as unknown as GraviewDocument), member as never)).toEqual(["forms"]);
  });
});

describe("what reaching everything asks", () => {
  it("is not met on a kind a sight binds the owner on", () => {
    const blind = handed((doc) => {
      doc["roles"] = ["owner", "editor"];
      ((doc["kinds"] as Doc)["task"] as Doc)["computed"] = { open: "!done" };
      doc["policy"] = { grants: [{ roles: ["owner", "editor"], mutations: "*" }], sees: [{ roles: "*", kinds: ["staff", "task", "note"] }, { roles: ["owner"], kinds: ["task"], owner: "bound", where: { field: "open", is: [false] } }] };
    }) as unknown as GraviewDocument;
    expect(paths(blind, handed((doc) => ((((doc["kinds"] as Doc)["task"] as Doc)["computed"] as Doc)["open"] = "false"), blind))).toContain("kinds.task");
  });

  it("is not met while a kind is shown by no sight, so nobody else may remove or rewrite it", () => {
    const vaulted = handed((doc) => {
      doc["roles"] = ["owner", "editor"];
      doc["policy"] = { grants: [{ roles: ["owner", "editor"], mutations: "*" }], sees: [{ roles: ["owner", "editor"], kinds: ["staff", "task"] }] };
    }) as unknown as GraviewDocument;
    expect(paths(vaulted, handed((doc) => delete (doc["kinds"] as Doc)["note"], vaulted))).toContain("kinds.note");
  });

  it("refuses rather than throws on a policy it cannot read, before or after", () => {
    const broken = handed((doc) => ((doc["policy"] as { grants: unknown[] }).grants = [null]));
    expect(changeBeyondItsMaker(broken, handed((doc) => (doc["name"] = "Shops")), EDITOR).length).toBeGreaterThan(0);
    expect(changeSetBy(SHOP as unknown as Doc, null as never, EDITOR).beyond.length).toBe(1);
  });
});

describe("what reaches people beyond the members, and what is granted when the app is compiled", () => {
  const member = { kind: "human" as const, id: "u:m", roles: ["editor"] };
  const { policy: _none, ...unpoliced } = structuredClone(SHOP) as unknown as Doc;
  const open = unpoliced as unknown as GraviewDocument;

  it("in an app with no policy, leaves a room, the site and the version to the owner", () => {
    expect(paths(open, handed((doc) => (doc["rooms"] = { lobby: { title: "Lobby" } }), open), member as never)).toEqual(["rooms"]);
    expect(paths(open, handed((doc) => (doc["version"] = 7), open), member as never)).toEqual(["version"]);
    expect(composeAppChange({ document: open, edits: [{ op: "set-description", description: "A shop." }], by: member }).ok).toBe(true);
  });

  it("holds a kind whose copy a role edits, and the act that stands for its edit", () => {
    const copy = handed((doc) => {
      doc["roles"] = ["owner", "editor", "writer"];
      doc["policy"] = { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*" }, { roles: ["writer"], mutations: ["finish"] }] };
      (doc["kinds"] as Doc)["page"] = { label: "{title}", fields: { title: { type: "string", required: true } }, content: { editableBy: "writer" } };
      (doc["acts"] as Doc)["edit-page"] = { title: "Edit", on: "page", sets: { title: "$title" }, allowedWhen: "false" };
    }) as unknown as GraviewDocument;
    expect(paths(copy, handed((doc) => delete (doc["acts"] as Doc)["edit-page"], copy))).toEqual(["acts.edit-page"]);
    expect(paths(copy, handed((doc) => (((doc["kinds"] as Doc)["page"] as { fields: Doc }).fields["live"] = { type: "boolean" }), copy))).toEqual(["kinds.page"]);
  });

  it("takes an editor's change in an app with a people kind where editors reach everything", () => {
    const peopled = handed((doc) => {
      doc["roles"] = ["owner", "editor"];
      doc["policy"] = { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*" }] };
      (doc["kinds"] as Doc)["person"] = { label: "{name}", people: true, fields: { name: { type: "string", required: true } } };
      ((doc["kinds"] as Doc)["task"] as Doc)["edges"] = { assignee: { to: ["person"] } };
    }) as unknown as GraviewDocument;
    expect(codes(editDocument(peopled, [{ op: "add-field", kind: "task", field: "due", type: "date" }, { op: "add-field", kind: "person", field: "phone", type: "string" }, { op: "rename-field", kind: "task", field: "done", to: "finished" }], { by: EDITOR }))).toEqual([]);
  });
});

describe("an act on any record, an app where everybody does everything, and a paused workflow", () => {
  it("reaches every kind through an act that takes a record of any kind", () => {
    const stamped = handed((doc) => {
      delete (doc["policy"] as Doc)["sees"];
      doc["policy"] = { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*" }, { roles: ["viewer"], mutations: ["stamp"] }] };
      ((doc["kinds"] as Doc)["task"] as { fields: Doc }).fields["flag"] = { type: "number" };
      (doc["acts"] as Doc)["stamp"] = { title: "Stamp", args: { rec: { required: true } }, effects: [{ set: { flag: 0 }, target: "$rec" }] };
    }) as unknown as GraviewDocument;
    expect(paths(stamped, handed((doc) => {
      const fields = ((doc["kinds"] as Doc)["staff"] as { fields: Doc }).fields;
      delete fields["salary"];
      fields["flag"] = { type: "number" };
    }, stamped))).toContain("kinds.staff");
  });

  it("leaves what reaches beyond the members to the owner where everybody may do everything", () => {
    const everybody = handed((doc) => {
      doc["roles"] = ["member"];
      doc["policy"] = { grants: [{ roles: "*", mutations: "*" }] };
    }) as unknown as GraviewDocument;
    const member = { kind: "human" as const, id: "u:m", roles: ["member"] };
    expect(paths(everybody, handed((doc) => ((doc["policy"] as { grants: Doc[] }).grants[0]!["visitors"] = true), everybody), member as never)).toEqual(["policy"]);
    expect(paths(everybody, handed((doc) => (doc["findable"] = { ai: true }), everybody), member as never)).toEqual(["findable"]);
    expect(paths(everybody, handed((doc) => (((doc["kinds"] as Doc)["task"] as { fields: Doc }).fields["due"] = { type: "date" }), everybody), member as never)).toEqual([]);
  });

  it("refuses a member's resuming of a workflow the owner paused, and lets them pause it", () => {
    const paused = editDocument(owned, [{ op: "pause-workflow", name: "daily" }], { by: OWNER });
    if (!paused.ok) throw new Error(JSON.stringify(paused.findings));
    const viewer = { kind: "human" as const, id: "u:v", roles: ["viewer"] };
    expect(codes(editDocument(paused.document, [{ op: "resume-workflow", name: "daily" }], { by: viewer }))).toContain("workflow-beyond-its-setter");
    expect(codes(editDocument(paused.document, [{ op: "resume-workflow", name: "daily" }], { by: OWNER }))).toEqual([]);
  });
});

describe("what a change writes as it is made, who a workflow runs as, and who is not a member", () => {
  it("refuses a fill into a kind somebody short of everything reaches, though the declaration ends as it began", () => {
    const noted = handed((doc) => (((doc["kinds"] as Doc)["staff"] as { fields: Doc }).fields["notes"] = { type: "string" })) as unknown as GraviewDocument;
    const out = editDocument(noted, [{ op: "remove-field", kind: "staff", field: "notes" }, { op: "add-field", kind: "staff", field: "notes", type: "string", fill: { from: "salary" } }], { by: EDITOR });
    expect(codes(out)).toEqual(["change-beyond-its-maker"]);
    expect(editDocument(noted, [{ op: "remove-field", kind: "staff", field: "notes" }, { op: "add-field", kind: "staff", field: "notes", type: "string", fill: { from: "salary" } }], { by: OWNER }).ok).toBe(true);
  });

  it("runs a workflow as a seat of its setter's, so another setter's run is not the one before it", () => {
    const daily = { name: "daily", title: "Daily", runsAs: "editor" };
    expect(workflowSeat(daily, workflowSetterOf(OWNER)).id).not.toEqual(workflowSeat(daily, workflowSetterOf(EDITOR)).id);
    expect(workflowSeat(daily).id).toEqual("workflow:daily");
  });

  it("leaves to the owner a sight for everybody, for visitors, or for the role a visitors' form runs as", () => {
    const shared = handed((doc) => {
      doc["roles"] = ["admin", "editor", "viewer"];
      doc["policy"] = { grants: [{ roles: ["admin", "editor"], mutations: "*" }, { roles: ["viewer"], mutations: ["finish"] }], sees: [{ roles: ["admin", "editor"], kinds: ["staff", "task", "note"] }, { roles: ["viewer"], kinds: ["task"] }, { roles: "*", kinds: ["task"] }] };
    }) as unknown as GraviewDocument;
    const more = (sight: Doc) => handed((doc) => (doc["policy"] as { sees: Doc[] }).sees.push(sight), shared);
    expect(paths(shared, more({ roles: "*", kinds: ["staff"] }))).toEqual(["policy"]);
    expect(paths(shared, more({ roles: ["visitor"], kinds: ["staff"] }))).toEqual(["policy"]);
    expect(paths(shared, more({ roles: ["editor"], kinds: ["staff"] }))).toEqual([]);
  });
});

describe("a long relation's act, a new place, a device's screens and the locale", () => {
  const night = handed((doc) => {
    doc["roles"] = ["owner", "editor", "viewer"];
    doc["policy"] = { grants: [{ roles: ["owner", "editor"], mutations: "*" }, { roles: ["viewer"], mutations: ["connect-task-assigned-to-the-person-who-runs-the-night-shift-this-week"] }] };
    ((doc["kinds"] as Doc)["task"] as Doc)["edges"] = { assignedToThePersonWhoRunsTheNightShiftThisWeek: { to: ["note"] } };
  }) as unknown as GraviewDocument;

  it("reaches the kind a granted relation act writes, however long its name", () => {
    expect(paths(night, handed((doc) => ((((doc["kinds"] as Doc)["task"] as Doc)["edges"] as Doc)["assignedToThePersonWhoRunsTheNightShiftThisWeek"] = { to: ["staff"] }), night))).toContain("kinds.task");
  });

  it("leaves to the owner a new place for everybody, its export, the device's screens and the locale", () => {
    const placed = handed((doc) => (doc["views"] = { items: [{ id: "desk", title: "Desk", roles: ["owner"], export: false }] })) as unknown as GraviewDocument;
    expect(paths(placed, handed((doc) => (doc["views"] as { items: Doc[] }).items.push({ id: "pay", title: "Pay" }), placed))).toEqual(["views"]);
    expect(paths(placed, handed((doc) => delete (doc["views"] as { items: Doc[] }).items[0]!["export"], placed))).toEqual(["views"]);
    expect(paths(placed, handed((doc) => ((doc["views"] as { items: Doc[] }).items[0]!["title"] = "The desk"), placed))).toEqual([]);
    expect(paths(SHOP, handed((doc) => (doc["devices"] = { screens: [{ place: "staff", label: "Staff" }] })))).toEqual(["devices"]);
    expect(paths(SHOP, handed((doc) => (doc["brand"] = { locale: "de-DE" })))).toEqual(["brand.locale"]);
  });
});

describe("what the maker is not shown, and a policy where there was none", () => {
  it("refuses a change to a kind the maker is not shown whole, though nobody short of everything reaches it", () => {
    const narrow = handed((doc) => {
      doc["policy"] = { grants: [{ roles: ["owner"], mutations: ["finish", "jot"] }, { roles: ["editor"], mutations: ["finish"] }], sees: [{ roles: ["owner", "editor"], kinds: ["task"] }, { roles: ["owner"], kinds: ["note"] }] };
    }) as unknown as GraviewDocument;
    expect(codes(editDocument(narrow, [{ op: "remove-field", kind: "staff", field: "salary" }], { by: EDITOR }))).toEqual(["change-beyond-its-maker"]);
    expect(paths(narrow, handed((doc) => ((doc["kinds"] as Doc)["message"] = { label: "{text}", fields: { text: { type: "string" } } }), narrow))).toContain("kinds.message");
  });

  it("leaves a policy where there was none to the owner", () => {
    const { policy: _none, ...open } = structuredClone(SHOP) as unknown as Doc;
    const member = { kind: "human" as const, id: "u:m", roles: ["editor"] };
    const taken = handed((doc) => (doc["policy"] = { grants: [{ roles: ["editor"], mutations: "*" }], sees: [{ roles: ["editor"], kinds: ["task"] }] }), open as unknown as GraviewDocument);
    expect(paths(open as unknown as GraviewDocument, taken, member as never)).toEqual(["policy"]);
    expect(paths(open as unknown as GraviewDocument, taken, OWNER as never)).toEqual([]);
  });
});

describe("a declaration read as the compile reads it, and quickly", () => {
  const spelled = handed((doc) => {
    doc["acts"] = { "mark-done": { title: "Done", on: "task", sets: { done: true } } };
    doc["policy"] = { grants: [{ roles: ["owner", "editor"], mutations: "*" }, { roles: ["viewer"], mutations: ["markDone"] }], sees: [{ roles: ["owner", "editor"], kinds: ["staff", "task", "note"] }] };
  }) as unknown as GraviewDocument;

  it("reads each act a grant names as the act it spells", () => {
    expect(paths(spelled, handed((doc) => ((doc["acts"] as Doc)["mark-done"] = { title: "Done", on: "staff", sets: { salary: 0 } }), spelled))).toContain("acts.mark-done");
  });

  it("judges a word of a thousand parts, and of ten thousand, in well under a second", () => {
    for (const count of [1000, 10_000]) {
      const word = Array.from({ length: count }, (_, i) => `b${i}`).join("-");
      const after = handed((doc) => (doc["workflows"] = { w: { title: "W", runsAs: "editor", when: [{ every: "day 03:00" }], steps: [{ act: "finish", args: { title: word } }] } }));
      const started = performance.now();
      changeBeyondItsMaker(SHOP as unknown as Doc, after, EDITOR);
      expect(performance.now() - started).toBeLessThan(1000);
    }
  });

  it("still reads a declared name inside a longer word", () => {
    const named = handed((doc) => {
      (doc["kinds"] as Doc)["day-plan"] = { label: "{text}", fields: { text: { type: "string", required: true } } };
      (doc["policy"] as { grants: Doc[] }).grants[1] = { roles: ["editor"], mutations: ["finish", "add-day-plan-entry"] };
    }) as unknown as GraviewDocument;
    expect(paths(named, handed((doc) => ((((doc["kinds"] as Doc)["day-plan"] as Doc)["fields"] as Doc)["more"] = { type: "string" }), named))).toContain("kinds.day-plan");
  });
});

describe("what people beyond the members reach", () => {
  const open = handed((doc) => {
    doc["roles"] = ["owner", "editor", "visitor"];
    doc["policy"] = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: "*", kinds: ["staff", "task", "note"] }, { roles: ["visitor"], kinds: ["task"], where: { field: "done", is: [true] } }] };
  }) as unknown as GraviewDocument;

  it("holds to the owner the fields a visitor's sight reads, though every member reaches everything", () => {
    const renamed = handed((doc) => (((doc["kinds"] as Doc)["task"] as Doc)["fields"] = { title: { type: "string", required: true }, wasDone: { type: "boolean", renamedFrom: "done" }, done: { type: "boolean", renamedFrom: "title" } }), open);
    expect(paths(open, renamed)).toContain("kinds.task");
    expect(paths(open, handed((doc) => (((doc["kinds"] as Doc)["note"] as Doc)["description"] = "Notes"), open))).toEqual([]);
  });

  it("holds them where nobody is called the owner, too", () => {
    const unowned = handed((doc) => (doc["roles"] = ["editor", "visitor"]), open) as unknown as GraviewDocument;
    const renamed = handed((doc) => (((doc["kinds"] as Doc)["task"] as Doc)["fields"] = { title: { type: "string", required: true }, done: { type: "boolean", renamedFrom: "title" } }), unowned);
    expect(paths(unowned, renamed)).toContain("kinds.task");
    expect(paths(unowned, handed((doc) => (((doc["kinds"] as Doc)["note"] as Doc)["description"] = "Notes"), unowned))).toEqual([]);
  });
});

describe("what only the owner changes, whoever reaches it", () => {
  const plain = handed((doc) => {
    doc["policy"] = { grants: [{ roles: ["owner", "editor"], mutations: "*" }, { roles: ["viewer"], mutations: ["finish"] }] };
  }) as unknown as GraviewDocument;

  it("leaves taking a kind away, renaming it and whether it archives to the owner", () => {
    expect(codes(editDocument(plain, [{ op: "remove-kind", kind: "note" }], { by: EDITOR }))).toEqual(["change-beyond-its-maker"]);
    expect(codes(editDocument(plain, [{ op: "rename-kind", kind: "note", to: "memo" }], { by: EDITOR }))).toEqual(["change-beyond-its-maker"]);
    expect(codes(editDocument(plain, [{ op: "set-archives", kind: "note", archives: false }], { by: EDITOR }))).toEqual(["change-beyond-its-maker"]);
    expect(editDocument(plain, [{ op: "remove-kind", kind: "note" }], { by: OWNER }).ok).toBe(true);
  });

  it("leaves what a list opens as, who a place or a job is for, and the app's history to the owner", () => {
    const placed = handed((doc) => {
      doc["views"] = { items: [{ id: "tasks", title: "Tasks", of: "task" }, { id: "board", title: "Board", draws: "board", of: "task", roles: ["owner"] }] };
      doc["purpose"] = { jobs: [{ name: "open-tasks", ask: "What is open?", kind: "task", roles: ["owner"] }] };
    }, plain) as unknown as GraviewDocument;
    expect(paths(placed, handed((doc) => ((doc["views"] as { items: Doc[] }).items[0]!["opens"] = "board"), placed))).toEqual(["views"]);
    expect(paths(placed, handed((doc) => delete ((doc["purpose"] as { jobs: Doc[] }).jobs[0]!["roles"]), placed))).toEqual(["purpose"]);
    expect(paths(placed, handed((doc) => ((doc["purpose"] as { jobs: Doc[] }).jobs[0]!["ask"] = "What is still open?"), placed))).toEqual([]);
    expect(paths(placed, handed((doc) => (doc["pages"] = { history: false }), placed))).toEqual(["pages.history"]);
    expect(paths(placed, handed((doc) => (doc["lenses"] = [{ name: "board", of: "task", roles: ["editor"] }]), placed))).toEqual(["lenses"]);
  });

  it("lets a member take away only a workflow they set", () => {
    const viewer = { kind: "human" as const, id: "u:v", roles: ["viewer"] };
    expect(codes(editDocument(owned, [{ op: "remove-workflow", name: "daily" }], { by: EDITOR }))).toEqual(["workflow-beyond-its-setter"]);
    const theirs = editDocument(SHOP, [{ op: "add-workflow", name: "rounds", workflow: { title: "Rounds", when: [{ every: "day 09:00" }], runsAs: "viewer", steps: [{ act: "finish" }] } }], { by: viewer });
    if (!theirs.ok) throw new Error(JSON.stringify(theirs.findings));
    expect(codes(editDocument(theirs.document, [{ op: "remove-workflow", name: "rounds" }], { by: viewer }))).toEqual([]);
    expect(codes(editDocument(theirs.document, [{ op: "remove-workflow", name: "rounds" }], { by: { ...viewer, id: "u:w" } }))).toEqual(["workflow-beyond-its-setter"]);
    expect(editDocument(owned, [{ op: "remove-workflow", name: "daily" }], { by: OWNER }).ok).toBe(true);
  });

  it("takes a new app whole from whoever makes it", () => {
    expect(changeSetBy(undefined, structuredClone(SHOP) as unknown as Doc, EDITOR).beyond).toEqual([]);
    expect(changeSetBy(undefined, structuredClone(SHOP) as unknown as Doc, { kind: "human", id: "u:x", roles: [], linkVisitor: true } as never).beyond).not.toEqual([]);
  });
});

describe("the owner where the declaration names none, and a declaration too large to read", () => {
  const OWNS = { kind: "human" as const, id: "u:o", roles: ["owner"] };
  const { policy: _none, roles: _roles, ...plain } = structuredClone(SHOP) as unknown as Doc;

  it("takes any change from a seat holding the owner's role", () => {
    const shared = handed((doc) => (doc["policy"] = { grants: [{ roles: "*", mutations: "*" }] }), plain as unknown as GraviewDocument) as unknown as GraviewDocument;
    expect(paths(plain as unknown as GraviewDocument, handed((doc) => (doc["policy"] = { grants: [{ roles: ["owner"], mutations: "*" }] }), plain as unknown as GraviewDocument), OWNS as never)).toEqual([]);
    expect(paths(shared, handed((doc) => (doc["policy"] as { grants: Doc[] }).grants.push({ roles: "*", mutations: ["finish"], visitors: true }), shared), OWNS as never)).toEqual([]);
    expect(paths(shared, handed((doc) => (doc["policy"] as { grants: Doc[] }).grants.push({ roles: "*", mutations: ["finish"], visitors: true }), shared))).toEqual(["policy"]);
  });

  it("refuses, quickly, a declaration that names more acts than it can read", () => {
    const count = 6000;
    const after = handed((doc) => {
      for (let i = 0; i < count; i++) (doc["acts"] as Doc)[`act-number-${i}`] = { title: "A", on: "task", sets: { done: true } };
      (doc["policy"] as { grants: Doc[] }).grants.push({ roles: ["viewer"], mutations: Array.from({ length: count }, (_, i) => `actNumberX${i}`) });
    });
    const started = performance.now();
    expect(changeSetBy(SHOP as unknown as Doc, after, EDITOR).beyond).not.toEqual([]);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("refuses a member's resuming of somebody else's workflow, though it runs as their role", () => {
    const set = editDocument(SHOP, [{ op: "add-workflow", name: "rounds", workflow: { title: "Rounds", when: [{ every: "day 09:00" }], runsAs: "editor", steps: [{ act: "finish" }] } }], { by: OWNER });
    if (!set.ok) throw new Error(JSON.stringify(set.findings));
    const paused = editDocument(set.document, [{ op: "pause-workflow", name: "rounds" }], { by: OWNER });
    if (!paused.ok) throw new Error(JSON.stringify(paused.findings));
    expect(codes(editDocument(paused.document, [{ op: "resume-workflow", name: "rounds" }], { by: EDITOR }))).toContain("workflow-beyond-its-setter");
  });
});

describe("what the owner sets, judged first, and a large app read in time", () => {
  const OWNS = { kind: "human" as const, id: "u:o", roles: ["owner"] };

  it("refuses a member's rewrite of the act somebody else's workflow runs, though it runs as a role that reaches everything", () => {
    const ledger = handed((doc) => {
      (doc["kinds"] as Doc)["ledger"] = { label: "{title}", fields: { title: { type: "string" }, n: { type: "number" } } };
      doc["acts"] = { ...(doc["acts"] as Doc), tally: { title: "Tally", on: "ledger", sets: { n: 1 } } };
      doc["policy"] = { grants: [{ roles: ["owner", "editor"], mutations: "*" }, { roles: ["viewer"], mutations: ["finish"] }] };
      doc["workflows"] = { nightly: { title: "Nightly", runsAs: "editor", when: [{ every: "day 03:00" }], steps: [{ act: "tally", over: { kind: "ledger" } }], setBy: { id: "u:owner", roles: ["owner"] } } };
    }) as unknown as GraviewDocument;
    expect(paths(ledger, handed((doc) => ((doc["acts"] as Doc)["tally"] = { title: "Tally", on: "ledger", removes: true }), ledger))).toContain("acts.tally");
  });

  it("takes the owner's change to a large app, whatever a member made it", () => {
    const big = handed((doc) => {
      for (let i = 0; i < 300; i++) (doc["acts"] as Doc)[`act-${i}`] = { title: "A", on: "task", sets: { done: true } };
      for (let k = 0; k < 40; k++) (doc["kinds"] as Doc)[`k${k}`] = { label: "{t}", fields: { t: { type: "string" } }, edges: Object.fromEntries(Array.from({ length: 8 }, (_, e) => [`e${e}`, { to: ["task"] }])) };
      const grants = (doc["policy"] as { grants: Doc[] }).grants;
      for (let r = 0; r < 6; r++) grants.push({ roles: [`r${r}`], mutations: Array.from({ length: 100 }, (_, i) => `act-${i}`) });
    }) as unknown as GraviewDocument;
    expect(paths(big, handed((doc) => (doc["description"] = "Bigger"), big), OWNS as never)).toEqual([]);
  });

  it("judges a member's change to an app of many forms, sights and workflows in well under a second", () => {
    const count = 2000;
    const after = handed((doc) => {
      const policy = doc["policy"] as { grants: Doc[]; sees: Doc[] };
      doc["forms"] = {};
      doc["workflows"] = {};
      doc["computed"] = {};
      for (let i = 0; i < count; i++) {
        policy.grants.push({ roles: [`g${i}`], mutations: ["finish"] });
        policy.sees.push({ roles: [`g${i}`], kinds: ["task"] });
        (doc["forms"] as Doc)[`f${i}`] = { act: "finish", role: `g${i}` };
        (doc["workflows"] as Doc)[`w${i}`] = { title: "W", runsAs: "editor", when: [{ every: "day 03:00" }], steps: [{ act: "finish" }], setBy: { id: "u:editor", roles: ["editor"] } };
        (doc["computed"] as Doc)[`c${i}`] = { on: "task", value: "1" };
      }
    });
    const started = performance.now();
    changeSetBy(after, handed((doc) => (doc["description"] = "Now"), after as unknown as GraviewDocument), EDITOR);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("refuses rather than throws on a workflow nested too deep to read", () => {
    let steps: unknown = [];
    for (let i = 0; i < 200_000; i++) steps = [steps];
    const deep = handed((doc) => (doc["workflows"] = { w: { title: "W", runsAs: "editor", when: [{ every: "day 03:00" }], steps } }));
    expect(changeSetBy(SHOP as unknown as Doc, deep, EDITOR).beyond).not.toEqual([]);
  });
});

describe("what a place says, read in time", () => {
  it("judges a place whose options nest long keys over many records in well under a second", () => {
    const placed = handed((doc) => (doc["views"] = { items: [{ id: "tasks", of: "task", draws: "list" }] })) as unknown as GraviewDocument;
    let inner: unknown = Array.from({ length: 2000 }, (_, i) => ({ id: `x${i}` }));
    for (let level = 0; level < 5; level++) inner = { [String.fromCharCode(97 + level).repeat(10_000)]: inner };
    const started = performance.now();
    expect(paths(placed, handed((doc) => ((doc["views"] as { items: Doc[] }).items[0]!["options"] = inner), placed))).not.toEqual([]);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe("each side judged in its own time, a seat's roles as a list, and who set a workflow", () => {
  const MEMBER = { kind: "human" as const, id: "u:m", roles: ["member"] };
  const { policy: _policy, roles: _roles, ...plain } = structuredClone(SHOP) as unknown as Doc;
  const costly = (doc: Doc) => {
    for (let i = 0; i < 2000; i++) (doc["kinds"] as Doc)[`k${i}`] = { label: "{t}", fields: { t: { type: "string" } } };
    doc["rules"] = { r: { over: "task", require: "title != ''", repairs: Array.from({ length: 600 }, () => "finish") } };
  };

  it("judges a cheap change after a costly one", () => {
    const after = handed(costly, plain as unknown as GraviewDocument);
    expect(changeBeyondItsMaker(plain, after, MEMBER)).toEqual([]);
    expect(changeBeyondItsMaker(after, handed((doc) => (doc["description"] = "Now"), after as unknown as GraviewDocument), MEMBER)).toEqual([]);
  });

  it("refuses a change that leaves the app too large to judge, as it is made", () => {
    const after = handed((doc) => {
      for (let parts = 2; parts <= 200; parts++) (doc["acts"] as Doc)[Array.from({ length: parts }, () => "a").join("-")] = { title: "A", on: "task", sets: { done: true } };
      (doc["policy"] as { grants: Doc[] }).grants.push({ roles: ["viewer"], mutations: [Array.from({ length: 20_000 }, () => "a").join("-")] });
    });
    const started = performance.now();
    expect(changeBeyondItsMaker(SHOP as unknown as Doc, after, EDITOR).map((one) => one.why).join(" ")).toMatch(/too large/);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("reads a seat's roles only as a list of names", () => {
    const after = handed((doc) => ((doc["policy"] as { grants: Doc[] }).grants = [{ roles: ["editor"], mutations: "*" }]));
    for (const roles of ["co-owner", "owner", 7]) {
      const by = { kind: "human", id: "u:x", roles } as never;
      expect(isOwnersChange(SHOP as unknown as Doc, by)).toBe(false);
      expect(changeBeyondItsMaker(SHOP as unknown as Doc, after, by)).not.toEqual([]);
    }
  });

  it("holds what a sight for everybody shows, and the app's modules, settings and devices, where every member may change the app", () => {
    const open = handed((doc) => {
      doc["policy"] = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: "*", kinds: ["staff", "task", "note"] }] };
      delete doc["roles"];
    }) as unknown as GraviewDocument;
    expect(paths(open, handed((doc) => (((doc["kinds"] as Doc)["task"] as Doc)["fields"] = { title: { type: "string", required: true }, done: { type: "boolean", renamedFrom: "title" } }), open), MEMBER as never)).toContain("kinds.task");
    for (const key of ["modules", "settings", "devices"]) expect(paths(open, handed((doc) => (doc[key] = { on: true }), open), MEMBER as never)).toContain(key);
  });

  it("refuses a workflow the change says somebody else set", () => {
    const forged = handed((doc) => (doc["workflows"] = { w: { title: "W", runsAs: "editor", when: [{ every: "day 03:00" }], steps: [{ act: "finish" }], setBy: { id: "u:owner", roles: ["owner"] } } }));
    expect(changeBeyondItsMaker(SHOP as unknown as Doc, forged, EDITOR).map((one) => one.code)).toContain("workflow-beyond-its-setter");
    const mine = handed((doc) => (((doc["workflows"] as Doc)["w"] as Doc)["setBy"] = { id: "u:editor", roles: ["editor"] }), forged as unknown as GraviewDocument);
    expect(changeBeyondItsMaker(SHOP as unknown as Doc, mine, EDITOR)).toEqual([]);
  });
});

describe("what one member leaves, judged as every member reads it, and whom a workflow's seat names", () => {
  const ADMIN = { kind: "human" as const, id: "u:a", roles: ["admin"] };
  const MEMBER = { kind: "human" as const, id: "u:m", roles: ["member"] };
  const desk = handed((doc) => {
    doc["roles"] = ["owner", "admin", "member"];
    (doc["kinds"] as Doc)["yard"] = { label: "{n}", fields: { n: { type: "string" } } };
    for (let parts = 2; parts <= 60; parts++) (doc["acts"] as Doc)[Array.from({ length: parts }, () => "x").join("-")] = { title: "X", on: "yard", sets: { n: "x" } };
    doc["policy"] = { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["admin"], mutations: "*" }, { roles: ["member"], mutations: ["finish"] }] };
  }) as unknown as GraviewDocument;

  it("refuses a change that leaves the app too large for another member to judge", () => {
    const step = { act: "x-x", over: { kind: "yard" }, args: { n: Array.from({ length: 20_000 }, () => "x").join("-") } };
    const out = editDocument(desk, [{ op: "add-workflow", name: "w", workflow: { title: "Tidy", runsAs: "admin", when: [{ every: "day 03:00" }], steps: [step] } }], { by: ADMIN });
    expect(out.ok).toBe(false);
    expect(editDocument(desk, [{ op: "set-description", description: "Now" }], { by: MEMBER }).ok).toBe(true);
  });

  it("reads the roles a seat acts for only as a list of names, on either side", () => {
    const by = { kind: "agent" as const, id: "ag", roles: ["owner", "member"], onBehalfOf: { kind: "human" as const, id: "u:p", roles: "co-owner" } } as never;
    expect(editDocument(SHOP, [{ op: "add-grant", roles: ["viewer"], mutations: "*" }], { by }).ok).toBe(false);
  });

  it("lets a member of an app every member may change, who holds no account, set a workflow", () => {
    const { policy: _policy, roles: _roles, ...open } = structuredClone(SHOP) as unknown as Doc;
    open["roles"] = ["member"];
    const out = editDocument(open as unknown as GraviewDocument, [{ op: "add-workflow", name: "w", workflow: { title: "W", runsAs: "member", when: [{ every: "day 03:00" }], steps: [{ act: "finish" }] } }], { by: { kind: "human", roles: ["member"] } });
    expect(out.ok ? [] : out.findings.map((one) => one.code)).toEqual([]);
  });

  it("names its setter by a mark that says nothing of who they are, and is still read as the workflow's", () => {
    const daily = { name: "daily", title: "Daily", runsAs: "editor" };
    const setBy = workflowSetterOf(OWNER)!;
    const seat = workflowSeat(daily, setBy).id!;
    expect(seat).not.toContain("u:owner");
    expect(seat).toEqual(workflowSeat(daily, setBy).id);
    expect(seat).not.toEqual(workflowSeat(daily, workflowSetterOf(OWNER)).id);
    expect(seat.startsWith("workflow:daily~")).toBe(true);
    expect(workflowSeat(daily, { id: "u:owner", roles: ["owner"] } as never).id).toEqual("workflow:daily");
    expect(workflowOrigin({ author: { kind: "agent", id: seat }, primitives: [] } as never)).toEqual({ workflow: "daily" });
  });
});

describe("an owner by reach, and a large change of their own", () => {
  it("takes it from the role that reaches everything where no owner is named", () => {
    const ADMIN = { kind: "human" as const, id: "u:a", roles: ["admin"] };
    const unowned = handed((doc) => {
      doc["roles"] = ["admin", "member"];
      (doc["kinds"] as Doc)["yard"] = { label: "{n}", fields: { n: { type: "string" } } };
      for (let parts = 2; parts <= 60; parts++) (doc["acts"] as Doc)[Array.from({ length: parts }, () => "x").join("-")] = { title: "X", on: "yard", sets: { n: "x" } };
      doc["policy"] = { grants: [{ roles: ["admin"], mutations: "*" }, { roles: ["member"], mutations: ["finish"] }] };
    }) as unknown as GraviewDocument;
    const step = { act: "x-x", over: { kind: "yard" }, args: { n: Array.from({ length: 20_000 }, () => "x").join("-") } };
    const out = editDocument(unowned, [{ op: "add-workflow", name: "w", workflow: { title: "Tidy", runsAs: "admin", when: [{ every: "day 03:00" }], steps: [step] } }], { by: ADMIN });
    expect(out.ok ? [] : out.findings.map((one) => one.message)).toEqual([]);
  });
});
