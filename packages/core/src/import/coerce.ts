import type { FieldSpec } from "../document/schema.js";
import { nameKey } from "../labels.js";
import { slug } from "../mutations/define-mutation.js";
import { isAppAddress } from "../schema/app-link.js";
import { PHONE } from "../schema/typed-fields.js";
import { parseDuration } from "../schema/field-words.js";
import { readPartialDay } from "../when-typed.js";
import { parseTimeOfDay } from "../time-typed.js";

/**
 * A CELL, READ AS THE FIELD IT GOES IN (FR-177). A spreadsheet holds what a
 * person typed: "Sep 10, 2023", "$1,200.50", "12 kg", "✓", "In progress".
 * A field holds what the declaration says it holds — an ISO day, a number,
 * a boolean, one of its options — so each cell is read by its field's type,
 * and a cell that cannot be read is said back in words rather than guessed.
 */
export type Coerced = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly why: string };

export interface CoerceOptions {
  /** `3/4/2024` is the 4th of March read day first, the 3rd of April otherwise (US). */
  readonly dayFirst?: boolean;
  /** How an option reads to a person, where it is not the option itself: the kind's `display.format`. */
  readonly optionWords?: (option: string) => string;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const pad = (n: number) => String(n).padStart(2, "0");

/** Whether a day is on the calendar: February has no 30th. */
function realDay(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || year < 1000 || year > 9999) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const fullYear = (year: string) => (year.length === 2 ? 2000 + Number(year) : Number(year));

function monthOf(word: string): number | undefined {
  const at = MONTHS.indexOf(word.toLowerCase().replace(/\.$/, "").slice(0, 3));
  return at < 0 ? undefined : at + 1;
}

/** A day, as `YYYY-MM-DD`: ISO, US `M/D/YYYY` (or day first), "Sep 10, 2023", "10 September 2023", a spreadsheet's serial day. */
export function readDay(input: unknown, options: CoerceOptions = {}): string | undefined {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return undefined;
    return `${input.getUTCFullYear()}-${pad(input.getUTCMonth() + 1)}-${pad(input.getUTCDate())}`;
  }
  if (typeof input === "number") return serialDay(input);
  const text = String(input).trim().replace(/,/g, " ").replace(/\s+/g, " ");
  const day = (year: number, month: number, date: number) => (realDay(year, month, date) ? `${year}-${pad(month)}-${pad(date)}` : undefined);
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(text);
  if (match) return day(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(text);
  if (match) return day(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?: .*)?$/.exec(text);
  if (match) {
    const [first, second] = [Number(match[1]), Number(match[2])];
    const year = fullYear(match[3]!);
    return options.dayFirst ? day(year, second, first) : day(year, first, second);
  }
  // "Sep 10 2023", "September 10th 2023", "Sept. 10 2023"
  match = /^([A-Za-z]+\.?) (\d{1,2})(?:st|nd|rd|th)? (\d{4})$/.exec(text);
  if (match) {
    const month = monthOf(match[1]!);
    return month ? day(Number(match[3]), month, Number(match[2])) : undefined;
  }
  // "10 Sep 2023", "10th of September 2023"
  match = /^(\d{1,2})(?:st|nd|rd|th)? (?:of )?([A-Za-z]+\.?) (\d{4})$/.exec(text);
  if (match) {
    const month = monthOf(match[2]!);
    return month ? day(Number(match[3]), month, Number(match[1])) : undefined;
  }
  if (/^\d{5}(\.\d+)?$/.test(text)) return serialDay(Number(text));
  return undefined;
}

/** A spreadsheet's serial day (days since 1899-12-30), in the years a sheet plausibly holds. */
function serialDay(serial: number): string | undefined {
  if (!Number.isFinite(serial) || serial < 20000 || serial > 80000) return undefined;
  const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/**
 * The time a cell ends with, and the day before it: "14:30", "2:30 PM" or
 * "2pm" after a space, a comma or a T. Read from the end of the cell
 * backward, one look at each character; a bare hour with no minutes and no
 * AM or PM is no time.
 */
function timeAtTheEnd(text: string): { day: string; hour: number; minute?: number; half?: string } | undefined {
  let end = text.length;
  const half = /[AaPp]\.?[Mm]\.?$/.exec(text.slice(-4))?.[0];
  if (half) {
    end -= half.length;
    while (end > 0 && /\s/.test(text[end - 1]!)) end--;
  }
  const minutes = /^:(\d{2})$/.exec(text.slice(Math.max(0, end - 3), end))?.[1];
  if (minutes !== undefined) end -= 3;
  if (minutes === undefined && half === undefined) return undefined;
  const digit = (at: number) => at >= 0 && text[at]! >= "0" && text[at]! <= "9";
  const hourFrom = digit(end - 2) ? end - 2 : end - 1;
  if (!digit(end - 1) || digit(hourFrom - 1)) return undefined;
  let dayEnd = hourFrom;
  while (dayEnd > 0 && " T,".includes(text[dayEnd - 1]!)) dayEnd--;
  if (dayEnd === hourFrom) return undefined;
  const day = text.slice(0, dayEnd);
  if (/[\n\r\u2028\u2029]/.test(day)) return undefined;
  return { day, hour: Number(text.slice(hourFrom, end)), ...(minutes !== undefined ? { minute: Number(minutes) } : {}), ...(half !== undefined ? { half } : {}) };
}

/** A day and a time, as `YYYY-MM-DDTHH:MM`: the day as `readDay` reads it, then "14:30", "2:30 PM" or "2pm". */
export function readDateTime(input: unknown, options: CoerceOptions = {}): string | undefined {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return undefined;
    return `${readDay(input)}T${pad(input.getUTCHours())}:${pad(input.getUTCMinutes())}`;
  }
  const text = String(input).trim();
  const iso = /^(\d{4}-\d{2}-\d{2})[T ](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(text);
  if (iso) {
    const written = text.replace(" ", "T");
    // With a zone it is an instant, kept as written; without one, the day and the time of day.
    if (iso[4]) return Number.isNaN(Date.parse(written)) ? undefined : written;
    const [hour, minute] = [Number(iso[2]), Number(iso[3])];
    return readDay(iso[1]) && hour < 24 && minute < 60 ? `${iso[1]}T${pad(hour)}:${pad(minute)}` : undefined;
  }
  const timed = timeAtTheEnd(text);
  if (timed) {
    const day = readDay(timed.day, options);
    let hour = timed.hour;
    const minute = timed.minute ?? 0;
    const half = timed.half?.toLowerCase().replace(/\./g, "");
    if (half) {
      if (hour < 1 || hour > 12) return undefined;
      hour = (hour % 12) + (half === "pm" ? 12 : 0);
    }
    if (!day || hour > 23 || minute > 59) return undefined;
    return `${day}T${pad(hour)}:${pad(minute)}`;
  }
  const day = readDay(text, options);
  return day ? `${day}T00:00` : undefined;
}

/**
 * A number, however a sheet wrote it: "$1,200.50", "USD 40", "12 kg",
 * "(300)" for a loss, "15%" for 0.15. One number per cell; text before or
 * after it — a currency, a unit — is set aside, text between two numbers
 * is not a number.
 */
export function readNumber(input: unknown): number | undefined {
  if (typeof input === "number") return Number.isFinite(input) ? input : undefined;
  let text = String(input).trim().replace(/\u00a0/g, " ");
  if (text.length === 0) return undefined;
  let sign = 1;
  const parenthesized = /^\((.*)\)$/.exec(text);
  if (parenthesized) {
    sign = -1;
    text = parenthesized[1]!.trim();
  }
  // Read in one pass, left to right: what stands before the number, the number, what stands after it.
  const at = text.search(/[\d.]/);
  if (at < 0) return undefined;
  const lead = text.slice(0, at);
  const digits = /^(?:\d[\d,]*(?:\.\d+)?|\.\d+)/.exec(text.slice(at))?.[0];
  if (digits === undefined) return undefined;
  const after = text.slice(at + digits.length).trimStart();
  // What stands around a number is a currency or a unit, a word or a symbol; never a stray number or another sign.
  if (/[\d+-]/.test(after)) return undefined;
  const signs = lead.match(/[+-]/g)?.length ?? 0;
  if (signs > 1) return undefined;
  let minus = false;
  if (signs === 1) {
    const signAt = lead.search(/[+-]/);
    if (lead.slice(0, signAt).trim() && lead.slice(signAt + 1).trim()) return undefined;
    minus = lead[signAt] === "-";
  } else {
    minus = lead.startsWith("−");
  }
  const percent = after.startsWith("%");
  if (/,/.test(digits) && !/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(digits)) return undefined;
  const value = Number(digits.replace(/,/g, ""));
  if (!Number.isFinite(value)) return undefined;
  const signed = value * sign * (minus ? -1 : 1);
  return percent ? signed / 100 : signed;
}

const YES = new Set(["yes", "y", "true", "t", "x", "1", "on", "checked", "done", "✓", "✔", "☑", "✅"]);
const NO = new Set(["no", "n", "false", "f", "0", "off", "unchecked", "-", "✗", "✘", "☐", "❌"]);

/** A yes or a no: yes/no, true/false, x, ✓, 1/0. */
export function readBoolean(input: unknown): boolean | undefined {
  if (typeof input === "boolean") return input;
  const text = String(input).trim().toLowerCase();
  if (YES.has(text)) return true;
  if (NO.has(text)) return false;
  return undefined;
}

/** One of a field's options, by the option itself or its words, case and spacing aside. */
export function readOption(input: unknown, options: readonly string[], words?: (option: string) => string): string | undefined {
  const text = String(input).trim();
  const key = nameKey(text);
  const keyed = slug(text);
  return (
    options.find((option) => option === text) ??
    options.find((option) => nameKey(option) === key) ??
    options.find((option) => words !== undefined && nameKey(words(option)) === key) ??
    options.find((option) => slug(option) === keyed)
  );
}

/** Several values in one cell: split on semicolons and line breaks, and on commas when there were none. */
export function splitCell(text: string): string[] {
  const parts = /[;\n]/.test(text) ? text.split(/[;\n]/) : text.split(",");
  return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

/** Whether a cell reads as a host with something after a dot, like "bloomandco.com" or "example.org/menu": no space in it, and the dot before any slash. */
function namesAHost(text: string): boolean {
  if (/\s/.test(text)) return false;
  const slash = text.indexOf("/");
  const dot = (slash < 0 ? text : text.slice(0, slash)).indexOf(".", 1);
  return dot >= 1 && dot + 1 < text.length;
}

/** A cell read as a field of this spec. Blank cells are not handed here. */
export function coerceCell(spec: FieldSpec, input: unknown, said: string, options: CoerceOptions = {}): Coerced {
  const quoted = `“${input instanceof Date ? input.toISOString().slice(0, 10) : String(input).trim()}”`;
  switch (spec.type) {
    case "string":
    case "text":
      return { ok: true, value: input instanceof Date ? readDay(input) : String(input).trim() };
    case "email":
      return { ok: true, value: String(input).trim() };
    case "url": {
      const text = String(input).trim();
      // "bloomandco.com" is an address a person would write; the field holds one a browser follows.
      return { ok: true, value: /^[a-z][a-z0-9+.-]*:/i.test(text) || !namesAHost(text) ? text : `https://${text}` };
    }
    case "number":
    case "integer": {
      const value = readNumber(input);
      if (value === undefined) return { ok: false, why: `${quoted} under ${said} is not a number` };
      if (spec.type === "integer" && !Number.isInteger(value)) return { ok: false, why: `${quoted} under ${said} is not a whole number` };
      return { ok: true, value };
    }
    case "boolean": {
      const value = readBoolean(input);
      return value === undefined ? { ok: false, why: `${quoted} under ${said} is not a yes or a no` } : { ok: true, value };
    }
    case "date": {
      // A day; else a year or a month alone, which the field keeps or refuses (Roadmap f-partial-dates).
      const value = readDay(input, options) ?? readPartialDay(input);
      return value === undefined ? { ok: false, why: `${quoted} under ${said} is not a date` } : { ok: true, value };
    }
    case "datetime": {
      const value = readDateTime(input, options);
      return value === undefined ? { ok: false, why: `${quoted} under ${said} is not a date and time` } : { ok: true, value };
    }
    case "enum": {
      const choices = spec.options ?? [];
      const listed = choices.map((option) => options.optionWords?.(option) ?? option);
      const none = (one: unknown) => ({ ok: false as const, why: `“${String(one).trim()}” under ${said} is none of ${listed.length <= 8 ? orList(listed) : `its ${listed.length} choices`}` });
      // A choice that takes several (FR-233): a cell lists them, "CTO; QA", each one of its options.
      if (spec.multiple) {
        const items = Array.isArray(input) ? input : splitCell(String(input));
        const out: string[] = [];
        for (const item of items) {
          const value = readOption(item, choices, options.optionWords);
          if (value === undefined) return none(item);
          if (!out.includes(value)) out.push(value);
        }
        return { ok: true, value: out };
      }
      const value = readOption(input, choices, options.optionWords);
      return value !== undefined ? { ok: true, value } : none(input);
    }
    case "list": {
      const items = Array.isArray(input) ? input : splitCell(String(input));
      const out: unknown[] = [];
      for (const item of items) {
        const one = coerceCell({ type: spec.of === "number" ? "number" : spec.of === "date" ? "date" : "string" }, item, said, options);
        if (!one.ok) return one;
        out.push(one.value);
      }
      return { ok: true, value: out };
    }
    case "image":
    case "video":
    case "file":
      return { ok: false, why: `${said} holds a file, which a cell cannot carry` };
    case "app-link": {
      // Another app's address (FR-171), as it is written: @owner/app, an id, or an https:// address.
      const text = String(input).trim();
      return isAppAddress(text) ? { ok: true, value: text } : { ok: false, why: `${quoted} under ${said} is not another app's address` };
    }
    case "phone": {
      // As it is written; a spreadsheet that kept it as a number gives its digits.
      const text = String(input).trim();
      return text.length <= 40 && PHONE.test(text) ? { ok: true, value: text } : { ok: false, why: `${quoted} under ${said} is not a phone number` };
    }
    case "place": {
      const text = String(input).trim();
      return text.length <= 300 ? { ok: true, value: text } : { ok: false, why: `${quoted} under ${said} is longer than a place's 300 characters` };
    }
    case "duration": {
      // Minutes, or a length of time as it is typed: "1h 30m", "1:30", "1.5 h".
      const value = parseDuration(typeof input === "number" || typeof input === "string" ? input : String(input));
      return value === undefined ? { ok: false, why: `${quoted} under ${said} is not a length of time, like 1h 30m or 90 (minutes)` } : { ok: true, value };
    }
    case "time": {
      // A time of day as it is typed ("3 PM", "15:00"), or as a spreadsheet keeps one: a part of a day, or a date whose clock is the time.
      const fromSheet = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      const value =
        input instanceof Date ? fromSheet(input.getUTCHours() * 60 + input.getUTCMinutes()) : typeof input === "number" && input >= 0 && input < 1 ? fromSheet(Math.min(Math.round(input * 1440), 1439)) : parseTimeOfDay(String(input));
      return value === undefined ? { ok: false, why: `${quoted} under ${said} is not a time of day, like 15:00 or 3 PM` } : { ok: true, value };
    }
  }
}

/** "a, b or c". */
export function orList(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;
}

/** "a, b and c". */
export function andList(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
