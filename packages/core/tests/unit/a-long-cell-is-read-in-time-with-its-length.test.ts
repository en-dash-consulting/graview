import { describe, expect, it } from "vitest";
import { coerceCell, readDateTime, readNumber } from "../../src/import/coerce.js";
import { PHONE } from "../../src/schema/typed-fields.js";
import { isInlineSvg } from "../../src/theme/marks.js";
import { parseDuration } from "../../src/words.js";

/**
 * A LONG CELL IS READ IN TIME WITH ITS LENGTH.
 *
 * A sheet is somebody else's file, and a cell in it can be any length. A
 * number, a duration, a day and a time, a web address, a phone number and
 * a mark are each read in one pass, so a value twice as long takes about
 * twice as long to read, and one that is no number is refused as quickly as
 * one that is.
 *
 * The cells here are short on purpose: each is long enough that a reader
 * which looks at a cell more than once takes seconds over it and fails here
 * by name, and short enough that it still finishes.
 */
const within = (ms: number, read: () => unknown): unknown => {
  const began = performance.now();
  const value = read();
  expect(performance.now() - began).toBeLessThan(ms);
  return value;
};
const url = (cell: string): unknown => {
  const read = coerceCell({ type: "url" }, cell, "Site");
  return read.ok ? read.value : undefined;
};

describe("a long cell is read in time with its length", () => {
  it("a number cell is read or refused at once", () => {
    expect(within(500, () => readNumber(`x${" ".repeat(200)}+`))).toBeUndefined();
    expect(within(500, () => readNumber(`$${" ".repeat(110)}-${" ".repeat(110)}5${" ".repeat(110)}%`))).toBe(-0.05);
  });

  it("a number still reads as it did", () => {
    expect(readNumber("$1,200.50")).toBe(1200.5);
    expect(readNumber("USD 40")).toBe(40);
    expect(readNumber("12 kg")).toBe(12);
    expect(readNumber("(1,200)")).toBe(-1200);
    expect(readNumber("15%")).toBe(0.15);
    expect(readNumber("- $5")).toBe(-5);
    expect(readNumber("$ -5")).toBe(-5);
    expect(readNumber("\u22125")).toBe(-5);
    expect(readNumber("+.5")).toBe(0.5);
    expect(readNumber("a - b 5")).toBeUndefined();
    expect(readNumber("5 - 3")).toBeUndefined();
    expect(readNumber("--5")).toBeUndefined();
    expect(readNumber("1 2")).toBeUndefined();
    expect(readNumber("1,2")).toBeUndefined();
    expect(readNumber("approx. 5")).toBeUndefined();
  });

  it("a duration cell is read or refused at once", () => {
    expect(within(500, () => parseDuration(`${"1".repeat(2_200)}x`))).toBeUndefined();
    expect(within(500, () => parseDuration("1m ".repeat(2_200)))).toBe(2_200);
  });

  it("a duration still reads as it did", () => {
    expect(parseDuration("90")).toBe(90);
    expect(parseDuration("1:30")).toBe(90);
    expect(parseDuration("1h 30m")).toBe(90);
    expect(parseDuration("1.5 h")).toBe(90);
    expect(parseDuration("1,5h")).toBe(90);
    expect(parseDuration(",5h")).toBe(30);
    expect(parseDuration("2 hours and 15 minutes")).toBe(135);
    expect(parseDuration("1d")).toBe(1440);
    expect(parseDuration("1.2.3h")).toBeUndefined();
    expect(parseDuration("1 hat")).toBeUndefined();
    expect(parseDuration("soon")).toBeUndefined();
  });

  it("a day and a time is read or refused at once", () => {
    expect(within(500, () => readDateTime(`a${" ".repeat(80_000)}x`))).toBeUndefined();
    expect(within(500, () => readDateTime(`2023-09-10${" ".repeat(80_000)}2:30 PM`))).toBe("2023-09-10T14:30");
  });

  it("a day and a time still reads as it did", () => {
    expect(readDateTime("2023-09-10 14:30")).toBe("2023-09-10T14:30");
    expect(readDateTime("9/10/2023 2:30 PM")).toBe("2023-09-10T14:30");
    expect(readDateTime("Sep 10, 2023, 2pm")).toBe("2023-09-10T14:00");
    expect(readDateTime("2023-09-10T9:05")).toBe("2023-09-10T09:05");
    expect(readDateTime("2023-09-10 12 a.m.")).toBe("2023-09-10T00:00");
    expect(readDateTime("2023-09-10")).toBe("2023-09-10T00:00");
    expect(readDateTime("2023-09-10 13pm")).toBeUndefined();
    expect(readDateTime("2023-09-10 25:00")).toBeUndefined();
    expect(readDateTime("2:30 PM")).toBeUndefined();
    expect(readDateTime("soon")).toBeUndefined();
  });

  it("a web address is told from other text at once", () => {
    const long = `${"a.".repeat(40_000)} x`;
    expect(within(500, () => url(long))).toBe(long);
    expect(url("bloomandco.com")).toBe("https://bloomandco.com");
    expect(url("example.org/menu")).toBe("https://example.org/menu");
    expect(url("https://example.org")).toBe("https://example.org");
    expect(url("see example.org")).toBe("see example.org");
    expect(url("menu/today.pdf")).toBe("menu/today.pdf");
    expect(url("soon.")).toBe("soon.");
  });

  it("a phone number is told from other text at once", () => {
    expect(within(500, () => PHONE.test(`123${" ".repeat(60_000)}y`))).toBe(false);
    expect(PHONE.test("+1 (555) 010-2030")).toBe(true);
    expect(PHONE.test("555 0102 ext. 12")).toBe(true);
    expect(PHONE.test("555-0102 x12")).toBe(true);
    expect(PHONE.test("555 0102 #")).toBe(false);
    expect(PHONE.test("12")).toBe(false);
    expect(PHONE.test("call me")).toBe(false);
  });

  it("a mark with many comments before it is told from a path at once", () => {
    expect(within(500, () => isInlineSvg(`<?xml version="1.0"?>${"<!---->".repeat(26)}`))).toBe(false);
    expect(within(500, () => isInlineSvg(`<?xml version="1.0"?>${"<!-- a -->\n".repeat(26)}<svg viewBox="0 0 1 1"/>`))).toBe(true);
    expect(isInlineSvg("<!-- one --> <!-- two --><!DOCTYPE svg><svg>")).toBe(true);
    expect(isInlineSvg("/graview/assets/mark.svg")).toBe(false);
  });
});
