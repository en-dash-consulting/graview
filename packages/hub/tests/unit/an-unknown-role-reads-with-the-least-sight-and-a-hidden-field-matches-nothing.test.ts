import type { Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { findEverywhere } from "../../src/runtime/find.js";
import { answerInApp } from "../../src/runtime/in-app.js";
import { shapeOf, shapeRead, shapeSeenBy } from "../../src/runtime/shape.js";
import type { AppQuestion, QueryCondition } from "../../src/runtime/types.js";
import { held, host, seatOf } from "../support/universe.js";

/*
 * TWO CLAIMS GRAVIEW CLOUD HOLDS THE UNIVERSE TO when its route reads the
 * runtime (Graview HQ brief b-cloud-2026-12-01-universehost-departures):
 *
 *  1. A seat may carry roles the app does not declare (a host's own). A role
 *     the kept sight table does not know grants nothing: the seat reads with
 *     what the app grants everyone, and a known role beside it reads exactly
 *     as that role alone.
 *  2. A condition on a field the seat may not see is a condition on a field
 *     that is not there: it matches nothing, and every answer to it — hits,
 *     counts, summaries, `more`, the sentence — is the answer to the same
 *     condition on a field no kind has.
 */

const staffApp = {
  format: "graview-document",
  formatVersion: 1,
  name: "Staff",
  kinds: {
    person: {
      noun: "person",
      plural: "people",
      label: "{name}",
      fields: { name: { type: "string", required: true }, salary: { type: "number" }, team: { type: "enum", options: ["red", "blue"] }, note: { type: "text" } },
      edges: { mentor: { to: ["person"], cardinality: "one" } },
    },
    team: { noun: "team", plural: "teams", label: "{title}", fields: { title: { type: "string", required: true } } },
    payslip: { noun: "payslip", plural: "payslips", label: "{title}", fields: { title: { type: "string", required: true }, amount: { type: "number" } } },
  },
  acts: { "add-person": { title: "Add a person", creates: "person" }, "add-team": { title: "Add a team", creates: "team" }, "add-payslip": { title: "Add a payslip", creates: "payslip" } },
  roles: ["manager", "staff"],
  policy: {
    grants: [
      { roles: ["manager"], mutations: "*" },
      { roles: ["staff"], mutations: ["add-team"] },
    ],
    sees: [
      { roles: ["manager"], kinds: ["person", "team", "payslip"] },
      { roles: ["staff"], kinds: ["person"], hide: ["salary"] },
      { roles: "*", kinds: ["team"] },
    ],
  },
};

/** The world, with the salaries set one way or another. */
const world = (ann: number, bea: number) =>
  held("@acme/staff", staffApp, {
    nodes: [
      { id: "person:ann", kind: "person", name: "Ann", salary: ann, team: "red", note: "leads the red team" },
      { id: "person:bea", kind: "person", name: "Bea", salary: bea, team: "blue", note: "joined in spring" },
      { id: "person:cal", kind: "person", name: "Cal", team: "red" },
      { id: "team:red", kind: "team", title: "Red" },
      { id: "payslip:one", kind: "payslip", title: "March", amount: ann },
    ],
    edges: [{ kind: "mentor", from: "person:bea", to: "person:ann" }],
  });

const budget = { ms: 60_000, records: 10_000 };
const seat = (...roles: string[]): Principal => ({ kind: "human", id: "person:pat", roles });

/** Every question the universe asks an app, aimed at both what everyone sees and what a role keeps. */
const QUESTIONS: readonly AppQuestion[] = [
  { q: "facts", budget },
  ...["Ann", "Red", "March", "red"].map((words): AppQuestion => ({ q: "find", words, conditions: [], limit: 25, budget })),
  { q: "find", words: "", conditions: [{ key: "team", value: "red" }], limit: 25, budget },
  { q: "find", words: "", conditions: [{ key: "salary", op: ">", value: "10" }], limit: 25, budget },
  { q: "route", said: "add a team called Blue", most: 3, budget },
  { q: "route", said: "change Ann's salary", most: 3, budget },
  { q: "may-run", asks: [{ act: "add-person" }, { act: "add-team" }, { act: "add-payslip" }], budget },
  { q: "cloud", most: 50, budget },
  { q: "linked", address: "@acme/staff", ref: { kind: "person", id: "person:ann" }, budget },
  { q: "linked", address: "@acme/staff", search: { kinds: ["person", "team", "payslip"], query: "", limit: 10 }, budget },
];

const one = world(120, 80);
const answer = (who: Principal, question: AppQuestion) => JSON.stringify(answerInApp(one.store, one.app, who, question, { today: "2026-11-30", now: () => 0 }));

describe("a role the app does not declare reads with the least sight", () => {
  const kept = shapeOf(one.app);

  it("trims the kept shape for an unknown role to what the app grants everyone, never more", () => {
    const none = shapeSeenBy(kept, seat());
    expect(none.kinds.map((kind) => kind.kind)).toEqual(["team"]);
    for (const roles of [["auditor"], ["owner", "admin"], ["*"], ["constructor"], ["__proto__"], ["toString", "hasOwnProperty"]]) {
      expect(shapeSeenBy(kept, seat(...roles)), roles.join(",")).toEqual(none);
      // As a host keeps it and reads it back.
      expect(shapeSeenBy(shapeRead(JSON.stringify(kept))!, seat(...roles)), roles.join(",")).toEqual(none);
    }
    expect(shapeSeenBy(kept, { kind: "human", id: "person:pat" })).toEqual(none);
  });

  it("trims a known role beside an unknown one to exactly the known role's sight", () => {
    for (const known of ["manager", "staff"]) {
      const alone = shapeSeenBy(kept, seat(known));
      for (const unknown of ["auditor", "constructor", "__proto__"]) {
        expect(shapeSeenBy(kept, seat(known, unknown)), `${known}+${unknown}`).toEqual(alone);
        expect(shapeSeenBy(kept, seat(unknown, known)), `${unknown}+${known}`).toEqual(alone);
      }
    }
    expect(JSON.stringify(shapeSeenBy(kept, seat("staff", "auditor")))).not.toMatch(/salary|payslip/);
  });

  it("trims an agent acting for a person with an unknown role to the least sight, whatever its own roles", () => {
    const agent: Principal = { kind: "agent", id: "agent:claude", roles: ["manager"], onBehalfOf: seat("auditor") };
    expect(shapeSeenBy(kept, agent)).toEqual(shapeSeenBy(kept, seat()));
  });

  for (const question of QUESTIONS) {
    it(`answers ${question.q} ${JSON.stringify(question).slice(0, 100)} for an unknown role as for no role, and for a known role beside one as for it alone`, () => {
      const none = answer(seat(), question);
      for (const roles of [["auditor"], ["constructor"], ["__proto__"], ["*"]]) expect(answer(seat(...roles), question), roles.join(",")).toBe(none);
      for (const known of ["manager", "staff"]) {
        expect(answer(seat(known, "auditor"), question), known).toBe(answer(seat(known), question));
        expect(answer(seat("auditor", known), question), known).toBe(answer(seat(known), question));
      }
      if (question.q !== "may-run") expect(answer(seat("auditor"), question)).not.toMatch(/Ann|Bea|Cal|March|salary|payslip|person:/);
    });
  }

  it("finds everywhere for an unknown role as for no role", async () => {
    const universe = host([one]);
    for (const query of ["Ann", "red", "kind:team", "salary>10", "March"]) {
      const none = JSON.stringify(await findEverywhere(universe, seatOf(seat()), query));
      expect(JSON.stringify(await findEverywhere(universe, seatOf(seat("auditor")), query)), query).toBe(none);
      expect(JSON.stringify(await findEverywhere(universe, seatOf(seat("staff", "auditor")), query)), query).toBe(JSON.stringify(await findEverywhere(universe, seatOf(seat("staff")), query)));
    }
  });
});

describe("a condition on a field the seat may not see matches nothing", () => {
  const staff = seat("staff");
  const other = world(5, 999_999);

  /** Each condition on the hidden field, and the same condition on a field no kind has. */
  const PAIRS: readonly (readonly [QueryCondition, string])[] = [
    [{ key: "salary", op: ">", value: "10" }, "salary>10"],
    [{ key: "salary", op: "<", value: "100" }, "salary<100"],
    [{ key: "salary", op: ">=", value: "120" }, "salary>=120"],
    [{ key: "salary", value: "120" }, "salary=120"],
    [{ key: "salary", value: "120" }, "salary:120"],
    [{ key: "salary", value: "undefined" }, "salary:undefined"],
    [{ key: "salary", value: "at-least:10" }, "salary:at-least:10"],
    [{ key: "mentor.salary", value: "120" }, "mentor.salary=120"],
    [{ key: "mentor.salary", op: ">", value: "10" }, "mentor.salary>10"],
  ];
  const absent = (condition: QueryCondition): QueryCondition => ({ ...condition, key: condition.key.replace("salary", "nosuchfield") });
  const same = (text: string) => text.replace(/nosuchfield/g, "salary");

  for (const [condition, typed] of PAIRS) {
    for (const words of ["", "Ann", "red"]) {
      for (const kinds of [undefined, ["person"]]) {
        const ask = (c: QueryCondition): AppQuestion => ({ q: "find", words, conditions: [c], ...(kinds ? { kinds } : {}), limit: 25, budget });
        it(`answers find ${typed}${words ? ` with “${words}”` : ""}${kinds ? " in people" : ""} as the same find on a field no kind has, in both worlds`, () => {
          const hidden = JSON.stringify(answerInApp(one.store, one.app, staff, ask(condition), { today: "2026-11-30", now: () => 0 }));
          expect(hidden).toBe(same(JSON.stringify(answerInApp(one.store, one.app, staff, ask(absent(condition)), { today: "2026-11-30", now: () => 0 }))));
          expect(hidden).toBe(JSON.stringify(answerInApp(other.store, other.app, staff, ask(condition), { today: "2026-11-30", now: () => 0 })));
          // It matches nothing: no hit that a condition on the field picked.
          expect(JSON.parse(hidden).total).toBe(0);
          expect(hidden).not.toMatch(/\b(120|80|5|999999)\b/);
        });
      }
    }
  }

  it("finds everywhere a condition on the hidden field as one on a field no app has, across apps, in both worlds", async () => {
    const payroll = {
      format: "graview-document",
      formatVersion: 1,
      name: "Payroll",
      kinds: { worker: { noun: "worker", plural: "workers", label: "{name}", fields: { name: { type: "string", required: true }, rate: { type: "number" } } } },
      acts: { "add-worker": { title: "Add a worker", creates: "worker" } },
    };
    const payrollSeed = { nodes: [{ id: "worker:ann", kind: "worker", name: "Ann", rate: 30 }], edges: [] };
    const universe = (w: ReturnType<typeof world>) => host([w, held("@acme/payroll", payroll, payrollSeed)]);
    for (const [, typed] of PAIRS) {
      for (const words of ["", "Ann ", "red "]) {
        const query = `${words}${typed}`;
        const hidden = JSON.stringify(await findEverywhere(universe(one), seatOf(staff), query));
        expect(hidden, query).toBe(same(JSON.stringify(await findEverywhere(universe(one), seatOf(staff), query.replace("salary", "nosuchfield")))));
        expect(hidden, query).toBe(JSON.stringify(await findEverywhere(universe(other), seatOf(staff), query)));
        expect(JSON.parse(hidden).groups.reduce((n: number, g: { total: number }) => n + g.total, 0), query).toBe(0);
      }
    }
  });

  it("still finds by the field for a seat that may see it", () => {
    const manager = seat("manager");
    const found = answerInApp(one.store, one.app, manager, { q: "find", words: "", conditions: [{ key: "salary", op: ">", value: "100" }], limit: 25, budget }, { today: "2026-11-30" });
    expect(found.hits.map((hit) => hit.id)).toEqual(["person:ann"]);
    // And a seat that may not see it still narrows by what it may.
    const linked = answerInApp(one.store, one.app, staff, { q: "find", words: "", conditions: [{ key: "mentor", value: "person:ann" }], limit: 25, budget }, { today: "2026-11-30" });
    expect(linked.hits.map((hit) => hit.id)).toEqual(["person:bea"]);
  });
});
