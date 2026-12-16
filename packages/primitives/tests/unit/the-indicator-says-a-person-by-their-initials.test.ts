import { describe, expect, it } from "vitest";
import { initialsOf } from "../../src/one-menu.js";

/** The initials the person's indicator holds where the host hands no picture (Graview HQ feature:f-one-menu-as-drawn). */
describe("initialsOf", () => {
  it("is the first letters of the first and the last word, in capitals", () => {
    expect(initialsOf("Ada Okafor")).toBe("AO");
    expect(initialsOf("ada maria okafor")).toBe("AO");
  });

  it("is one letter for one word", () => {
    expect(initialsOf("Ada")).toBe("A");
  });

  it("passes over words that start with no letter or digit, and is nothing for nothing", () => {
    expect(initialsOf("  Ada (she/her) Okafor ")).toBe("AO");
    expect(initialsOf("")).toBe("");
    expect(initialsOf("   ")).toBe("");
    expect(initialsOf("— · —")).toBe("");
  });

  it("reads letters beyond the Latin alphabet", () => {
    expect(initialsOf("Émile Zola")).toBe("ÉZ");
    expect(initialsOf("Ünal Şahin")).toBe("ÜŞ");
  });
});
