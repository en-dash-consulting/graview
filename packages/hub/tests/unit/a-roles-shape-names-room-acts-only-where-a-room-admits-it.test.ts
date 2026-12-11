import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { answerInApp } from "../../src/runtime/in-app.js";
import { shapeOf, shapeSeenBy } from "../../src/runtime/shape.js";

/*
 * A ROLE'S SHAPE NAMES ROOM ACTS ONLY WHERE A ROOM ADMITS IT (Graview HQ
 * feature:f-acts-listed-only-where-a-seat-may-run-them): the per-role table
 * a kept shape carries (`sights`) listed `post-message`, `edit-message` and
 * `remove-message` to every role a grant gave them, so a seat no room
 * admits was told it could post. It names them to a role a room is open to,
 * and to no other — counting the rooms the host adds (`talk`), where the
 * host says it adds them, since those are rooms the live store admits.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({
  name: "household",
  schema: createSchema([task, ...installation.kinds]),
  mutations: [...installation.mutations] as never,
  policy: installation.withPolicy({ grants: [{ roles: ["keeper", "member"], mutations: "*" }] }),
  rooms: { keepers: { title: "Keepers", read: ["keeper"] } },
}) as GraviewApp<AnySchema>;
const shape = shapeOf(app);

const member: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const keeper: Principal = { kind: "human", id: "user:nora", roles: ["keeper"] };
const roomActs: readonly string[] = ["post-message", "edit-message", "remove-message"];

describe("a kept shape's table of what each role may run", () => {
  it("names post-message to a role a room admits", () => {
    expect(shape.sights?.roles["keeper"]?.acts).toContain("post-message");
    expect(shapeSeenBy(shape, keeper).acts.map((act) => act.name)).toContain("post-message");
  });

  it("names no room act to a role no room admits, and still names its other acts", () => {
    const acts = shape.sights?.roles["member"]?.acts ?? [];
    for (const act of roomActs) expect(acts).not.toContain(act);
    expect(acts).toContain("invite");
    expect(shapeSeenBy(shape, member).acts.map((act) => act.name).filter((name) => roomActs.includes(name))).toEqual([]);
  });

  it("names no room act to a seat with no role", () => {
    for (const act of roomActs) expect(shape.sights?.none.acts ?? []).not.toContain(act);
  });
});

describe("a kept shape of an app its host adds rooms to", () => {
  it("names post-message to a role only the host's rooms admit, where the host says its talk", () => {
    expect(shapeOf(app, { talk: true }).sights?.roles["member"]?.acts).toContain("post-message");
  });

  it("lets route offer post-message to that role over a store opened with the host's rooms", () => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, talk: true });
    const budget = { ms: 60_000, records: 10_000 };
    expect(answerInApp(store, app, member, { q: "route", said: "post a message", most: 3, budget }).alone.act?.name).toBe("post-message");
  });
});
