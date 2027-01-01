import { type AnySchema, type Principal, type Store } from "@graview/core";
import { countedSeen, countSeen, readSeen, seenCountSaid } from "@graview/core/count";
import { answerInApp } from "@graview/hub/runtime/in-app";
import { describe, expect, it } from "vitest";
import { largeApp, seats, storesAt } from "./large-apps/oracle.js";

/*
 * A COUNT SAYS WHAT A SEAT SEES (Graview HQ feature:f-sighted-count;
 * docs/larger-apps.md, D3, D5, D8 and section 7, item 7).
 *
 * `countSeen` answers how many records of a kind a seat sees, whether that
 * is exact, and as of which seq, led by the seat's sight and kept to a
 * budget. Asked of the large-app suite's app, whose seats hold every shape
 * of sight: a role that sees a kind whole, `own`, `via` a relation, `where`
 * on a field, a union, `follows`, `reachedFrom`, field sight, and an agent
 * acting for a person.
 */
const app = largeApp();
const stores = storesAt(400, app);
const live = stores.live;
const who = seats();
const KINDS = live.schema.kinds as readonly string[];

type Rec = { readonly id: string; readonly kind: string } & Readonly<Record<string, unknown>>;
/** What the seat is served of a kind, read whole: what every count is held to. */
const served = (seat: Principal, kind: string): readonly Rec[] => live.seenBy(seat).graph.nodesOfKind(kind as never) as unknown as readonly Rec[];

describe("a count says what a seat sees", () => {
  it("counts exactly what each seat of each sight variant is served, kind by kind, as of the store's seq", () => {
    for (const [name, seat] of Object.entries(who)) {
      for (const kind of KINDS) {
        expect(countSeen(live, seat, { kind }), `${name}, ${kind}`).toEqual({ count: served(seat, kind).length, exact: true, asOf: live.servedSeq });
      }
    }
  });

  it("keeps from every seat but the admin some records the whole graph holds, so a count that skipped sight would differ", () => {
    for (const name of ["staffA", "staffB", "agentA", "guest", "reader"]) {
      const seat = who[name]!;
      const fewer = KINDS.filter((kind) => countSeen(live, seat, { kind }).count < live.graph.count(kind));
      expect(fewer.length, name).toBeGreaterThan(0);
    }
  });

  it("counts a filter on the records as the seat is served them", () => {
    for (const [name, seat] of Object.entries(who)) {
      for (const [kind, where] of [["task", { status: "todo" }], ["task", { status: ["todo", "doing"] }], ["project", { published: true }], ["team", { region: "north" }]] as const) {
        const expected = served(seat, kind).filter((node) => ([] as unknown[]).concat(Object.values(where)[0]).includes(node[Object.keys(where)[0]!])).length;
        expect(countSeen(live, seat, { kind, where }).count, `${name}, ${kind} ${JSON.stringify(where)}`).toBe(expected);
      }
    }
  });

  it("matches nothing by a field kept from the seat, though the records hold it", () => {
    const withEmail = (live.graph.nodesOfKind("member" as never) as unknown as Rec[]).find((node) => typeof node["email"] === "string")!;
    const where = { email: withEmail["email"] };
    expect(countSeen(live, who["admin"]!, { kind: "member", where }).count).toBeGreaterThan(0);
    // Staff see every member but not their email.
    expect(countSeen(live, who["staffA"]!, { kind: "member" }).count).toBe(live.graph.count("member"));
    expect(countSeen(live, who["staffA"]!, { kind: "member", where }).count).toBe(0);
  });

  it("counts what a relation joins to a record the seat sees, and nothing around one it does not", () => {
    for (const [name, seat] of Object.entries(who)) {
      const view = live.seenBy(seat).graph;
      for (const project of live.graph.nodesOfKind("project" as never).slice(0, 6)) {
        const answer = countSeen(live, seat, { kind: "task", linkedTo: { id: project.id, relation: "partOf", direction: "in" } });
        const expected = view.getNode(project.id) ? view.in(project.id, "partOf" as never).filter((node) => node.kind === "task").length : 0;
        expect(answer, `${name} around ${project.id}`).toEqual({ count: expected, exact: true, asOf: live.servedSeq });
      }
    }
    const hidden = live.graph.nodesOfKind("project" as never).find((project) => !live.seenBy(who["reader"]!).graph.getNode(project.id))!;
    expect(live.graph.in(hidden.id, "partOf").length).toBeGreaterThan(0);
    expect(countSeen(live, who["reader"]!, { kind: "task", linkedTo: { id: hidden.id, relation: "partOf" } }).count).toBe(0);
  });

  it("says a count cut at its budget is not exact, and counts no more than the seat sees", () => {
    const staff = who["staffA"]!;
    const whole = served(staff, "task").length;
    expect(whole).toBeGreaterThan(3);
    for (const budget of [0, 1, 5, 40]) {
      const cut = countSeen(live, staff, { kind: "task" }, { budget });
      expect(cut.exact, `budget ${budget}`).toBe(false);
      expect(cut.count).toBeLessThanOrEqual(Math.min(budget, whole));
    }
    // A budget the read fits inside answers exactly.
    expect(countSeen(live, staff, { kind: "task" }, { budget: live.graph.count("task") })).toEqual({ count: whole, exact: true, asOf: live.servedSeq });
    expect(seenCountSaid(countSeen(live, staff, { kind: "task" }, { budget: 5 }))).toMatch(/^at least \d+$/);
    expect(seenCountSaid({ count: 2000, exact: true })).toBe("2,000");
    // As a page says a kind's count: its noun, and "at least" where it was cut.
    expect(countedSeen(live.schema, "task", { count: 2000, exact: false })).toBe("at least 2,000 tasks");
    expect(countedSeen(live.schema, "task", { count: 1, exact: true })).toBe("1 task");
  });

  it("leads with the sight: a kind seen whole is counted from its own count, a via sight from the seat's own links", () => {
    // The admin sees every task: counted, nothing read.
    expect(countSeen(live, who["admin"]!, { kind: "task" }, { budget: 0 })).toEqual({ count: live.graph.count("task"), exact: true, asOf: live.servedSeq });
    // The guest sees its passes by `via: holder`: read from its own record's links, not from every pass.
    const guest = who["guest"]!;
    const links = live.graph.in(guest.id!, "holder").length + live.graph.out(guest.id!, "holder").length;
    expect(links).toBeGreaterThan(0);
    expect(links).toBeLessThan(live.graph.count("pass"));
    expect(countSeen(live, guest, { kind: "pass" }, { budget: links })).toEqual({ count: served(guest, "pass").length, exact: true, asOf: live.servedSeq });
  });

  it("hands back the first records it read, each as the seat is served it", () => {
    const staff = who["staffA"]!;
    const read = readSeen<Rec>(live, staff, { kind: "member" }, { limit: 3 });
    expect(read.records).toHaveLength(3);
    for (const record of read.records) expect(record).not.toHaveProperty("email");
  });

  it("counts through a seat's view as through the store, and moves its seq with the log", () => {
    const store = storesAt(400, app).live as Store<AnySchema>;
    const staff = who["staffA"]!;
    const before = countSeen(store, staff, { kind: "task" });
    expect(countSeen(store.seenBy(staff), staff, { kind: "task" })).toEqual(before);
    store.apply({ name: "add-task", args: { title: "Mend the copper lantern", status: "todo" } }, { author: staff });
    const after = countSeen(store, staff, { kind: "task" });
    expect(after).toEqual({ count: before.count + 1, exact: true, asOf: store.servedSeq });
    expect(after.asOf).toBeGreaterThan(before.asOf);
  });

  it("has the hub's facts count as the seat sees, and say a count cut at its budget is at least its number", () => {
    const staff = who["staffA"]!;
    const whole = answerInApp(live, app, staff, { q: "facts", budget: {} }, { now: () => 0 });
    expect(whole.atLeast).toBeUndefined();
    for (const kind of whole.seen) expect(whole.counts[kind], kind).toBe(served(staff, kind).length);
    const cut = answerInApp(live, app, staff, { q: "facts", budget: {} }, { now: () => 0, countBudget: 5 });
    expect(cut.atLeast).toContain("task");
    expect(cut.counts["task"]).toBeLessThanOrEqual(5);
    expect(cut.more?.said).toMatch(/^Stopped short at its count's budget: .*\btask\b.* counted to their budget \(at least the number given/);
    // Never more than the seat is served, whatever the budget.
    for (const kind of cut.seen) expect(cut.counts[kind]!, kind).toBeLessThanOrEqual(served(staff, kind).length);
  });
});
