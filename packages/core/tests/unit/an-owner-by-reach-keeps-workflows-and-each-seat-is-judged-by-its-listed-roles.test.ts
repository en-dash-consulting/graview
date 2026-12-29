import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { changeBeyondItsMaker, changeSetBy, heldRoles, isOwnersChange } from "../../src/document/index.js";
import type { GraviewDocument } from "../../src/document/schema.js";
import { Store, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { actingAs } from "../../src/permissions/policy.js";
import { holdsOwner } from "../../src/permissions/sight.js";
import { readsPublished } from "../../src/publish.js";
import { isWorkflowOwner, seesWorkflowSetters, triggeredBy, withoutWorkflowSetters, workflowOrigin, workflowSeat, workflowSetterRefusal, workflowsOf } from "../../src/workflows.js";

/*
 * AN OWNER FOUND BY REACH KEEPS THE WORKFLOWS AS THE HOST WRITES THEM, AND
 * EVERY SEAT IS JUDGED BY THE ROLES IT LISTS: a member of an app with no
 * policy, or the role that reaches everything where no owner is named,
 * changes a workflow somebody else set and becomes its setter; a seat's
 * own workflows count as its own whether or not it was shown who set
 * them; who is shown setters is who a change judges an owner; and roles
 * said as anything but a list are no roles.
 */

type Doc = Record<string, unknown>;

const workflow = (title: string, setBy?: Doc, runsAs = "member"): Doc => ({ title, when: [{ every: "day 03:00" }], steps: [{ act: "add-task", args: { title: "x" } }], runsAs, ...(setBy ? { setBy } : {}) });
const BOBS_SETTER = { id: "u:bob", name: "Bob", mark: "aaaa1111bbbb2222", roles: ["member"] };

const kinds = {
  task: { label: "{title}", fields: { title: { type: "string", required: true } } },
  note: { label: "{body}", fields: { body: { type: "string", required: true } } },
};
const acts = { "add-task": { title: "Add a task", creates: "task" } };

/** No policy: every member is the app's owner but for what reaches beyond its members. */
const OPEN: Doc = { format: "graview-document", formatVersion: 2, name: "Open", kinds, acts, workflows: { bobs: workflow("Bob's", BOBS_SETTER) } };
/** A role that may run every act and sees everything, and no owner named. */
const KEPT: Doc = {
  ...OPEN,
  name: "Kept",
  roles: ["admin", "member"],
  policy: { grants: [{ roles: ["admin"], mutations: "*" }, { roles: ["member"], mutations: ["add-task"] }] },
};

const ALICE: Principal = { kind: "human", id: "u:alice", roles: ["member"] };
const ANN: Principal = { kind: "human", id: "u:ann", roles: ["admin"] };

const pathsOf = (out: readonly { readonly path: string }[]) => out.map((one) => one.path);
const changed = (doc: Doc, change: (doc: Doc & { workflows: Record<string, Doc> }) => void): Doc => {
  const out = structuredClone(doc) as Doc & { workflows: Record<string, Doc> };
  change(out);
  return out;
};

describe("an owner found by reach changing a workflow somebody else set", () => {
  for (const [label, doc, seat] of [["a member of an app with no policy", OPEN, ALICE], ["the role that reaches everything, with no owner named", KEPT, ANN]] as const) {
    it(`is taken from ${label}, handed back with who set it as it was told, and the change is the seat's from then on`, () => {
      expect(isOwnersChange(doc, seat)).toBe(true);
      const after = changed(doc, (one) => {
        one.workflows["bobs"]!["title"] = "Bob's, renamed";
      });
      const out = changeSetBy(doc, after, seat);
      expect(pathsOf(out.beyond)).toEqual([]);
      const setBy = (out.document["workflows"] as Record<string, Doc>)["bobs"]!["setBy"] as Doc;
      expect(setBy["id"]).toBe(seat.id);
      expect(setBy["mark"]).not.toBe(BOBS_SETTER.mark);
    });

    it(`is taken from ${label} handed back without who set it`, () => {
      const after = changed(withoutWorkflowSetters(doc), (one) => {
        one.workflows["bobs"]!["title"] = "Bob's, renamed";
      });
      expect(pathsOf(changeBeyondItsMaker(doc, after, seat))).toEqual([]);
    });

    it(`takes who set each workflow from the host alone, from ${label}`, () => {
      const after = changed(doc, (one) => {
        one.workflows["bobs"]!["setBy"] = { ...BOBS_SETTER, id: "u:carol" };
        one.workflows["new"] = workflow("New", { id: "u:dee", roles: ["member"] });
      });
      expect(pathsOf(changeBeyondItsMaker(doc, after, seat))).toEqual(["workflows.bobs", "workflows.new"]);
    });

    it(`takes the roles a workflow was set with from the host alone, from ${label}`, () => {
      const after = changed(doc, (one) => {
        one.workflows["new"] = workflow("New", { id: seat.id, roles: ["owner"] });
      });
      expect(pathsOf(changeBeyondItsMaker(doc, after, seat))).toEqual(["workflows.new"]);
      const asWritten = changed(doc, (one) => {
        one.workflows["new"] = workflow("New", { id: seat.id, mark: "c0ffee", roles: [...(seat.roles ?? [])] });
      });
      expect(pathsOf(changeBeyondItsMaker(doc, asWritten, seat))).toEqual([]);
    });

    it(`takes who set a workflow from the host alone, from ${label} with no id`, () => {
      const nobody: Principal = { kind: "human", roles: [...(seat.roles ?? [])] };
      const after = changed(doc, (one) => {
        one.workflows["new"] = workflow("New", { roles: ["owner"] });
      });
      expect(pathsOf(changeBeyondItsMaker(doc, after, nobody))).toEqual(["workflows.new"]);
    });
  }

  it("takes who set a workflow from the host alone, from a member who is not an owner with no id", () => {
    const named: Doc = { ...KEPT, roles: ["owner", "admin", "member"], policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["admin"], mutations: "*" }, { roles: ["member"], mutations: ["add-task"] }] } };
    const nobody: Principal = { kind: "human", roles: ["admin"] };
    expect(isOwnersChange(named, nobody)).toBe(false);
    const after = changed(named, (one) => {
      one.workflows["new"] = workflow("New", { roles: ["owner"] }, "admin");
    });
    expect(pathsOf(changeBeyondItsMaker(named, after, nobody))).toContain("workflows.new");
  });
});

describe("an owner found by reach changing what reaches beyond the members", () => {
  it("keeps the app's modules, settings and devices the named owner's, by design", () => {
    for (const key of ["modules", "settings", "devices"]) {
      const after = { ...OPEN, [key]: key === "devices" ? [] : {} };
      expect(pathsOf(changeBeyondItsMaker(OPEN, after, ALICE)), key).toContain(key);
    }
  });
});

describe("a seat's own workflow, where the app names its owner", () => {
  /** The owner named; the admin may run every act and sees everything, so the admin's own workflow run as admin reaches nothing short of everything. */
  const NAMED: Doc = {
    format: "graview-document",
    formatVersion: 2,
    name: "Named",
    kinds,
    acts: { ...acts, "add-note": { title: "Add a note", creates: "note" } },
    roles: ["owner", "admin", "member"],
    policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["admin"], mutations: "*" }, { roles: ["member"], mutations: ["add-note"] }] },
    workflows: { mine: workflow("Mine", { id: "u:ann", mark: "abcd", roles: ["admin"] }, "admin") },
  };
  const addField = (doc: Doc) =>
    changed(doc, (one) => {
      (one["kinds"] as Record<string, Doc>)["task"]!["fields"] = { ...((one["kinds"] as Record<string, Doc>)["task"]!["fields"] as Doc), due: { type: "date" } };
    });

  it("is the seat's own handed back with who set it", () => {
    expect(isOwnersChange(NAMED, ANN)).toBe(false);
    expect(pathsOf(changeBeyondItsMaker(NAMED, addField(NAMED), ANN))).toEqual([]);
  });

  it("is the seat's own handed back as the seat was shown it, without who set it", () => {
    expect(pathsOf(changeBeyondItsMaker(NAMED, addField(withoutWorkflowSetters(NAMED)), ANN))).toEqual([]);
  });

  it("is still somebody else's where somebody else set it, said or not", () => {
    const others = changed(NAMED, (one) => {
      one.workflows["mine"]!["setBy"] = { id: "u:ola", mark: "beef", roles: ["admin"] };
    });
    expect(pathsOf(changeBeyondItsMaker(others, addField(others), ANN))).toContain("kinds.task");
    expect(pathsOf(changeBeyondItsMaker(others, addField(withoutWorkflowSetters(others)), ANN))).toContain("kinds.task");
  });
});

describe("who is shown who set each workflow", () => {
  const policy = (sees?: readonly Doc[]): Doc => ({
    ...OPEN,
    roles: ["admin", "member"],
    policy: { grants: [{ roles: ["admin"], mutations: "*" }, { roles: ["member"], mutations: ["add-task"] }], ...(sees ? { sees } : {}) },
  });

  it("is a role that runs every act and sees every kind whole, where no owner is named, as a change judges it", () => {
    for (const doc of [policy(), policy([{ roles: "*", kinds: ["task", "note"] }])]) {
      expect(isOwnersChange(doc, ANN)).toBe(true);
      expect(seesWorkflowSetters(ANN, doc)).toBe(true);
    }
  });

  it("is nobody but the host's system without a declaration to judge by", () => {
    expect(seesWorkflowSetters(ALICE, undefined)).toBe(false);
    expect(seesWorkflowSetters({ kind: "system", id: "host" }, undefined)).toBe(true);
  });

  it("is not a role that runs every act but is kept from a kind, as a change judges it", () => {
    const doc = policy([{ roles: "*", kinds: ["task"] }]);
    expect(isOwnersChange(doc, ANN)).toBe(false);
    expect(seesWorkflowSetters(ANN, doc)).toBe(false);
  });
});

describe("roles said as anything but a list of names", () => {
  const said = (roles: unknown): Principal => ({ kind: "human", id: "u:said", roles: roles as string[] });

  it("are no roles to a seat acting as itself", () => {
    expect(actingAs(said("co-owner")).roles).toEqual([]);
    expect(heldRoles(said("co-owner"))).toEqual([]);
    expect(heldRoles(said(["owner", 7]))).toEqual(["owner"]);
    expect(actingAs(said(["member"])).roles).toEqual(["member"]);
  });

  it("are read as none wherever an owner is read", () => {
    for (const roles of ["co-owner", "owner"]) {
      const seat = said(roles);
      expect(holdsOwner(seat), roles).toBe(false);
      expect(isWorkflowOwner(seat, ["owner"]), roles).toBe(false);
      expect(seesWorkflowSetters(seat, KEPT), roles).toBe(false);
      expect(isOwnersChange({ ...KEPT, roles: ["owner", "admin", "member"] }, seat), roles).toBe(false);
      expect(workflowSetterRefusal({ title: "W", runsAs: "owner" }, seat, ["owner"]), roles).toBeDefined();
    }
  });

  it("are read as none by a reader's check, never thrown on", () => {
    const publishing = { mode: "on-publish", working: ["editor"] } as never;
    expect(readsPublished(publishing, said("editor"))).toBe(true);
    expect(readsPublished(publishing, said(["editor"]))).toBe(false);
  });
});

describe("the seat a workflow's run acts as", () => {
  const doc = { ...KEPT, workflows: { bobs: { ...workflow("Bob's", BOBS_SETTER), when: [{ made: "task" }] } } } as unknown as GraviewDocument;
  const compiled = compileDocument(doc);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app as GraviewApp<AnySchema>;
  const store = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
  const resolved = workflowsOf(app).find((one) => one.name === "bobs")!;

  it("is the same seat whose changes start it, so a change its own run made never starts it again", () => {
    const seat = workflowSeat(resolved, BOBS_SETTER);
    expect(seat.id).toBe(`workflow:bobs~${BOBS_SETTER.mark}`);
    const s = store();
    const own = s.applyAll([{ name: "add-task", args: { title: "Made by its run" } }], { author: seat as never }).ops;
    expect(triggeredBy(resolved, { ops: own }, s)).toEqual([]);
    const someone = s.applyAll([{ name: "add-task", args: { title: "Made by a person" } }], { author: ALICE as never }).ops;
    expect(triggeredBy(resolved, { ops: someone }, s)).toHaveLength(1);
  });

  it("is read back from a change written before marks, whatever the setter's id held", () => {
    const s = store();
    const ops = s.applyAll([{ name: "add-task", args: { title: "Before marks" } }], { author: { kind: "agent", id: "workflow:bobs~user:acct:42", name: "Bob's", automated: true, roles: ["member"] } as never }).ops;
    expect(workflowOrigin(ops[0]!)).toEqual({ workflow: "bobs" });
    expect(workflowOrigin({ ...ops[0]!, author: { kind: "agent", id: `workflow:bobs~${BOBS_SETTER.mark}` } } as never)).toEqual({ workflow: "bobs" });
  });
});
