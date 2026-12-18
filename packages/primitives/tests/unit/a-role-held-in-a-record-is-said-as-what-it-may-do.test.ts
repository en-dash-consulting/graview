import { Store, type AnySchema, type GraviewApp, type Policy, type Principal } from "@graview/core";
import { compileDocumentWithoutCheck } from "@graview/core/document";
import { composeAppChange } from "@graview/core/compose";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { InlineEnv } from "../../src/inline-ai-env.js";
import { buildReach } from "../../src/lens/reach.js";
import { planFor, type AppPlan } from "../../src/quick-ask-plan.js";

/**
 * WHAT A ROLE MAY DO IS SAID AS THE STORE JUDGES IT (Graview HQ
 * feature:f-held-in-everywhere-it-is-judged). The grid of who may do what
 * marks an act a role may run where it holds a role in the record, apart
 * from one it may run anywhere and one it may not; and the quick ask names,
 * as whoever may change the app, only a role granted every act on every
 * kind, never one whose every act is held to its own end of a link.
 */
describe("the grid of who may do what", () => {
  const policy: Policy = {
    roles: ["lead", "member", "guest"],
    grants: [
      { roles: ["lead"], mutations: ["rename-doc"] },
      { roles: ["member"], mutations: ["rename-doc"], heldIn: { through: "inTeam", as: ["editor"] } },
    ],
    memberships: [{ kind: "member", of: "team", person: "who", role: "role" }],
  };
  const reach = buildReach(policy, [{ name: "rename-doc", subject: { kinds: ["doc"] } }], policy.roles!);
  const mark = (role: string) => reach.cells.find((cell) => cell.role === role)?.may;

  it("marks an act a role may run only where it holds a role in the record", () => {
    expect(mark("lead")).toBe("yes");
    expect(mark("member")).toBe("held");
    expect(mark("guest")).toBe("no");
  });
});

describe("who the quick ask says may change the app", () => {
  const tasks = JSON.parse(readFileSync(new URL("../../../core/tests/document/fixtures/tasks.gdd.json", import.meta.url), "utf8"));
  const lean = { ...tasks, kinds: { task: { ...tasks.kinds.task, edges: {} } }, acts: { "add-task": tasks.acts["add-task"], "set-status": tasks.acts["set-status"] }, policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner", "viewer"], kinds: ["task"] }] } };
  const compiled = compileDocumentWithoutCheck(lean);
  if (!compiled.ok) throw new Error("the lean tasks did not compile");
  const app = compiled.app as GraviewApp<AnySchema>;
  // Declared in code: a document refuses a grant of every act held to its own end.
  const policy: Policy = { ...app.policy!, grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*", ownEnd: true }] };
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], policy, snapshot: { nodes: [{ id: "t1", kind: "task", label: "Write the brief", status: "todo" }] as never, edges: [] } } as never);
  const env = (principal: Principal): InlineEnv => ({ store, principal, app, ai: { name: "fake" }, places: [], selection: [] }) as unknown as InlineEnv;
  const missing = { said: "Tasks have no one to assign them to.", need: { link: { on: "task", called: "assigned to", to: "person" } }, who: "Nick" };

  it("names an owner, and never a role whose every act is held to its own end", async () => {
    const plan = (await planFor(env({ kind: "human", id: "v1", roles: ["viewer"] }), { said: "assign these to nick", missing, members: ["t1"], host: true, compose: composeAppChange })) as AppPlan;
    expect(plan.whoMay).toBe("an owner");
  });
});
