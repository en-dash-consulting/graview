import { instantIn, PARTIAL_DAY, usableZone, wallIn } from "../../days.js";
import { stampOfWritten, storedAsWritten } from "../../document/expr/written.js";
import type { Sight, SightTest } from "../types.js";
import { fieldOf, isEmptyValue, isTimeTest, judgedBy, testsOf, type Judging, type SightCondition, type SightConditionSaid } from "./types.js";

/*
 * THE CLOCK (Graview HQ feature:f-sights-say-a-control-plane): a test that
 * compares a field's time with the sight clock moved by an offset —
 * `{ field: "expiresAt", after: "now" }` shows a grant until it runs out,
 * `{ field: "startsOn", before: "today+7d" }` a shift from a week before
 * it. The clock is the store's sight clock, handed in (`SeesOptions.now`):
 * a judgment never reads the wall clock itself, so every surface judges
 * one moment alike, and a store moves them all together when the clock
 * passes the next instant an answer flips (`nextFlipOf`).
 */

/** An offset as a sight says it: `now`, `now+2h`, `now-30d`, `today`, `today+3d`. */
export const TIME_OFFSET = /^(now|today)(?:([+-])(\d{1,6})(m|h|d))?$/;

const UNIT = { m: 60_000, h: 3_600_000, d: 86_400_000 } as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** An offset read: from the instant (`now`, in milliseconds) or from the day (`today`, in days). */
export type Offset = { readonly from: "now"; readonly ms: number } | { readonly from: "today"; readonly days: number };

/** An offset as a sight says it, read; undefined when it says none a sight can read (`today` moves only by days). */
export function offsetOf(said: string): Offset | undefined {
  const match = TIME_OFFSET.exec(said);
  if (!match) return undefined;
  const [, from, sign, count, unit] = match;
  const n = count === undefined ? 0 : (sign === "-" ? -1 : 1) * Number(count);
  if (from === "today") return unit === undefined || unit === "d" ? { from: "today", days: n } : undefined;
  return { from: "now", ms: unit === undefined ? 0 : n * UNIT[unit as keyof typeof UNIT] };
}

/** The latest instant a `Date` holds: past it, no day can be said. */
const MOST_MS = 8.64e15;

/** The day an instant falls on in a zone, or in UTC where the zone is none `Intl` knows. Never the runtime's own zone. */
export function dayAt(at: number, timeZone?: string): string {
  const zone = usableZone(timeZone);
  return zone ? wallIn(at, zone).day : new Date(at).toISOString().slice(0, 10);
}

/**
 * Whether a day is one a clock is read on here: on the calendar, in the
 * years 1001 to 9998, so the day before it and after it in any zone is too.
 * Any other is judged no time, never walked toward.
 */
export function clockDay(day: string): boolean {
  if (!DAY.test(day)) return false;
  const year = +day.slice(0, 4);
  return year >= 1001 && year <= 9998 && new Date(Date.UTC(year, +day.slice(5, 7) - 1, +day.slice(8, 10))).toISOString().slice(0, 10) === day;
}

/** A day moved by some days. */
export const addDays = (day: string, days: number): string => new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10) + days)).toISOString().slice(0, 10);

const QUARTER = 15 * 60_000;

/** The first instant of a day in a zone (UTC where none): where midnight never happens, the day's first quarter hour. */
export function dayBeginsAt(day: string, timeZone?: string): number {
  if (!clockDay(day)) return Number.NaN;
  const zone = usableZone(timeZone);
  if (!zone) return Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  let at = instantIn(day, 0, zone);
  if (!Number.isFinite(at)) return Number.NaN;
  // Each walk is bounded: a day begins within a day of its midnight in UTC, in any zone.
  for (let n = 0; n < 200 && dayAt(at, zone) < day; n++) at += QUARTER;
  for (let n = 0; n < 200 && dayAt(at - QUARTER, zone) >= day; n++) at -= QUARTER;
  // To the minute: a zone whose day begins off the quarter hour (none does today) still begins no later than this.
  for (let n = 0; n < 15 && dayAt(at - 60_000, zone) >= day; n++) at -= 60_000;
  // Where a zone skipped the day, the first instant of the day after it.
  return dayAt(at, zone) >= day ? at : Number.NaN;
}

/**
 * A field's value as an instant, or undefined when it holds none — or one
 * past what a `Date` can hold, which no day can be said of. A value that
 * names its instant (`…Z`, `…+02:00`) is that instant; a day, or a date and
 * time written with no zone, is on the wall of the app's zone, else UTC's.
 * Anything else is no time.
 */
function instantOf(value: unknown, timeZone?: string): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) && Math.abs(value) <= MOST_MS ? value : undefined;
  if (typeof value !== "string") return undefined;
  // A day alone, or a month or a year at its first day, begins where the zone's day does, as a day's test reads it.
  const day = PARTIAL_DAY.test(value) ? (value.length === 4 ? `${value}-01-01` : `${value}-01`) : value;
  if (DAY.test(day)) {
    const at = dayBeginsAt(day, timeZone);
    return Number.isFinite(at) ? at : undefined;
  }
  return stampOfWritten(storedAsWritten(value), usableZone(timeZone) ?? "UTC");
}

/** A field's value as a day in a zone: a date as it is, a date and time as the day it falls on there. */
function dayOfValue(value: unknown, timeZone?: string): string | undefined {
  // A day as it is; a month or a year alone at its first day, with no clock asked.
  const first = typeof value === "string" && PARTIAL_DAY.test(value) ? (value.length === 4 ? `${value}-01-01` : `${value}-01`) : value;
  if (typeof first === "string" && DAY.test(first)) return clockDay(first) ? first : undefined;
  const at = instantOf(value, timeZone);
  const day = at === undefined ? undefined : dayAt(at, timeZone);
  return day !== undefined && clockDay(day) ? day : undefined;
}

/**
 * WHETHER A TIME TEST HOLDS of a value at an instant: true, false, or
 * undefined when it cannot be judged — no clock, an offset no sight can
 * read, or a value that is no time. A sight shows nothing by a test it
 * cannot judge, in `where` and in `unless` alike. An empty value holds as
 * `ifEmpty` says, false unless it says true.
 */
export function timeHolds(test: Extract<SightTest, { after: string }> | Extract<SightTest, { before: string }>, value: unknown, now: number | undefined, timeZone?: string): boolean | undefined {
  const said = "after" in test ? test.after : test.before;
  const offset = typeof said === "string" ? offsetOf(said) : undefined;
  if (offset === undefined || now === undefined || !Number.isFinite(now)) return undefined;
  if (isEmptyValue(value)) return test.ifEmpty === true;
  if (offset.from === "now") {
    const at = instantOf(value, timeZone);
    if (at === undefined) return undefined;
    const mark = now + offset.ms;
    return "after" in test ? at > mark : at < mark;
  }
  const day = dayOfValue(value, timeZone);
  if (day === undefined) return undefined;
  const mark = addDays(dayAt(now, timeZone), offset.days);
  return "after" in test ? day > mark : day < mark;
}

/**
 * THE NEXT INSTANT AFTER `now` AT WHICH A TIME TEST'S ANSWER FOR A VALUE
 * CHANGES, or undefined when it never will. `after` holds until the
 * value's time less the offset, then never again; `before` holds from
 * just after it. Days turn at the zone's first instant of the day.
 */
export function flipOf(test: Extract<SightTest, { after: string }> | Extract<SightTest, { before: string }>, value: unknown, now: number, timeZone?: string): number | undefined {
  const said = "after" in test ? test.after : test.before;
  const offset = typeof said === "string" ? offsetOf(said) : undefined;
  if (offset === undefined || isEmptyValue(value)) return undefined;
  if (offset.from === "now") {
    const at = instantOf(value, timeZone);
    if (at === undefined) return undefined;
    // `after`: at > now + ms, so it holds while now < at - ms. `before`: at < now + ms, so from now > at - ms.
    const edge = at - offset.ms;
    if ("after" in test) return now < edge ? edge : undefined;
    return now <= edge ? edge + 1 : undefined;
  }
  const day = dayOfValue(value, timeZone);
  if (day === undefined) return undefined;
  // `after`: day > today + n, so it holds while today < day - n. `before`: day < today + n, so from today > day - n.
  const edge = addDays(day, -offset.days);
  const today = dayAt(now, timeZone);
  const turns = "after" in test ? (today < edge ? dayBeginsAt(edge, timeZone) : undefined) : today <= edge ? dayBeginsAt(addDays(edge, 1), timeZone) : undefined;
  return turns !== undefined && Number.isFinite(turns) ? turns : undefined;
}

const timeTests = (sight: Sight, key: "where" | "unless") => testsOf(sight[key]).filter(isTimeTest);

export const TIME_SAID: SightConditionSaid = {
  name: "time",
  carried: (sight) => timeTests(sight, "where").length > 0 || timeTests(sight, "unless").length > 0,
  scoped: true,
  moves: () => [],
  readsClock: true,
};

export const TIME_CONDITION: SightCondition = /* @__PURE__ */ judgedBy(TIME_SAID, ({ sight, node, options }: Judging): boolean => {
  for (const test of timeTests(sight, "where")) if (timeHolds(test, fieldOf(node, test.field), options.now, options.timeZone) !== true) return false;
  for (const test of timeTests(sight, "unless")) if (timeHolds(test, fieldOf(node, test.field), options.now, options.timeZone) !== false) return false;
  return true;
});

/**
 * THE NEXT INSTANT AFTER `now` AT WHICH ANY TIME TEST OF THESE SIGHTS
 * FLIPS FOR ANY RECORD THE GRAPH HOLDS, or undefined when none ever will.
 * What a store keeps its sight clock by: until then no answer moves.
 */
export function nextFlipOf(sights: readonly Sight[], nodesOfKind: (kind: string) => Iterable<{ readonly id: string; readonly kind: string }>, now: number, timeZone?: string): number | undefined {
  let next: number | undefined;
  /*
   * A day's test flips at the first instant of a day, and days begin in
   * their order: the earliest day any record turns on is found first, by
   * its name, and its first instant worked out once (`dayBeginsAt` asks
   * `Intl` a few times), so a scan of many records asks it once at most.
   */
  const today = dayAt(now, timeZone);
  let firstDay: string | undefined;
  for (const sight of sights) {
    const tests = [...timeTests(sight, "where"), ...timeTests(sight, "unless")];
    if (tests.length === 0) continue;
    for (const kind of sight.kinds) {
      for (const node of nodesOfKind(kind)) {
        for (const test of tests) {
          const said = "after" in test ? test.after : test.before;
          const offset = typeof said === "string" ? offsetOf(said) : undefined;
          const value = fieldOf(node, test.field);
          if (offset === undefined || isEmptyValue(value)) continue;
          if (offset.from === "now") {
            const flip = flipOf(test, value, now, timeZone);
            if (flip !== undefined && flip > now && (next === undefined || flip < next)) next = flip;
            continue;
          }
          const day = dayOfValue(value, timeZone);
          if (day === undefined) continue;
          // `after`: holds while today < day − n, flipping as that day begins. `before`: holds once today > day − n, flipping as the day after begins.
          const edge = addDays(day, -offset.days);
          const turns = "after" in test ? (today < edge ? edge : undefined) : today <= edge ? addDays(edge, 1) : undefined;
          // Only a day a clock is read on (`dayBeginsAt`).
          if (turns !== undefined && clockDay(turns) && (firstDay === undefined || turns < firstDay)) firstDay = turns;
        }
      }
    }
  }
  if (firstDay !== undefined) {
    const flip = dayBeginsAt(firstDay, timeZone);
    if (flip > now && (next === undefined || flip < next)) next = flip;
  }
  return next;
}
