import { z } from "zod";
import { describe, expect, it } from "vitest";
import { checkApp } from "../../src/check.js";
import { compileDocumentWithoutCheck } from "../../src/document/index.js";
import { createSchema, defineMutation, defineNode, nodeRef, Store, type AnySchema, type Principal } from "../../src/index.js";
import { rolesHeld } from "../../src/seat.js";
import { ADA, STAFF, workspaces, WORKSPACES } from "../support/workspaces.js";

/**
 * A ROLE HELD IN A RECORD IS HONORED WHEREVER A GRANT IS JUDGED (Graview HQ
 * feature:f-held-in-everywhere-it-is-judged). Where a grant held in a
 * record lets a role edit a kind, `graview check` does not say nobody can
 * edit its fields; an act that carries a value to linked records runs where
 * the seat holds the role each of them asks; and the roles a host reads of
 * a seat are told only of a record the seat sees.
 */
describe("a role held in a record, in the checker's words", () => {
  it("does not say a field nobody can change when a grant held in a record lets a role edit it", () => {
    const document = structuredClone(WORKSPACES) as unknown as { acts?: Record<string, unknown>; policy: { grants: unknown[] } };
    document.acts = { "add-app": { title: "Add an app", creates: "app" } };
    document.policy.grants = [{ roles: ["person"], mutations: ["edit-app"], kinds: ["app"], heldIn: { as: ["owner", "editor"] } }];
    // Compiled without the check, which refuses an act no role may run: here only the edit's grant reaches the kind.
    const compiled = compileDocumentWithoutCheck(document);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const unwritten = checkApp(compiled.app).findings.filter((finding) => finding.code === "field-without-writer" && finding.where.includes('"app"'));
    expect(unwritten).toEqual([]);
  });
});

describe("an act that carries a value to linked records", () => {
  const PERSON = defineNode("person", { fields: z.object({ name: z.string() }), people: true });
  const TEAM = defineNode("team", { fields: z.object({ name: z.string() }) });
  const MEMBER = defineNode("member", { fields: z.object({ name: z.string(), role: z.string().optional() }), edges: { team: { to: ["team"], cardinality: "one" }, who: { to: ["person"], cardinality: "one" } } });
  const TASK = defineNode("task", { fields: z.object({ title: z.string() }), edges: { inTeam: { to: ["team"], cardinality: "one" } } });
  const DOC = defineNode("doc", { fields: z.object({ title: z.string() }), edges: { inTeam: { to: ["team"], cardinality: "one" }, tasks: { to: ["task"], cardinality: "many" } } });
  const schema = createSchema([PERSON, TEAM, MEMBER, TASK, DOC]) as unknown as AnySchema;
  // A task's every field is its retitle's, so no edit of it is derived: the linked change is judged by the act that writes it.
  const RETITLE_TASK = defineMutation("retitle-task", { input: z.object({ task: nodeRef(["task"]), title: z.string() }), subject: { kinds: ["task"], arg: "task" }, writes: ["title"], apply(ctx, args) { ctx.patchNode(args.task, { title: args.title } as never); } });
  const RENAME_DOC = defineMutation("rename-doc", {
    input: z.object({ doc: nodeRef(["doc"]), title: z.string() }),
    subject: { kinds: ["doc"], arg: "doc" },
    writes: ["title"],
    writesLinked: { tasks: ["title"] },
    apply(ctx, args) {
      ctx.patchNode(args.doc, { title: args.title } as never);
      for (const task of ctx.graph.out(args.doc, "tasks")) ctx.patchNode(task.id, { title: args.title } as never);
    },
  });
  const ADA_HERE: Principal = { kind: "human", id: "person:ada", roles: ["user"] };
  const store = (taskTeam: string) =>
    new Store<AnySchema>({
      schema,
      mutations: [RETITLE_TASK, RENAME_DOC] as never,
      policy: {
        grants: [
          { roles: ["user"], mutations: ["rename-doc"], heldIn: { through: "inTeam", as: ["lead"] } },
          { roles: ["user"], mutations: ["retitle-task"], heldIn: { through: "inTeam", as: ["lead"] } },
        ],
        memberships: [{ kind: "member", of: "team", person: "who", role: "role" }],
      },
      snapshot: {
        nodes: [
          { id: "person:ada", kind: "person", name: "Ada" },
          { id: "team:north", kind: "team", name: "North" },
          { id: "team:south", kind: "team", name: "South" },
          { id: "member:ada", kind: "member", name: "Ada in North", role: "lead" },
          { id: "doc:plan", kind: "doc", title: "Plan" },
          { id: "task:one", kind: "task", title: "Plan" },
        ],
        edges: [
          { from: "member:ada", kind: "team", to: "team:north" },
          { from: "member:ada", kind: "who", to: "person:ada" },
          { from: "doc:plan", kind: "inTeam", to: "team:north" },
          { from: "doc:plan", kind: "tasks", to: "task:one" },
          { from: "task:one", kind: "inTeam", to: taskTeam },
        ],
      } as never,
    });
  const rename = { name: "rename-doc", args: { doc: "doc:plan", title: "Plan B" } };

  it("runs where the seat holds the role every linked record asks", () => {
    const here = store("team:north");
    expect(here.permits(rename, ADA_HERE).ok).toBe(true);
    here.apply(rename, { author: ADA_HERE });
    expect((here.graph.getNode("task:one") as { title?: string }).title).toBe("Plan B");
  });

  it("is refused where a linked record asks a role the seat does not hold there, naming it", () => {
    const refused = store("team:south").permits(rename, ADA_HERE);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.refusal.message).toContain("not yours to change");
  });
});

describe("the roles a host reads of a seat", () => {
  it("are told only of a record the seat sees", () => {
    const store = workspaces();
    expect(rolesHeld(store, ADA, "app:south")).toEqual(["viewer"]);
    // South's app set aside: only its owners see it, and she only views it.
    store.apply({ name: "edit-app", args: { id: "app:south", status: "archived" } }, { author: STAFF });
    expect(store.seenBy(ADA).graph.getNode("app:south")).toBeUndefined();
    expect(rolesHeld(store, ADA, "app:south")).toEqual([]);
    expect(rolesHeld(store, ADA, "app:north-old")).toEqual(["owner"]);
  });
});
