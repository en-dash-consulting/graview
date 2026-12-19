import { bindSchema, createSchema, defineNode, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { checkApp } from "@graview/core/check";
import { createViews } from "@graview/react";
import { describe, expect, it } from "vitest";
import { runWorkerViewHeadless } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import { frameViewCheck } from "../../src/frame-check.js";
import { registerWorkerView } from "../../src/host/worker-react.js";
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

describe("the view check, where some records are read only by some members", () => {
  const form = `graview.onProps(() => graview.render(graview.html\`<fieldset><input type="range" name="size" min="3" max="4"><button data-act="resize">Resize</button></fieldset><section data-slide="The plan">One</section><section data-slide="intro">Two</section>\`));`;
  const { defineMutation } = bindSchema(createSchema([task] as never) as AnySchema);
  const resize = defineMutation("resize", { title: "Resize", input: z.object({ size: z.number().int().min(0).max(10) }), apply() {} } as never);
  const check = async (policy: Policy) => {
    const store = new Store<AnySchema>({ schema: createSchema([task] as never) as AnySchema, mutations: [resize] as never, policy, snapshot: { nodes: [], edges: [] } as never });
    const result = await runWorkerViewHeadless({ store, principal: crew, manifest: { ...manifest, present: true, slides: ["intro"], acts: ["resize"] }, source: form, run: nodeIsolate() });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    return result.description.problems;
  };

  it("says a slider drawn over another range than its act declares, and a slide its manifest does not name", async () => {
    const problems = await check(some);
    expect(problems.find((one) => one.key === "view-bounds:sweeper:size")?.says).toMatch(/min 3, max 4.*min 0, max 10, step 1/);
    expect(problems.find((one) => one.key === "view-slides:sweeper")?.says).toMatch(/"The plan" go by names/);
  });

  it("says neither where everybody sees everything", async () => {
    expect((await check(everybody)).filter((one) => /^view-(bounds|slides)/.test(one.key ?? ""))).toEqual([]);
  });
});

describe("a frame view's page, checked", () => {
  const page = "<script type=module>const guest = connectGuest(); button.onclick = () => guest.act('finish', {});</script>";
  it("says its acts are confirmed by the person where some records are read only by some members, and nothing elsewhere", () => {
    const codes = (policy: Policy, source?: string) => frameViewCheck({ name: "sheet", attach: "task", cardinality: "many" } as never, storeOf(policy), undefined, source).warnings.map((one) => one.code);
    expect(codes(some, page)).toEqual(["frame-acts-confirmed"]);
    expect(codes(some, "<p>No acts</p>")).toEqual([]);
    expect(codes(everybody, page)).toEqual([]);
  });
});

describe("graview check, of a pictures module", () => {
  const check = (policy: Policy) => {
    const schema = createSchema([task] as never) as AnySchema;
    const views = registerWorkerView(createViews(schema) as never, { manifest, worker: { source: clicks } });
    return checkApp({ name: "Chores", schema, mutations: [], policy, views } as never).findings.filter((one) => one.code === "view-acts-from-code");
  };
  it("names the script view that needs a press", () => {
    expect(check(some).map((one) => one.where)).toEqual(["views.sweeper"]);
    expect(check(everybody)).toEqual([]);
  });
});
