import { createSchema, defineNode, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { runWorkerViewHeadless } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import type { WorkerViewManifest } from "../../src/host/views.js";

/*
 * THE VIEW CHECK SAYS A VIEW ACTING FROM ITS CODE WHERE SOME RECORDS ARE
 * KEPT (Graview HQ feature:f-sights-sharp-edges). Once an app has a sight
 * that keeps some records from some members, a view's act from its own
 * code (`graview.act` in a click handler) is refused unless a person
 * pressed it, so a view that worked before does nothing. `graview view
 * check` says so among its problems, with a key of the view, and says
 * nothing where everybody sees everything.
 */
const task = defineNode("task", { fields: z.object({ title: z.string(), done: z.optional(z.boolean()) }) });
const storeOf = (policy: Policy) =>
  new Store<AnySchema>({
    schema: createSchema([task] as never) as AnySchema,
    mutations: [],
    policy,
    snapshot: { nodes: [{ id: "task:a", kind: "task", title: "Sweep" }], edges: [] } as never,
  });
const everybody: Policy = { grants: [{ roles: "*", mutations: "*" }] };
const some: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["crew"], kinds: ["task"] }] };
const crew: Principal = { kind: "human", id: "u:crew", roles: ["crew"] };
const manifest: WorkerViewManifest = { name: "sweeper", title: "Sweeper", attach: "task", cardinality: "many" };
const clicks = `graview.onProps((props) => graview.render(graview.html\`<p>\${props.nodes.length} to do</p>\`));
graview.on?.("never", () => graview.act("finish", { id: "task:a" }));`;
const presses = `graview.onProps((props) => graview.render(graview.html\`<p>\${props.nodes.length} to do</p>\`));`;

const problemsOf = async (policy: Policy, source: string) => {
  const result = await runWorkerViewHeadless({ store: storeOf(policy), principal: crew, manifest, source, run: nodeIsolate() });
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.description.problems;
};

describe("the view check, of a view that asks for acts from its code", () => {
  it("says the host refuses them unless pressed, where some members may not see some records", async () => {
    const problems = await problemsOf(some, clicks);
    expect(problems).toContainEqual(expect.objectContaining({ at: "acts", key: "view-acts-from-code:sweeper" }));
    expect(problems.find((one) => one.key === "view-acts-from-code:sweeper")?.says).toMatch(/refuses each of them unless a person pressed it\. Bind each act to a button instead: data-act=/);
  });

  it("says nothing of it where everybody sees everything, nor of a view that asks for none", async () => {
    expect((await problemsOf(everybody, clicks)).some((one) => one.key?.startsWith("view-acts-from-code"))).toBe(false);
    expect((await problemsOf(some, presses)).some((one) => one.key?.startsWith("view-acts-from-code"))).toBe(false);
  });
});
