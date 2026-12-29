import { instantIn, ISO_DAY, PARTIAL_DAY } from "../../days.js";

/*
 * A DAY, A WALL TIME AND AN INSTANT, READ BY THEIR LETTERS: what the rule
 * language's date functions (`when.ts`), a sight's clock and a connection
 * read a stored value as, in a module of its own so a reader that needs
 * only these carries none of the language's formatting.
 */

const dayOfUtc = (stamp: number): string => new Date(stamp).toISOString().slice(0, 10);
const utcOf = (day: string): number => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));

/** A day and a time of day with no zone (a space may stand for the `T`); and one that names its instant, as the framework writes one, by a `T` and a `Z` or an offset — what comparisons and `+ n` read as an instant too (`namesInstant`). */
const WALL_WRITTEN = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?$/;
export const INSTANT_WRITTEN = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(:\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

/** The instant a value written as one names, or undefined: its day must be on the calendar and its time on a clock, never rolled over ("2026-02-30T10:00Z", "T24:00Z"). */
export function instantWritten(value: string): number | undefined {
  const at = INSTANT_WRITTEN.exec(value);
  if (!at || dayOfUtc(utcOf(at[1]!)) !== at[1] || Number(at[2]) > 23 || Number(at[3]) > 59) return undefined;
  const stamp = Date.parse(value);
  return Number.isNaN(stamp) ? undefined : stamp;
}

/** A wall time written with no zone: its day, its minutes after midnight and the milliseconds past the minute; undefined where the day, the hour or the minute is none. */
export function wallWritten(value: string): { readonly day: string; readonly minutes: number; readonly ms: number } | undefined {
  const wall = WALL_WRITTEN.exec(value);
  if (!wall) return undefined;
  const [day, hour, minute, ms] = [wall[1]!, Number(wall[2]), Number(wall[3]), Math.round(Number(wall[4] ?? 0) * 1000)];
  return dayOfUtc(utcOf(day)) === day && hour <= 23 && minute <= 59 && ms < 60_000 ? { day, minutes: hour * 60 + minute, ms } : undefined;
}

/** Whether a stored value names its instant (`…T…Z`, `…T…+02:00`): what the date functions read on the app's wall when the other side is one. */
export const namesAnInstant = (value: string): boolean => INSTANT_WRITTEN.test(value);

/**
 * A value a record already holds, written as the framework writes an
 * instant: a lowercase `z` made a `Z`, and a lowercase `t` or a space before a time that ends
 * in a zone made the `T` ("2026-12-28 10:00z" is "2026-12-28T10:00Z"). What
 * a reader of stored records (a sight's clock, a connection, a template, a
 * seed) reads through, so a value kept before `isMoment` was strict reads
 * as it did; the rule language reads only what it writes.
 */
export function storedAsWritten(value: string): string {
  const at = /^(\d{4}-\d{2}-\d{2})[Tt ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?) ?([Zz]|[+-]\d{2}:?\d{2})$/.exec(value);
  return at ? `${at[1]}T${at[2]}${at[3]!.toUpperCase()}` : value;
}

/** The instant a wall time names in a zone, or undefined where no clock there can say it: a year before 1000 (or within a day of it, where the zone's clock is in the year before). */
function instantOrNone(day: string, minutes: number, zone: string): number | undefined {
  if (!/^[1-9]/.test(day)) return undefined;
  try {
    const at = instantIn(day, minutes, zone);
    return Number.isFinite(at) ? at : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A stored value as the instant the date functions measure from: an instant
 * as it is; a day (a month or a year alone at its first day) at its midnight
 * and a wall time written without a zone, both on the wall of `zone`.
 * `days(…)` and `hours(…)` between two values that name no instant measure
 * them on one wall, UTC's, so a day and a wall time are as far apart as
 * their letters say; beside an instant, on the app's. Undefined for anything
 * else — never read on the clock of the machine it runs on.
 */
export function stampOfWritten(value: string, zone: string): number | undefined {
  const day = PARTIAL_DAY.test(value) ? (value.length === 4 ? `${value}-01-01` : `${value}-01`) : value;
  // A year before 1000 is no day a clock is read on here: `instantIn` cannot say one.
  if (ISO_DAY.test(day)) return dayOfUtc(utcOf(day)) === day ? instantOrNone(day, 0, zone) : undefined;
  const wall = wallWritten(value);
  if (wall) {
    const at = instantOrNone(wall.day, wall.minutes, zone);
    return at === undefined ? undefined : at + wall.ms;
  }
  return instantWritten(value);
}

