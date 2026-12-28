/*
 * A DAY AND A TIME AS A PERSON WRITES THEM (FR-177): "Sep 10, 2023",
 * "3/4/2024", "10 September 2023 2:30 PM", read into a day (`YYYY-MM-DD`)
 * and a wall time (`YYYY-MM-DDTHH:MM`) by their letters alone, so the same
 * words read the same on every machine, whatever its time zone. A cell of
 * an import and a value a migration retypes are both read here; nothing
 * here reads the clock or the runtime's zone.
 */

export interface DayOptions {
  /** `3/4/2024` is the 4th of March read day first, the 3rd of April otherwise (US). */
  readonly dayFirst?: boolean;
  /**
   * Whether the words must be a day and nothing else: "2026-12-28 garbage"
   * is then no day. An import reads a cell's day and lets what follows it
   * go; a migration does not, since what follows may be a zone or a time
   * it cannot read.
   */
  readonly whole?: boolean;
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
export function readDay(input: unknown, options: DayOptions = {}): string | undefined {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return undefined;
    return `${input.getUTCFullYear()}-${pad(input.getUTCMonth() + 1)}-${pad(input.getUTCDate())}`;
  }
  if (typeof input === "number") return serialDay(input);
  const text = String(input).trim().replace(/,/g, " ").replace(/\s+/g, " ");
  const day = (year: number, month: number, date: number) => (realDay(year, month, date) ? `${year}-${pad(month)}-${pad(date)}` : undefined);
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})([T ].*)?$/.exec(text);
  if (match && options.whole && match[4]) return undefined;
  if (match) return day(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(text);
  if (match) return day(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})( .*)?$/.exec(text);
  if (match && options.whole && match[4]) return undefined;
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
export function readDateTime(input: unknown, options: DayOptions = {}): string | undefined {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return undefined;
    return `${readDay(input)}T${pad(input.getUTCHours())}:${pad(input.getUTCMinutes())}`;
  }
  const text = String(input).trim();
  const iso = /^(\d{4}-\d{2}-\d{2})[T ](\d{1,2}):(\d{2})(:\d{2}(?:\.\d+)?)?\s*([Zz]|[+-]\d{2}:?\d{2})?$/.exec(text);
  if (iso) {
    const [hour, minute] = [Number(iso[2]), Number(iso[3])];
    if (!readDay(iso[1]) || hour > 23 || minute > 59) return undefined;
    // With a zone it is an instant, written as a date and time field keeps one (`…T14:30Z`); without one, the day and the time of day.
    if (iso[5]) {
      const written = `${iso[1]}T${pad(hour)}:${iso[3]}${iso[4] ?? ""}${iso[5].toUpperCase()}`;
      const stamp = Date.parse(written);
      // Its instant in the years a day is written in, as a date and time field holds one (`isMoment`).
      const year = new Date(stamp).getUTCFullYear();
      return Number.isNaN(stamp) || year < 1000 || year > 9999 ? undefined : written;
    }
    return `${iso[1]}T${pad(hour)}:${pad(minute)}`;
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

