import { describe, expect, it } from "vitest";
import { readNumber } from "../../src/import/coerce.js";
import { isInlineSvg } from "../../src/theme/marks.js";
import { parseDuration } from "../../src/words.js";

/**
 * A LONG CELL IS READ IN TIME WITH ITS LENGTH.
 *
 * A sheet is somebody else's file, and a cell in it can be any length. A
 * number, a duration and a mark are each read in one pass, so a cell twice
 * as long takes about twice as long to read, and a cell that is no number
 * is refused as quickly as one that is.
 */
const within = (ms: number, read: () => unknown): unknown => {
  const began = performance.now();
  const value = read();
  expect(performance.now() - began).toBeLessThan(ms);
  return value;
};

describe("a long cell is read in time with its length", () => {
  it("a number cell of any length is read or refused at once", () => {
    expect(within(500, () => readNumber(`${" ".repeat(50_000)}x-`))).toBeUndefined();
    expect(within(500, () => readNumber(`$${" ".repeat(50_000)}-${" ".repeat(50_000)}5${" ".repeat(50_000)}%`))).toBe(-0.05);
    expect(within(500, () => readNumber(`${"x ".repeat(50_000)}+`))).toBeUndefined();
    expect(within(500, () => readNumber("1,".repeat(50_000)))).toBeUndefined();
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

  it("a duration cell of any length is read or refused at once", () => {
    expect(within(500, () => parseDuration(`${"1".repeat(200_000)}x`))).toBeUndefined();
    expect(within(500, () => parseDuration("1.".repeat(100_000)))).toBeUndefined();
    expect(within(500, () => parseDuration("1 ".repeat(100_000)))).toBeUndefined();
    expect(within(500, () => parseDuration("1m ".repeat(50_000)))).toBe(50_000);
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

  it("a mark with many comments before it is told from a path at once", () => {
    expect(within(500, () => isInlineSvg(`<?xml version="1.0"?>${"<!---->".repeat(9_000)}`))).toBe(false);
    expect(within(500, () => isInlineSvg(`<?xml version="1.0"?>${"<!-- a -->\n".repeat(5_000)}<svg viewBox="0 0 1 1"/>`))).toBe(true);
    expect(isInlineSvg("<!-- one --> <!-- two --><!DOCTYPE svg><svg>")).toBe(true);
    expect(isInlineSvg("/graview/assets/mark.svg")).toBe(false);
  });
});
