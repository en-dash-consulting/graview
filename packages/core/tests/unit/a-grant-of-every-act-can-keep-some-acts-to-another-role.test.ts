import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { changeBeyondItsMaker, editDocument, type GraviewDocument } from "../../src/document/index.js";
import { keepsTheDeclaration } from "../../src/declaration-seen.js";
import { proposes } from "../../src/permissions/policy.js";
import { PermissionDeniedError, Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/**
 * A GRANT OF EVERY ACT CAN KEEP SOME ACTS TO ANOTHER ROLE (Graview HQ
 * feature:f-grants-can-deny). `except` on a grant names acts it does not
 * give, though its `mutations` say `"*"`: editors may do everything but
 * make, change or set aside a persona, which stays the owner's. It narrows
 * that grant alone, wherever an act is judged — the store, the actions a
 * seat is offered, what it may propose, a derived act riding another — and
 * a grant that keeps any act out never makes a role the app's owner by
 * reach, so an editor cannot take the `except` away again.
 */
const PERSONA_ACTS = ["add-persona", "edit-persona", "archive-persona", "remove-persona"];
const studio = (grants: unknown[], roles = ["owner", "editor"]): GraviewDocument =>
  ({
    format: "graview-document",
    formatVersion: 2,
    name: "Studio",
    roles,
    kinds: {
      persona: { noun: "persona", plural: "personas", fields: { name: { type: "string", required: true } } },
      note: { noun: "note", plural: "notes", fields: { text: { type: "string", required: true } } },
    },
    acts: {
      "add-persona": { title: "Add a persona", creates: "persona" },
      "add-note": { title: "Add a note", creates: "note" },
    },
    policy: { grants },
  }) as unknown as GraviewDocument;
const KEPT = studio([
  { roles: ["owner"], mutations: "*" },
  { roles: ["editor"], mutations: "*", except: PERSONA_ACTS, propose: "*" },
]);
const compiled = (document: GraviewDocument): GraviewApp => {
  const result = compileDocument(document);
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((f) => f.severity === "error")));
  return result.app;
};
const storeOf = (app: GraviewApp) =>
  new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    ...(app.policy ? { policy: app.policy } : {}),
    snapshot: { nodes: [{ id: "persona:ada", kind: "persona", name: "Ada" }] as never, edges: [] },
  });
const owen: Principal = { kind: "human", id: "owen", roles: ["owner"] };
const eve: Principal = { kind: "human", id: "eve", roles: ["editor"] };

describe("a grant that keeps acts out", () => {
  it("refuses the role those acts, and gives it every other", () => {
    const store = storeOf(compiled(KEPT));
    const verdict = store.permits({ name: "add-persona", args: { name: "Bea" } }, eve);
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) {
      expect(verdict.refusal.wouldNeed).toEqual(["owner"]);
      expect(verdict.refusal.message).toContain("an owner can");
    }
    expect(() => store.apply({ name: "add-persona", args: { name: "Bea" } }, { author: eve })).toThrow(PermissionDeniedError);
    expect(store.permits({ name: "edit-persona", args: { id: "persona:ada", name: "Ade" } }, eve).ok).toBe(false);
    expect(store.permits({ name: "archive-persona", args: { id: "persona:ada" } }, eve).ok).toBe(false);
    expect(store.permits({ name: "add-note", args: { text: "Hi" } }, eve).ok).toBe(true);
    expect(store.permits({ name: "add-persona", args: { name: "Bea" } }, owen).ok).toBe(true);
  });

  it("is not offered to the role, nor to an agent acting for it", () => {
    const store = storeOf(compiled(KEPT));
    const offered = (seat: Principal) => store.permittedMutations(seat).map((one) => one.name);
    expect(offered(eve)).toContain("add-note");
    for (const act of PERSONA_ACTS) expect(offered(eve)).not.toContain(act);
    const agent: Principal = { kind: "agent", id: "helper", onBehalfOf: eve };
    for (const act of PERSONA_ACTS) expect(offered(agent)).not.toContain(act);
    expect(offered(owen)).toEqual(expect.arrayContaining(PERSONA_ACTS));
  });

  it("is not proposed through the same grant's propose", () => {
    const app = compiled(KEPT);
    expect(proposes(app.policy, eve, "add-persona", "persona")).toBe(false);
    expect(proposes(app.policy, eve, "add-note", "note")).toBe(true);
  });

  it("gives a derived act it keeps out no way in by riding an act it still gives", () => {
    // Editors may make personas here, and are kept from changing any — their own among them.
    const app = compiled(studio([
      { roles: ["owner"], mutations: "*" },
      { roles: ["editor"], mutations: "*", except: ["edit-persona"] },
    ]));
    const store = storeOf(app);
    store.apply({ name: "add-persona", args: { name: "Bea" } }, { author: eve });
    const bea = store.graph.nodesOfKind("persona" as never).find((one) => (one as { name?: string }).name === "Bea") as unknown as { readonly id: string };
    expect(store.permits({ name: "edit-persona", args: { id: bea.id, name: "Bee" } }, eve).ok).toBe(false);
    expect(store.permits({ name: "edit-persona", args: { id: "persona:ada", name: "Ade" } }, eve).ok).toBe(false);
    expect(store.permits({ name: "edit-persona", args: { id: bea.id, name: "Bee" } }, owen).ok).toBe(true);
  });

  it("leaves a role another grant gives the act still running it", () => {
    const app = compiled(KEPT);
    const both: Principal = { kind: "human", id: "bo", roles: ["editor", "owner"] };
    expect(storeOf(app).permits({ name: "add-persona", args: { name: "Bea" } }, both).ok).toBe(true);
  });

  it("is said in a misspelling as the act it spells, so it still keeps that act out", () => {
    const app = compiled(studio([
      { roles: ["owner"], mutations: "*" },
      { roles: ["editor"], mutations: "*", except: ["add-Persona"] },
    ]));
    expect(app.policy?.grants[1]?.except).toEqual(["add-persona"]);
    expect(storeOf(app).permits({ name: "add-persona", args: { name: "Bea" } }, eve).ok).toBe(false);
  });

  it("makes no role one that may do everything: not the keeper of the declaration, nor one who takes back any change", () => {
    const store = storeOf(compiled(KEPT));
    expect(store.grantsEveryAct(eve)).toBe(false);
    expect(store.grantsEveryAct(owen)).toBe(true);
    expect(keepsTheDeclaration(store as never, eve)).toBe(false);
    expect(keepsTheDeclaration(store as never, owen)).toBe(true);
  });
});

describe("a member trying to take the except away", () => {
  // No role is called the owner here, so who may change everything is read by reach.
  const unowned = studio([
    { roles: ["keeper"], mutations: "*" },
    { roles: ["editor"], mutations: "*", except: PERSONA_ACTS },
  ], ["keeper", "editor"]);
  const without = studio([
    { roles: ["keeper"], mutations: "*" },
    { roles: ["editor"], mutations: "*" },
  ], ["keeper", "editor"]);

  it("is refused: an editor kept from some acts is no owner by reach", () => {
    expect(changeBeyondItsMaker(unowned, without, eve).map((one) => one.path)).toContain("policy");
    expect(changeBeyondItsMaker(unowned, without, { kind: "human", id: "kim", roles: ["keeper"] })).toEqual([]);
  });

  it("is refused where the app names its owner too", () => {
    const opened = studio([
      { roles: ["owner"], mutations: "*" },
      { roles: ["editor"], mutations: "*" },
    ]);
    expect(changeBeyondItsMaker(KEPT, opened, eve).length).toBeGreaterThan(0);
  });
});

describe("except in the declaration", () => {
  it("is a list of at least one act", () => {
    expect(compileDocument(studio([{ roles: ["owner"], mutations: "*", except: [] }])).ok).toBe(false);
    expect(compileDocument(studio([{ roles: ["owner"], mutations: "*", except: "add-persona" }])).ok).toBe(false);
  });

  it("is judged by the checker: an act no mutation declares, and one the grant does not give", () => {
    const codes = (grants: unknown[]) => compileDocument(studio(grants)).findings.map((f) => f.code);
    expect(codes([{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*", except: ["add-persona-typo"] }])).toContain("check:grant-except-unknown-act");
    expect(codes([{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: ["add-note"], except: ["add-persona"] }])).toContain("check:grant-except-gives-nothing");
    expect(codes(KEPT.policy!.grants as unknown[]).filter((code) => code.includes("except"))).toEqual([]);
  });

  it("is warned of where it names an act the framework gives every seat, which no grant of the app's keeps out", () => {
    const codes = (grants: unknown[]) => compileDocument(studio(grants)).findings.filter((f) => f.severity === "warning").map((f) => f.code);
    for (const act of ["keep-ai-turn", "share-conversation"]) expect(codes([{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*", except: [act] }])).toContain("check:grant-except-framework-act");
    expect(codes([{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*", except: ["add-persona"] }])).not.toContain("check:grant-except-framework-act");
    // An app that declares rooms carries the framework's acts among its own: still warned of.
    const withRooms = (grants: unknown[]) => compileDocument({ ...studio(grants), rooms: { lobby: { title: "Lobby" } } } as unknown as GraviewDocument).findings.filter((f) => f.severity === "warning").map((f) => f.code);
    for (const act of ["post-message", "keep-ai-turn"]) expect(withRooms([{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*", except: [act] }])).toContain("check:grant-except-framework-act");
  });

  it("is added and removed by add-grant and remove-grant, and said in words", () => {
    const open = studio([{ roles: ["owner"], mutations: "*" }]);
    const added = editDocument(open, [{ op: "add-grant", roles: ["editor"], mutations: "*", except: ["add-persona"] }]);
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.said.join(" ")).toContain("do anything but \"Add a persona\"");
    expect(editDocument(open, [{ op: "add-grant", roles: ["editor"], mutations: ["add-note"], except: ["add-persona"] }]).ok).toBe(false);
    expect(editDocument(open, [{ op: "add-grant", roles: ["editor"], mutations: "*", except: ["no-such-act"] }]).ok).toBe(false);
    // Removed by what it says, the except among it.
    const twins = editDocument(added.document, [{ op: "add-grant", roles: ["editor"], mutations: "*" }]);
    expect(twins.ok).toBe(true);
    if (!twins.ok) return;
    const removed = editDocument(twins.document, [{ op: "remove-grant", roles: ["editor"], mutations: "*", except: ["add-persona"] }]);
    expect(removed.ok).toBe(true);
    if (removed.ok) expect(removed.document.policy?.grants).toEqual([{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*" }]);
  });

  it("is never the grant a remove-grant that says no except takes away", () => {
    const kept = editDocument(studio([{ roles: ["owner"], mutations: "*" }]), [{ op: "add-grant", roles: ["editor"], mutations: "*", except: ["add-persona"] }]);
    if (!kept.ok) throw new Error("not added");
    // Reworded as a studio rewrites it: removed and added again, saying no except.
    expect(editDocument(kept.document, [{ op: "remove-grant", roles: ["editor"], mutations: "*" }, { op: "add-grant", roles: ["editor"], mutations: "*", describe: "Editors" }]).ok).toBe(false);
  });

  it("follows a kind removed, and the change says which acts it no longer keeps out", () => {
    const removed = editDocument(studio([{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*", except: ["add-persona"] }]), [{ op: "remove-kind", kind: "persona" }]);
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.document.policy?.grants[1]).toEqual({ roles: ["editor"], mutations: "*" });
    expect(removed.said.join(" ")).toMatch(/no longer keeps out "add-persona"/);
  });

  it("follows a kind renamed, so it keeps the same acts out", () => {
    const renamed = editDocument(KEPT, [{ op: "rename-kind", kind: "persona", to: "profile" }]);
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.document.policy?.grants[1]?.except).toEqual(["add-profile", "edit-profile", "archive-profile", "remove-profile"]);
  });
});
