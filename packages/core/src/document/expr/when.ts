import { appLocaleFor, dayZoneFor, instantIn, ISO_DAY, ISO_MOMENT, PARTIAL_DAY, wallIn } from "../../days.js";

/*
 * The day arithmetic `wall-time.ts` has, said again here on purpose: the
 * evaluator is in every hosted page's first load, and reaching that module
 * from it would carry the date editor's helpers up front with it.
 */
const DAY_MS = 86_400_000;
const pad = (n: number): string => String(n).padStart(2, "0");
const dayOfUtc = (stamp: number): string => new Date(stamp).toISOString().slice(0, 10);
const utcOf = (day: string): number => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
const addDays = (day: string, days: number): string => dayOfUtc(utcOf(day) + days * DAY_MS);
const weekdayOf = (day: string): number => new Date(utcOf(day)).getUTCDay();
/** Whether a stored moment names an instant: it carries a `Z` or an offset after its time. */
const namesInstant = (value: string): boolean => /T\d\d:\d\d(:[\d.]+)?(Z|[+-]\d\d:?\d\d)$/.test(value);

/*
 * A DATE-TIME BUILT AND SAID BY THE RULE LANGUAGE (Roadmap
 * f-formula-text-datetime). A computed title or an act's value could add
 * words and count days, and could not say "Mon, Oct 27 · 9:30 AM" or make
 * the moment a plan item's event starts at. The arithmetic is here, on
 * what a record keeps: a day (`2026-10-27`), a month or a year alone, a
 * wall time written without a zone (`2026-10-27T09:30`), or an instant
 * (`2026-10-27T13:30:00Z`). Every answer is on the APP'S clock — its
 * `brand.timeZone`, else the zone of the app the page draws, else UTC —
 * and in the app's locale, never the reader's: a value the language builds
 * may be kept on a record, and a server and a page keep the same one.
 */

export const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** A moment as the language holds one: its day on the app's wall, the minutes after midnight where it has a time, and the instant where it names one. */
export interface When {
  readonly day: string;
  readonly minutes?: number;
  /** The instant, where the value named one (`…Z`, an offset): what minutes are added to. */
  readonly stamp?: number;
}

/** The zone the language reads and builds moments in: the app's, else the page's app's, else UTC. */
export const zoneOf = (timeZone: string | undefined): string => dayZoneFor(timeZone) ?? "UTC";

/** A day and a time of day with no zone (a space may stand for the `T`); and one that names its instant, as the framework writes one, by a `T` and a `Z` or an offset — what comparisons and `+ n` read as an instant too (`namesInstant`). */
const WALL_WRITTEN = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?$/;
const INSTANT_WRITTEN = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(:\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

/** The instant a value written as one names, or undefined: its day must be on the calendar and its time on a clock, never rolled over ("2026-02-30T10:00Z", "T24:00Z"). */
function instantWritten(value: string): number | undefined {
  const at = INSTANT_WRITTEN.exec(value);
  if (!at || dayOfUtc(utcOf(at[1]!)) !== at[1] || Number(at[2]) > 23 || Number(at[3]) > 59) return undefined;
  const stamp = Date.parse(value);
  return Number.isNaN(stamp) ? undefined : stamp;
}

/** A wall time written with no zone: its day, its minutes after midnight and the milliseconds past the minute; undefined where the day, the hour or the minute is none. */
function wallWritten(value: string): { readonly day: string; readonly minutes: number; readonly ms: number } | undefined {
  const wall = WALL_WRITTEN.exec(value);
  if (!wall) return undefined;
  const [day, hour, minute, ms] = [wall[1]!, Number(wall[2]), Number(wall[3]), Math.round(Number(wall[4] ?? 0) * 1000)];
  return dayOfUtc(utcOf(day)) === day && hour <= 23 && minute <= 59 && ms < 60_000 ? { day, minutes: hour * 60 + minute, ms } : undefined;
}

/**
 * A stored value as a moment, or undefined for anything that is not one. A
 * month or a year alone reads as its first day; an instant is read on the
 * app's wall; a wall time written without a zone is the time written.
 */
export function whenOf(value: string, zone: string): When | undefined {
  if (ISO_DAY.test(value)) return dayOfUtc(utcOf(value)) === value ? { day: value } : undefined;
  if (PARTIAL_DAY.test(value)) return { day: value.length === 4 ? `${value}-01-01` : `${value}-01` };
  // An ISO moment that carries its zone (a `T`, then a `Z` or a full offset) is an instant; one with none, a time on the wall. Nothing else is read: "36" or "word 0", which `Date.parse` takes on the machine's own clock, is no date.
  if (INSTANT_WRITTEN.test(value)) {
    const stamp = instantWritten(value);
    if (stamp === undefined) return undefined;
    // An instant whose day on the app's wall is outside the years 1000 to 9999 is no day the language can count from.
    const wall = wallIn(stamp, zone);
    return /^[1-9]\d{3}-/.test(wall.day) ? { ...wall, stamp } : undefined;
  }
  const wall = wallWritten(value);
  return wall ? { day: wall.day, minutes: wall.minutes } : undefined;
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

/**
 * A STORED VALUE AS IT IS COMPARED WITH A DAY OR A WALL TIME: an instant
 * (`…Z`, an offset) read on the app's wall, `YYYY-MM-DDTHH:MM`, so
 * `starts < today()` puts a moment on the day it is in the app's zone and
 * not on the day it is in UTC. Anything else is as it is.
 */
export function wallMomentOf(value: string, zone: string): string {
  if (!namesInstant(value)) return value;
  const stamp = Date.parse(value);
  if (Number.isNaN(stamp)) return value;
  // Seconds and milliseconds are the instant's own (a zone is whole minutes from UTC): `now()` at 09:30:45 is after a wall time of 09:30, and 09:30Z is 09:30:00.
  const iso = new Date(stamp).toISOString();
  const seconds = `:${iso.slice(17, 19)}${iso.slice(20, 23) === "000" ? "" : `.${iso.slice(20, 23)}`}`;
  if (zone === "UTC") return `${iso.slice(0, 16)}${seconds}`;
  const { day, minutes } = wallIn(stamp, zone);
  return `${day}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}${seconds}`;
}

/** Whether a stored value names an instant, which a day or a wall time is compared with on the app's wall. */
export const isInstant = namesInstant;

/* THE PATTERN `format(when, pattern)` TAKES: a closed vocabulary, so a token it does not know is a finding, never a letter said as itself. */
const TOKENS = ["EEEE", "EEE", "MMMM", "MMM", "yyyy", "HH", "mm", "h", "a", "d"] as const;
type Token = (typeof TOKENS)[number];
const LETTERS = /[A-Za-z]+/y;

/** The pattern, read: each piece a token, or words to say as they are. */
function pieces(pattern: string): (Token | { readonly text: string })[] | string {
  const out: (Token | { readonly text: string })[] = [];
  let i = 0;
  while (i < pattern.length) {
    const c = pattern[i]!;
    if (c === "'") {
      let text = "";
      let j = i + 1;
      for (; j < pattern.length; j++) {
        if (pattern[j] === "'") {
          // Two quotes inside a quoted piece say one.
          if (pattern[j + 1] === "'") {
            text += "'";
            j++;
            continue;
          }
          break;
        }
        text += pattern[j];
      }
      if (j >= pattern.length) return `the quoted words in "${pattern}" are never closed`;
      out.push({ text });
      i = j + 1;
      continue;
    }
    LETTERS.lastIndex = i;
    const run = LETTERS.exec(pattern);
    if (run) {
      let rest = run[0];
      while (rest.length > 0) {
        const token = TOKENS.find((t) => rest.startsWith(t));
        if (!token) return `"${rest}" is not a piece of a date pattern; the pieces are ${TOKENS.map((t) => `${t}`).join(", ")}, and other words go in single quotes`;
        out.push(token);
        rest = rest.slice(token.length);
      }
      i += run[0].length;
      continue;
    }
    out.push({ text: c });
    i++;
  }
  return out;
}

/** Why a pattern cannot be said, as a sentence, or undefined when it can. What `graview check` says of a `format(…)`. */
export function patternProblem(pattern: string): string | undefined {
  const read = pieces(pattern);
  return typeof read === "string" ? read : undefined;
}

const TIME_PIECES: ReadonlySet<string> = new Set(["HH", "mm", "h", "a"]);

/** Whether a pattern asks for a time of day — which a day alone has none of. */
export function patternHasTime(pattern: string): boolean {
  const read = pieces(pattern);
  return typeof read !== "string" && read.some((piece) => typeof piece === "string" && TIME_PIECES.has(piece));
}

const UTC = "UTC";
const formats = new Map<string, Intl.DateTimeFormat>();
function intl(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let format = formats.get(key);
  if (!format) {
    try {
      format = new Intl.DateTimeFormat(locale, { ...options, timeZone: UTC });
    } catch {
      format = new Intl.DateTimeFormat("en-US", { ...options, timeZone: UTC });
    }
    formats.set(key, format);
  }
  return format;
}
const part = (locale: string, options: Intl.DateTimeFormatOptions, stamp: number, type: string): string =>
  intl(locale, options).formatToParts(stamp).find((one) => one.type === type)?.value ?? "";

/**
 * A moment said by a pattern, in the app's locale: weekday and month
 * names as the locale says them, the rest in figures. A day with no time
 * says nothing for a time piece.
 */
export function formatWhen(when: When, pattern: string, locale: string | undefined): string | { readonly problem: string } {
  const read = pieces(pattern);
  if (typeof read === "string") return { problem: read };
  const said = appLocaleFor(locale);
  const dayStamp = utcOf(when.day);
  const minutes = when.minutes;
  const timeStamp = minutes === undefined ? undefined : dayStamp + minutes * 60_000;
  return read
    .map((piece) => {
      if (typeof piece !== "string") return piece.text;
      switch (piece) {
        case "EEEE":
          return part(said, { weekday: "long" }, dayStamp, "weekday");
        case "EEE":
          return part(said, { weekday: "short" }, dayStamp, "weekday");
        case "MMMM":
          return part(said, { month: "long" }, dayStamp, "month");
        case "MMM":
          return part(said, { month: "short" }, dayStamp, "month");
        case "yyyy":
          return when.day.slice(0, 4);
        case "d":
          return String(Number(when.day.slice(8, 10)));
        case "HH":
          return minutes === undefined ? "" : pad(Math.floor(minutes / 60));
        case "mm":
          return minutes === undefined ? "" : pad(minutes % 60);
        case "h":
          return minutes === undefined ? "" : String(((Math.floor(minutes / 60) + 11) % 12) + 1);
        case "a":
          return timeStamp === undefined ? "" : part(said, { hour: "numeric", hour12: true }, timeStamp, "dayPeriod");
      }
    })
    .join("");
}

const TIME_OF_DAY = /^(\d{1,2}):(\d{2})$/;

/** A time of day written `HH:MM` as minutes after midnight; undefined for anything else. */
export function minutesOfTime(time: string): number | undefined {
  const match = TIME_OF_DAY.exec(time.trim());
  if (!match) return undefined;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours <= 23 && minutes <= 59 ? hours * 60 + minutes : undefined;
}

/** An instant as a datetime field keeps one: in UTC, to the second. */
const instantSaid = (stamp: number): string => new Date(stamp).toISOString().replace(/\.\d{3}Z$/, "Z");

/** A moment on the app's wall, as the field keeps a wall time written without a zone. */
const wallSaid = (day: string, minutes: number): string => `${day}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

/**
 * The moment a day reaches at a time on the app's wall — `datetime(due,
 * '09:30')` — as an instant: 9:30 in New York is 13:30Z in summer and
 * 14:30Z in winter, and the day the clock springs forward has no 02:30, so
 * the time written then lands on the clock's next reading of it.
 */
export function datetimeAt(when: When, minutes: number, zone: string): string {
  return instantSaid(instantIn(when.day, minutes, zone));
}

/**
 * A moment some minutes later (earlier, for a negative count). An instant
 * stays an instant, so ninety minutes across a change of the clock are
 * ninety minutes; a wall time stays a wall time; a day with no time becomes
 * the wall time that many minutes after its midnight.
 */
export function addMinutesTo(when: When, count: number): string {
  if (when.stamp !== undefined) return instantSaid(when.stamp + count * 60_000);
  const stamp = utcOf(when.day) + (when.minutes ?? 0) * 60_000 + count * 60_000;
  const day = dayOfUtc(stamp);
  return wallSaid(day, Math.round((stamp - utcOf(day)) / 60_000));
}

/** The day of the week a moment falls on, on the app's wall: `mon` to `sun`. */
export const weekdayOfWhen = (when: When): Weekday => WEEKDAYS[weekdayOf(when.day)]!;

/** The day a moment's week starts on — the last `first` (`mon` unless said) at or before it — as a day. */
export function startOfWeekOf(when: When, first: Weekday): string {
  const back = (weekdayOf(when.day) - WEEKDAYS.indexOf(first) + 7) % 7;
  return addDays(when.day, -back);
}

/** Whether a word names a weekday as the language says them. */
export const isWeekday = (value: unknown): value is Weekday => typeof value === "string" && (WEEKDAYS as readonly string[]).includes(value);

/**
 * A DAY, A WALL TIME OR AN INSTANT SOME WHOLE DAYS LATER (earlier, for a
 * negative count), as `lastChecked + 7` and `today() - 1` mean it (Graview
 * HQ feature:f-rule-date-plus-number). The answer keeps the value's shape:
 * a day stays a day, a wall time keeps its time of day, and an instant
 * keeps its time on the app's wall, so a week after 9:30 in New York is
 * 9:30 again across a change of the clock. Undefined for anything that is
 * not a whole day, a wall time or an instant: a month or a year alone, or
 * words, which `+` still joins.
 */
export function addDaysToValue(value: string, days: number, zone: string): string | undefined {
  if (ISO_DAY.test(value)) return dayOfUtc(utcOf(value)) === value ? addDays(value, days) : undefined;
  if (!ISO_MOMENT.test(value) || Number(value.slice(11, 13)) > 23 || Number(value.slice(14, 16)) > 59) return undefined;
  // A moment written with a space is read as one written with a T, so a zone after it still names an instant.
  const written = `${value.slice(0, 10)}T${value.slice(11)}`;
  const when = whenOf(written, zone);
  if (!when || when.minutes === undefined) return undefined;
  // A wall time keeps its seconds as written.
  if (!namesInstant(written)) return `${wallSaid(addDays(when.day, days), when.minutes)}${written.slice(16)}`;
  if (when.stamp === undefined) return undefined;
  // The same wall time on the day moved to, with the instant's own seconds: read from the new day, so the second 1:30 of a day the clock falls back moves as itself.
  return instantSaid(instantIn(addDays(when.day, days), when.minutes, zone) + (when.stamp - Math.floor(when.stamp / 60_000) * 60_000));
}
