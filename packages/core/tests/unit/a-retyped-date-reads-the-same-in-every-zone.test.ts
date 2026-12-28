import { afterEach, describe, expect, it } from "vitest";
import { evaluateExpr, parseExpr, planMigration, readDocument, type GraviewDocument } from "../../src/document/index.js";
import { coerce } from "../../src/document/migrate.js";
import { typeProblemsOf } from "../../src/document/expr/typing.js";
import { readDay, readDateTime } from "../../src/import/index.js";

/*
 * A VALUE RETYPED INTO A DATE READS THE SAME ON EVERY MACHINE. A change to
 * the app is planned in a Durable Object on UTC and previewed on a laptop in
 * Auckland or Los Angeles; `Date.parse` read "36", "word 0" and
 * "2026-12-28 10:00" on each machine's own clock, so the plan previewed and
 * the plan applied could differ. Each claim here is held in all three
 * zones, set on `process.env.TZ` for the claim and put back after it.
 */

const ZONES = ["UTC", "Pacific/Auckland", "America/Los_Angeles"] as const;
const was = process.env.TZ;
afterEach(() => {
  if (was === undefined) delete process.env.TZ;
  else process.env.TZ = was;
});

/** What `read` says in each zone: one answer for all three when it reads the same everywhere. */
function inEveryZone<T>(read: () => T): T[] {
  return ZONES.map((zone) => {
    process.env.TZ = zone;
    return read();
  });
}

const same = <T>(answers: T[]): T => {
  expect(new Set(answers.map((one) => JSON.stringify(one))).size, JSON.stringify(answers)).toBe(1);
  return answers[0]!;
};

describe("a value retyped into a date reads the same in every zone", () => {
  it("the zones of this run really are different clocks: Date.parse reads a zoneless time three ways", () => {
    expect(new Set(inEveryZone(() => Date.parse("2026-12-28 10:00"))).size).toBe(3);
    expect(new Set(inEveryZone(() => Date.parse("36"))).size).toBe(3);
  });

  it("a date field reads a calendar day as that day, never moved", () => {
    for (const [given, day] of [
      ["2026-12-28", "2026-12-28"],
      ["2026-12-28 10:00", "2026-12-28"],
      ["2026-12-28T23:30", "2026-12-28"],
      ["Dec 28, 2026", "2026-12-28"],
      ["28 December 2026", "2026-12-28"],
      ["12/28/2026", "2026-12-28"],
      // An instant is on the day it is in UTC when the app says no zone.
      ["2026-12-28T23:30:00-05:00", "2026-12-29"],
      // A month or a year alone is a date of its own.
      ["2016-05", "2016-05"],
      ["2006", "2006"],
    ] as const) {
      expect(same(inEveryZone(() => coerce(given, "string", { type: "date" } as never))), given).toBe(day);
    }
  });

  it("an instant is on the day it is in the app's declared zone", () => {
    expect(same(inEveryZone(() => coerce("2026-12-28T23:30:00Z", "datetime", { type: "date" } as never, "Pacific/Auckland")))).toBe("2026-12-29");
    expect(same(inEveryZone(() => coerce("2026-12-28T03:30:00Z", "datetime", { type: "date" } as never, "America/New_York")))).toBe("2026-12-27");
  });

  it("a date and time with no zone is read in UTC when the app declares none, and in the app's zone when it does", () => {
    const spec = { type: "datetime" } as never;
    expect(same(inEveryZone(() => coerce("2026-12-28 10:00", "string", spec)))).toBe("2026-12-28T10:00:00.000Z");
    expect(same(inEveryZone(() => coerce("2026-12-28T10:00:30", "string", spec)))).toBe("2026-12-28T10:00:30.000Z");
    expect(same(inEveryZone(() => coerce("2026-12-28T10:00:01.005", "string", spec)))).toBe("2026-12-28T10:00:01.005Z");
    expect(same(inEveryZone(() => coerce("2026-12-28", "date", spec)))).toBe("2026-12-28T00:00:00.000Z");
    expect(same(inEveryZone(() => coerce("Dec 28, 2026 3 PM", "string", spec)))).toBe("2026-12-28T15:00:00.000Z");
    expect(same(inEveryZone(() => coerce("2026-12-28 10:00", "string", spec, "Pacific/Auckland")))).toBe("2026-12-27T21:00:00.000Z");
    expect(same(inEveryZone(() => coerce("2026-12-28", "date", spec, "America/Los_Angeles")))).toBe("2026-12-28T08:00:00.000Z");
    // An instant keeps its instant, whatever the app's zone.
    expect(same(inEveryZone(() => coerce("2026-12-28T10:00:00+02:00", "string", spec, "Pacific/Auckland")))).toBe("2026-12-28T08:00:00.000Z");
    // A lowercase z, and a space before the zone, still name the instant.
    expect(same(inEveryZone(() => coerce("2026-12-28T10:00z", "string", spec, "Pacific/Auckland")))).toBe("2026-12-28T10:00:00.000Z");
    expect(same(inEveryZone(() => coerce("2026-12-28 10:00 +05:00", "string", spec)))).toBe("2026-12-28T05:00:00.000Z");
    // A month alone is its first day.
    expect(same(inEveryZone(() => coerce("2016-05", "date", spec)))).toBe("2016-05-01T00:00:00.000Z");
    // A zone Intl does not know is no zone: the time is read in UTC.
    expect(same(inEveryZone(() => coerce("2026-12-28 10:00", "string", spec, "Mars/Olympus")))).toBe("2026-12-28T10:00:00.000Z");
  });

  it("a number alone, or a word Date.parse happens to take, is no date: it is cleared as any unreadable value is", () => {
    // What follows a day and is not a time read is never let go into midnight: a zone's name, a stray offset, words.
    for (const given of ["36", "word 0", "45000", "1.5", "-3", "hello 2026", "2026-02-31", "2026-12-28 25:00", "2026-12-28 garbage", "2026-12-28 10:00 PST", "2026-12-28T10:00+5", "2026-12-28T10:00:5", "12/28/2026 junk", "2026-02-30T10:00Z", "2026-12-28T24:00Z"]) {
      for (const type of ["date", "datetime"] as const) {
        expect(same(inEveryZone(() => coerce(given, "string", { type } as never))), `${given} as ${type}`).toBeUndefined();
      }
    }
    expect(same(inEveryZone(() => coerce(36, "number", { type: "date" } as never)))).toBeUndefined();
    // A year before 1000 is cleared from a date and time, never thrown.
    for (const given of ["0420", "0420-05", "0999-01-01 10:00"]) expect(same(inEveryZone(() => coerce(given, "string", { type: "datetime" } as never))), given).toBeUndefined();
    // At the edge of the years a day is written in, nothing throws, whatever the app's zone: an instant there is kept, and one past them is no date.
    for (const app of [undefined, "America/Los_Angeles", "Etc/GMT+12", "Pacific/Kiritimati", "Pacific/Auckland"]) {
      for (const given of ["1000-01-01", "1000-01-01T00:30", "Jan 1, 1000 12:00 AM", "9999-12-31T23:00-05:00", "0999-06-01T10:00Z"]) {
        const answer = same(inEveryZone(() => coerce(given, "string", { type: "datetime" } as never, app)));
        expect(answer === undefined || /^[1-9]\d{3}-/.test(String(answer)), `${given} in ${app}: ${String(answer)}`).toBe(true);
      }
    }
    expect(same(inEveryZone(() => coerce(1_766_916_000_000, "number", { type: "datetime" } as never)))).toBeUndefined();
  });

  it("a list of dates reads each item the same way", () => {
    expect(same(inEveryZone(() => coerce(["Dec 28, 2026", "2026-12-29 10:00"], "list", { type: "list", of: "date" } as never)))).toEqual(["2026-12-28", "2026-12-29"]);
    expect(same(inEveryZone(() => coerce(["2026-12-28", "36"], "list", { type: "list", of: "date" } as never)))).toBeUndefined();
  });

  it("an import reads a day and a time by their letters, the same in every zone", () => {
    expect(same(inEveryZone(() => [readDay("Dec 28, 2026"), readDateTime("2026-12-28 10:00"), readDateTime("12/28/2026 3pm")]))).toEqual(["2026-12-28", "2026-12-28T10:00", "2026-12-28T15:00"]);
  });

  it("a migration plan over a date retype is the same plan in every zone", () => {
    const before = readDocument({
      format: "graview-document",
      formatVersion: 2,
      name: "Bookings",
      kinds: { booking: { label: "{name}", fields: { name: { type: "string", required: true }, on: { type: "string" }, at: { type: "string" } } } },
    }).document! as GraviewDocument;
    const retyped = (timeZone?: string) => {
      const after = structuredClone(before) as GraviewDocument & { brand?: Record<string, unknown> };
      after.kinds["booking"]!.fields["on"] = { type: "date" } as never;
      after.kinds["booking"]!.fields["at"] = { type: "datetime" } as never;
      if (timeZone) after.brand = { ...(after.brand ?? {}), timeZone };
      return after;
    };
    const graph = {
      nodes: [
        { id: "booking:a", kind: "booking", name: "A", on: "Dec 28, 2026", at: "2026-12-28 10:00" },
        { id: "booking:b", kind: "booking", name: "B", on: "36", at: "word 0" },
        { id: "booking:c", kind: "booking", name: "C", on: "2026-12-28T23:30:00Z", at: "2026-12-28T23:30:00Z" },
      ],
      edges: [],
    };
    const plain = same(inEveryZone(() => planMigration(before, retyped(), graph)));
    expect(JSON.stringify(plain.primitives)).toContain('"2026-12-28T10:00:00.000Z"');
    expect(plain.counts.cleared).toBe(2);
    const auckland = same(inEveryZone(() => planMigration(before, retyped("Pacific/Auckland"), graph)));
    expect(JSON.stringify(auckland.primitives)).toContain('"2026-12-27T21:00:00.000Z"');
    expect(JSON.stringify(auckland.primitives)).toContain('"2026-12-29"');
  });

  it("the rule language's date functions read a value the same in every zone, and refuse a number alone", () => {
    const read = (source: string, timeZone?: string) => evaluateExpr(parseExpr(source), { graph: undefined as never, subject: null, kinds: new Map(), ...(timeZone ? { timeZone } : {}) });
    expect(same(inEveryZone(() => read("hours('2026-12-28', '2026-12-28T10:00')")))).toBe(10);
    expect(same(inEveryZone(() => read("hours('2026-12-28T10:00', '2026-12-28T12:00:00Z')", "Europe/Berlin")))).toBe(3);
    expect(same(inEveryZone(() => read("date('2026-12-28T23:30')")))).toBe("2026-12-28");
    // A day and a wall time are as far apart as their letters say, whatever the app's zone.
    expect(same(inEveryZone(() => read("hours('2026-12-28', '2026-12-28T10:00')", "Pacific/Auckland")))).toBe(10);
    expect(same(inEveryZone(() => read("days('2026-12-28T00:00', '2026-12-29')", "Pacific/Auckland")))).toBe(1);
    // Beside an instant, a day is the app's midnight: Dec 28 in Auckland began at 11:00 UTC on the 27th.
    expect(same(inEveryZone(() => read("hours('2026-12-28', '2026-12-28T00:00:00Z')", "Pacific/Auckland")))).toBe(13);
    // The day of an instant is the day in the app's zone.
    for (const given of ["2026-12-28T20:00Z", "2026-12-28T21:00+01:00"]) expect(same(inEveryZone(() => read(`date('${given}')`, "Pacific/Auckland"))), given).toBe("2026-12-29");
    expect(same(inEveryZone(() => read("hours('2026-12-28T10:00:01.005', '2026-12-28T10:00:01.005Z')")))).toBe(0);
    for (const source of ["days('36', '2026-12-28')", "date('word 0')", "days(36, '2026-12-28')", "days('2026-12-28T10:00+05', '2026-12-28')", "hours('2026-12-28T24:00', '2026-12-28')", "weekday('2026-12-28T24:00')", "date('2026-12-28T10:00+05')", "weekday('2026-02-30T10:00Z')", "date('2026-12-28T24:00Z')", "date('2026-12-28 20:00Z')", "weekday('2026-12-28T10:00z')", "days('0420', '2026')", "hours('0420-05-06T10:00', '2026-01-01')", "date('9999-12-31T23:00-05:00')", "format('0999-06-01T10:00Z', 'd MMM yyyy')"]) {
      const answers = inEveryZone(() => {
        try {
          return read(source);
        } catch (error) {
          return (error as Error).message;
        }
      });
      expect(same(answers), source).toMatch(/is not one|needs a date/);
    }
    const literal = (value: string) => typeProblemsOf(parseExpr(`weekday('${value}')`), () => undefined);
    expect(same(inEveryZone(() => literal("36").length))).toBe(1);
    expect(same(inEveryZone(() => literal("2026-12-28").length))).toBe(0);
    expect(same(inEveryZone(() => literal("2026-12-28T10:00").length))).toBe(0);
    // At the edge of the years, in an app west of UTC, the functions answer or say they need a date: they never throw anything else.
    for (const source of ["hours('1000-01-01', '2026-12-28T10:00Z')", "hours('1000-01-01T00:30', '2026-12-28T10:00Z')", "startOfWeek('9999-12-31T23:00-05:00')", "datetime('0999-06-01T10:00Z', '09:30')", "weekday('0999-06-01T10:00Z')"]) {
      for (const app of ["America/Los_Angeles", "Etc/GMT+12", "Pacific/Auckland"]) {
        const answer = inEveryZone(() => {
          try {
            return read(source, app);
          } catch (error) {
            return (error as Error).message;
          }
        });
        expect(String(same(answer)), `${source} in ${app}`).not.toMatch(/Invalid time value|RangeError/);
      }
    }
    // The checker takes a literal exactly when the functions do.
    expect(same(inEveryZone(() => literal("2026-12-28T24:00").length))).toBe(1);
    expect(same(inEveryZone(() => literal("2026-12-28T10:00+05").length))).toBe(1);
    expect(same(inEveryZone(() => literal("2026-02-30T10:00Z").length))).toBe(1);
    expect(same(inEveryZone(() => literal("2026-12-28T10:00:00Z").length))).toBe(0);
  });
});
