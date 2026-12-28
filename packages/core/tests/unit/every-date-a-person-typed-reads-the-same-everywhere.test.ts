import { afterEach, describe, expect, it } from "vitest";
import { momentOfInstant, wallOfMoment } from "../../src/sync/recurrence.js";
import { connectionMapping } from "../../src/sync/index.js";
import { compileDocument } from "../../src/check.js";
import { formatValue } from "../../src/document/index.js";
import { shiftSeed } from "../../src/document/graview-template.js";
import { isMoment } from "../../src/days.js";
import { readDateTime } from "../../src/import/index.js";

/*
 * EVERY VALUE A PERSON TYPED READS THE SAME INSTANT OR DAY ON EVERY
 * MACHINE. Cloud runs on UTC; the same app is opened on a laptop in
 * Auckland or Los Angeles. Wherever a date and time written with no zone,
 * or words `Date.parse` happens to take, were read on the machine's own
 * clock, two machines judged and wrote two different things. Each claim
 * here is held in all three zones, set on `process.env.TZ` for the claim
 * and put back after it; each first shows the zones really are three
 * clocks for the input it reads.
 */

const ZONES = ["UTC", "Pacific/Auckland", "America/Los_Angeles"] as const;
const was = process.env.TZ;
afterEach(() => {
  if (was === undefined) delete process.env.TZ;
  else process.env.TZ = was;
});

/** What `read` says in each zone. */
function inEveryZone<T>(read: () => T): T[] {
  return ZONES.map((zone) => {
    process.env.TZ = zone;
    return read();
  });
}

/** The one answer every zone gave. */
const same = <T>(answers: T[]): T => {
  expect(new Set(answers.map((one) => JSON.stringify(one))).size, JSON.stringify(answers)).toBe(1);
  return answers[0]!;
};

/** The machine's own clock reads these words three ways: what the old readers did with them. */
const readThreeWays = (words: string) => expect(new Set(inEveryZone(() => Date.parse(words))).size, words).toBe(3);

describe("a connection reads a record's moment the same everywhere", () => {
  it("a wall time is kept a wall time, and an instant is said on the connection's wall, never the machine's", () => {
    readThreeWays("2026-12-28T10:00");
    expect(same(inEveryZone(() => momentOfInstant("2026-12-28T10:00", "UTC")))).toBe("2026-12-28T10:00");
    expect(same(inEveryZone(() => momentOfInstant("2026-12-28T10:00:00Z", "Pacific/Auckland")))).toBe("2026-12-28T23:00");
    expect(same(inEveryZone(() => wallOfMoment("2026-12-28T10:00:00-08:00", "UTC")))).toEqual({ day: "2026-12-28", minutes: 18 * 60 });
  });

  it("words no reader takes are no moment to a connection", () => {
    readThreeWays("Dec 28 2026 10:00");
    expect(same(inEveryZone(() => wallOfMoment("Dec 28 2026 10:00", "UTC")))).toBeUndefined();
    expect(same(inEveryZone(() => momentOfInstant("Dec 28 2026 10:00", "UTC")))).toBe("Dec 28 2026 10:00");
  });

  const app = (system: Record<string, unknown>) => {
    const compiled = compileDocument({
      format: "graview-document",
      formatVersion: 2,
      name: "Home",
      kinds: { task: { fields: { name: { type: "string", required: true }, due: { type: "datetime" }, starts: { type: "datetime" }, ends: { type: "datetime" } } } },
      acts: { "add-task": { creates: "task" } },
      connections: { home: { kind: "task", direction: "both", ...system } },
    });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((one) => one.severity === "error")));
    return compiled.app;
  };

  it("a task's due time with no zone goes to Todoist as the same instant, and words that name no time are held unsent", () => {
    const todo = app({ system: "todoist", project: { env: "P" }, fields: { content: "name", due: "due" } });
    const encode = (value: string) => connectionMapping(todo, todo.connections!["home"]!, { zone: "UTC" }).resources[0]!.encode!["due"]!(value, {});
    readThreeWays("Dec 28 2026 10:00");
    expect(same(inEveryZone(() => encode("2026-12-28T10:00")))).toBe("2026-12-28T10:00:00Z");
    expect(same(inEveryZone(() => encode("Dec 28 2026 10:00")))).toEqual({ held: expect.stringContaining("no date and time") });
  });

  it("a Notion date and time with no zone goes out as the same instant, on the zone the host passes", () => {
    const notes = app({ system: "notion", database: "0".repeat(31) + "1", properties: { name: "Name", due: "Due" } });
    const encode = (value: string, zone?: string) => connectionMapping(notes, notes.connections!["home"]!, zone ? { zone } : {}).resources[0]!.encode!["due"]!(value, {});
    readThreeWays("2026-12-28T10:00");
    expect(same(inEveryZone(() => encode("2026-12-28T10:00", "UTC")))).toBe("2026-12-28T10:00:00Z");
    expect(same(inEveryZone(() => encode("2026-12-28T10:00", "Pacific/Auckland")))).toBe("2026-12-27T21:00:00Z");
    expect(same(inEveryZone(() => encode("2026-02-30", "UTC")))).toBe("2026-02-30");
  });

  it("an event's start with no zone goes to Google as the same instant", () => {
    const cal = app({ system: "google-calendar", calendar: "home@example.com", fields: { summary: "name", start: "starts", end: "ends" }, conflicts: "theirs" });
    const encode = (value: string) => connectionMapping(cal, cal.connections!["home"]!, { zone: "UTC" }).resources[0]!.encode!["starts"]!(value, {});
    readThreeWays("2026-12-28T10:00");
    expect(same(inEveryZone(() => encode("2026-12-28T10:00")))).toBe("2026-12-28T10:00:00Z");
    expect(same(inEveryZone(() => encode("Dec 28 2026 10:00")))).toBe("Dec 28 2026 10:00");
  });
});

describe("a template and a seed read a date the same everywhere", () => {
  it("relative counts the app's days, and says words no reader takes as they are", () => {
    readThreeWays("Dec 29 2026");
    expect(same(inEveryZone(() => formatValue("Dec 29 2026", "relative", "2026-12-28")))).toBe("Dec 29 2026");
    expect(same(inEveryZone(() => formatValue("2026-12-29T01:00", "relative", "2026-12-28")))).toBe("tomorrow");
    // An instant late on the 28th in UTC is the 29th on Auckland's clock, when the app says it is there.
    readThreeWays("2026-12-29T00:30");
    expect(same(inEveryZone(() => formatValue("2026-12-29T00:30", "relative", "2026-12-28", [], { timeZone: "Pacific/Auckland" } as never)))).toBe("tomorrow");
    expect(same(inEveryZone(() => formatValue("2026-12-28T20:00:00Z", "relative", "2026-12-28")))).toBe("today");
    expect(same(inEveryZone(() => formatValue("2026-12-28 20:00z", "relative", "2026-12-28", [], { timeZone: "Pacific/Auckland" } as never)))).toBe("tomorrow");
    expect(same(inEveryZone(() => formatValue("2026-12-28T20:00:00Z", "relative", "2026-12-28", [], { timeZone: "Pacific/Auckland" } as never)))).toBe("tomorrow");
  });

  it("a seed's date and time with no zone moves by its letters, a wall time still", () => {
    readThreeWays("2026-10-20T18:00");
    const document = { kinds: { event: { fields: { at: { type: "datetime" }, on: { type: "date" } } } } } as never;
    const seed = { anchor: "2026-10-20", nodes: [{ id: "event:a", kind: "event", at: "2026-10-20T18:00", on: "2026-10-20" }, { id: "event:b", kind: "event", at: "2026-10-20T18:00:00Z" }] } as never;
    const moved = same(inEveryZone(() => shiftSeed(seed, document, "2026-10-27").nodes));
    expect(moved).toEqual([
      { id: "event:a", kind: "event", at: "2026-10-27T18:00", on: "2026-10-27" },
      { id: "event:b", kind: "event", at: "2026-10-27T18:00:00.000Z" },
    ]);
  });
});

describe("a date and time field holds only what every reader reads alike", () => {
  it("passes an instant, a wall time and a day, on the calendar and the clock", () => {
    for (const value of ["2026-10-02T14:30:00Z", "2026-10-02T14:30:00.123Z", "2026-10-02T14:30+02:00", "2026-10-02T14:30", "2026-10-02 14:30", "2026-10-02T14:30:59", "2026-10-02", "2016-05", "2006"]) {
      expect(same(inEveryZone(() => isMoment(value))), value).toBe(true);
    }
  });

  it("refuses words `Date.parse` takes on a machine's own clock, days off the calendar and times off the clock", () => {
    for (const value of ["36", "word 0", "Dec 28, 2026", "Mon, 28 Dec 2026 10:00:00 GMT", "2026-02-30", "2026-02-30T10:00Z", "2026-12-28T24:00Z", "2026-12-28 10:00Z", "2026-12-28T10:00z", "0999-01-01", "9999-12-31T23:00-02:00"]) {
      expect(Number.isNaN(Date.parse(value)), `${value} was a moment before`).toBe(false);
      expect(same(inEveryZone(() => isMoment(value))), value).toBe(false);
    }
  });

  it("an import writes an instant the way the field holds one", () => {
    expect(same(inEveryZone(() => readDateTime("2026-12-28 9:05 z")))).toBe("2026-12-28T09:05Z");
    expect(same(inEveryZone(() => readDateTime("2026-12-28 10:00:30 +02:00")))).toBe("2026-12-28T10:00:30+02:00");
    expect(same(inEveryZone(() => readDateTime("2026-02-30 10:00Z")))).toBeUndefined();
    expect(same(inEveryZone(() => readDateTime("9999-12-31 23:00 -02:00")))).toBeUndefined();
  });
});
