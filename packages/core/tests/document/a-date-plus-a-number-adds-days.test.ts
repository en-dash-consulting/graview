import { afterEach, describe, expect, it, vi } from "vitest";
import { compileDocument } from "../../src/check.js";
import { createSchema, defineNode, Graph, Store, z, type AnySchema, type GraviewApp } from "../../src/index.js";
import { computedValues } from "../../src/blocks.js";
import { answerJob } from "../../src/jobs.js";
import { evaluateExpr, parseExpr, type EvalContext, type KindShape } from "../../src/document/index.js";

/**
 * Graview HQ feature:f-rule-date-plus-number. IN A RULE, A DATE PLUS A
 * NUMBER ADDS DAYS. `lastChecked + 7` joined as words, "2026-12-217", so
 * `checkedOn + 14 >= today()` compared letters and always held, and the
 * job example the framework teaches, `due <= today() + 30`, never meant
 * what it says. A day, a wall time or an instant plus or minus a whole
 * number is now that many days later or earlier; a date joined to words
 * still joins; and the checker types date ± number as a date, refusing
 * what a date cannot be put to and pointing at days(…).
 */
const schema = createSchema([
  defineNode("check", {
    fields: z.object({ name: z.string(), checkedOn: z.string().optional(), at: z.string().optional(), wall: z.string().optional() }),
  }),
] as const);
const graph = Graph.from(schema as never, {
  nodes: [
    { id: "c1", kind: "check", name: "Smoke alarm", checkedOn: "2026-12-09", at: "2026-10-27T13:30:00Z", wall: "2026-02-26T09:30" },
    { id: "c2", kind: "check", name: "Never checked" },
  ],
  edges: [],
} as never);
const kinds = new Map<string, KindShape>([["check", { fields: new Set(["name", "checkedOn", "at", "wall"]), edges: new Map() }]]);
const NEW_YORK: Partial<EvalContext> = { timeZone: "America/New_York", locale: "en-US" };
const at = (source: string, subject = "c1", ctx: Partial<EvalContext> = NEW_YORK) =>
  evaluateExpr(parseExpr(source), { graph: graph as never, subject: graph.getNode(subject)!, kinds, today: "2026-12-24", now: "2026-12-24T12:00:00Z", ...ctx });

describe("a day plus a whole number is that many days later", () => {
  it.each([
    ["'2026-12-21' + 7", "2026-12-28"],
    // Across a month's end, a year's end and a leap day.
    ["'2026-01-28' + 7", "2026-02-04"],
    ["'2026-12-28' + 7", "2027-01-04"],
    ["'2028-02-26' + 7", "2028-03-04"],
    ["'2028-02-28' + 1", "2028-02-29"],
    ["'2027-02-28' + 1", "2027-03-01"],
    // Taken away, and the number first.
    ["'2028-03-01' - 1", "2028-02-29"],
    ["7 + '2026-12-21'", "2026-12-28"],
    ["today() + 30", "2027-01-23"],
    ["today() - 0", "2026-12-24"],
    ["checkedOn + 7", "2026-12-16"],
  ])("%s → %j", (source, expected) => {
    expect(at(source)).toBe(expected);
  });

  it("checkedOn + 14 >= today() is false of a day fifteen days ago, and true of one fourteen days ago", () => {
    expect(at("checkedOn + 14 >= today()")).toBe(false);
    expect(at("checkedOn + 15 >= today()")).toBe(true);
    expect(at("checkedOn + 14 >= today()", "c1", { ...NEW_YORK, today: "2026-12-23" })).toBe(true);
  });

  it("nothing plus days is nothing, so a rule over a record never checked asks nothing of it", () => {
    expect(at("checkedOn + 7", "c2")).toBe(null);
    expect(at("checkedOn + 14 >= today()", "c2")).toBe(false);
  });
});

describe("a moment keeps its time of day on the app's wall", () => {
  it("an instant a week later is the same wall time across New York's change of the clock", () => {
    // 9:30 on October 27 is 13:30Z in summer time; a week later, November 3, 9:30 is standard time, 14:30Z.
    expect(at("at + 7")).toBe("2026-11-03T14:30:00Z");
    expect(at("at - 7")).toBe("2026-10-20T13:30:00Z");
    expect(at("at + 7", "c1", { timeZone: "UTC" })).toBe("2026-11-03T13:30:00Z");
  });

  it("the second 1:30 of the night the clock falls back moves as itself, with its seconds (said, as every instant the language builds, to the second)", () => {
    // November 1, 2026: 05:30Z is the first 1:30 in New York (summer time), 06:30Z the second (standard time).
    expect(at("'2026-11-01T05:30:00Z' + 7")).toBe("2026-11-08T06:30:00Z");
    expect(at("'2026-11-01T06:30:00Z' + 7")).toBe("2026-11-08T06:30:00Z");
    expect(at("'2026-10-27T13:30:45.250Z' + 1")).toBe("2026-10-28T13:30:45Z");
  });

  it("a moment written with a space keeps its zone, a wall time its seconds, and a time no clock reads is not moved", () => {
    expect(at("'2026-12-24 14:30Z' + 7")).toBe("2026-12-31T14:30:00Z");
    expect(at("'2026-12-24T09:30:45' + 7")).toBe("2026-12-31T09:30:45");
    expect(at("'2026-12-24T25:99' + 1")).toBe("2026-12-24T25:991");
  });

  it("a wall time written without a zone stays one, across a leap day", () => {
    expect(at("'2028-02-28T09:30' + 1")).toBe("2028-02-29T09:30");
    expect(at("wall + 3")).toBe("2026-03-01T09:30");
  });
});

describe("a date joined to words reads as before", () => {
  it.each([
    ["checkedOn + ' checked'", "2026-12-09 checked"],
    ["'Checked ' + checkedOn", "Checked 2026-12-09"],
    ["name + 7", "Smoke alarm7"],
  ])("%s → %j", (source, expected) => {
    expect(at(source)).toBe(expected);
  });
});

describe("what a date cannot be put to is refused, pointed at days(…)", () => {
  it("part of a day, one date from another, and a date past the years a date can say", () => {
    expect(() => at("checkedOn + 1.5")).toThrow(/a date moves by whole days, and was given 1.5: round\(…\) it to a whole number, or say addMinutes/);
    expect(() => at("today() - checkedOn")).toThrow(/count them with days\(earlier, later\)/);
    expect(() => at("checkedOn + 9000000")).toThrow(/past the years a date can say/);
  });

  it("a month or a year alone, as a date field may keep one, has no day to count from", () => {
    expect(() => at("'2026-12' + 14")).toThrow(/a month or a year alone, with no day to count days from/);
    expect(() => at("'2026' - 1")).toThrow(/a month or a year alone/);
  });
});

const document = (over: { computed?: Record<string, string>; rules?: Record<string, unknown>; jobs?: unknown[] } = {}) => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Checks",
  kinds: {
    check: {
      fields: { name: { type: "string", required: true }, checkedOn: { type: "date" }, at: { type: "datetime" }, every: { type: "number" }, length: { type: "duration" }, note: { type: "string" } },
      ...(over.computed ? { computed: over.computed } : {}),
    },
  },
  acts: { "add-check": { creates: "check" }, check: { on: "check", sets: { checkedOn: { expr: "today()" } } } },
  ...(over.rules ? { rules: over.rules } : {}),
  ...(over.jobs ? { purpose: { jobs: over.jobs } } : {}),
});
const errors = (doc: unknown) => compileDocument(doc).findings.filter((f) => f.severity === "error").map((f) => [f.code, f.path, f.message]);

describe("the checker types date ± number as a date", () => {
  it("judges the sum as a date, so format(…) and a comparison with a day take it", () => {
    expect(
      errors(
        document({
          computed: {
            due: "checkedOn + every",
            dueSaid: "format(checkedOn + 7, 'EEE, MMM d')",
            later: "format(at + 7, 'h:mm a')",
            stale: "checkedOn + 14 < today()",
            said: "checkedOn + ' checked'",
            soon: "days(today(), checkedOn + 30) < 7",
            fixed: "format('2026-12-21' + 7, 'EEE')",
            back: "format(7 + '2026-12-21', 'EEE')",
            ends: "addMinutes(at, length)",
          },
        }),
      ),
    ).toEqual([]);
  });

  it("refuses a date ordered against a number, one date taken from another, two added and part of a day, pointed at days(…)", () => {
    expect(errors(document({ computed: { bad: "checkedOn > 14" } }))).toEqual([["expr-type", "kinds.check.computed.bad", expect.stringMatching(/orders a date against a number/)]]);
    expect(errors(document({ computed: { bad: "today() - checkedOn" } }))).toEqual([["expr-type", "kinds.check.computed.bad", expect.stringMatching(/one date taken from another is a number of days/)]]);
    expect(errors(document({ computed: { bad: "checkedOn + today()" } }))).toEqual([["expr-type", "kinds.check.computed.bad", expect.stringMatching(/a date only adds or takes away a whole number of days/)]]);
    expect(errors(document({ computed: { bad: "checkedOn + 1.5" } }))).toEqual([["expr-type", "kinds.check.computed.bad", expect.stringMatching(/a date moves by whole days, and was given 1.5/)]]);
    expect(errors(document({ computed: { bad: "14 - checkedOn" } }))).toEqual([["expr-type", "kinds.check.computed.bad", expect.stringMatching(/a date only adds or takes away/)]]);
    // One mistake, said once: the product is not then said again as a number ordered against a date.
    const found = compileDocument(document({ rules: { odd: { over: "check", require: "checkedOn * 2 > today()" } } })).findings.filter((f) => f.severity === "error");
    expect(found).toEqual([expect.objectContaining({ code: "expr-type", path: "rules.odd.require", message: expect.stringMatching(/"\*" is given "checkedOn" \(a date\)/) })]);
    expect(found[0]!.fix).toMatch(/days\(earlier, later\)/);
  });

  it("refuses a duration added to a date, which would be read as days, pointing at addMinutes(…)", () => {
    expect(errors(document({ computed: { ends: "at + length" } }))).toEqual([["expr-type", "kinds.check.computed.ends", expect.stringMatching(/"length" is a duration, kept in minutes/)]]);
  });

  it("a job's where goes through the same checker: today() + 30 is a date, and a date ordered against a number is refused there", () => {
    expect(errors(document({ jobs: [{ name: "due-soon", ask: "What is due this month?", kind: "check", where: "checkedOn <= today() + 30" }] }))).toEqual([]);
    expect(errors(document({ jobs: [{ name: "odd", ask: "Which are odd?", kind: "check", where: "checkedOn > 30" }] }))).toEqual([["expr-type", "purpose.jobs.0.where", expect.stringMatching(/orders a date against a number/)]]);
  });
});

describe("compiled, a rule, a computed value and a job count days", () => {
  afterEach(() => void vi.useRealTimers());

  it("the guide's job, due <= today() + 30, answers the records due within thirty days", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-24T12:00:00Z"));
    const result = compileDocument(document({ jobs: [{ name: "due-soon", ask: "What is due this month?", kind: "check", where: "checkedOn <= today() + 30" }] }));
    if (!result.ok) throw new Error(`the document compiles: ${JSON.stringify(result.findings)}`);
    const app = result.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({
      schema: app.schema,
      mutations: app.mutations ?? [],
      snapshot: {
        nodes: [
          { id: "soon", kind: "check", name: "In a month", checkedOn: "2027-01-23" },
          { id: "later", kind: "check", name: "Past a month", checkedOn: "2027-01-24" },
        ] as never,
        edges: [],
      },
    });
    expect(answerJob(store, { kind: "check", where: "checkedOn <= today() + 30" }, { kind: "system", id: "host" })).toMatchObject({ count: 1, ids: ["soon"] });
  });

  it("a computed due date is a week later, and a stale rule holds only once it is past", () => {
    const result = compileDocument(document({ computed: { due: "checkedOn + 7", stale: "checkedOn + 14 < today()" } }), { today: () => "2026-12-24" });
    if (!result.ok) throw new Error(`the document compiles: ${JSON.stringify(result.findings)}`);
    const app = result.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({
      schema: app.schema,
      mutations: app.mutations ?? [],
      snapshot: {
        nodes: [
          { id: "old", kind: "check", name: "Fifteen days ago", checkedOn: "2026-12-09" },
          { id: "new", kind: "check", name: "Yesterday", checkedOn: "2026-12-23" },
        ] as never,
        edges: [],
      },
    });
    const worked = (id: string) => computedValues(app.schema, store.graph as never, store.graph.getNode(id) as never, { today: "2026-12-24" }).values;
    expect(worked("old")).toMatchObject({ due: "2026-12-16", stale: true });
    expect(worked("new")).toMatchObject({ due: "2026-12-30", stale: false });
  });
});
