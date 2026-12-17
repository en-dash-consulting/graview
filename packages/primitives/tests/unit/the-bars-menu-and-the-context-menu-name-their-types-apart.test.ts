import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/*
 * TWO MENUS, NO NAME SHARED (Graview Cloud's shape asks on the 0.3.0
 * preview). The one menu at the bar's top right takes a host's items as a
 * `BarMenu` in two parts; the context menu (a right-click, a long press)
 * takes `MenuSection`s from `@graview/react`. Both were once called
 * `MenuSection`, two shapes under one name, and a host importing from
 * `@graview/embed` and `@graview/react` met them both. Each menu's types
 * now carry their own names, and this holds the entries to it.
 */

const exported = (file: string): Set<string> => {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const names = [...source.matchAll(/export type \{([^}]*)\}/g)].flatMap((match) => match[1]!.split(",").map((one) => one.trim().split(/\s+as\s+/).pop()!.trim()));
  return new Set(names.filter(Boolean));
};

describe("the bar's menu and the context menu", () => {
  const bar = exported("../../src/frame.ts");
  const context = exported("../../../react/src/provider.ts");

  it("export no menu type under the same name", () => {
    expect([...bar].filter((name) => /Menu/.test(name) && context.has(name))).toEqual([]);
  });

  it("call the bar's menu parts BarMenuPart, and leave MenuSection to the context menu", () => {
    expect(bar.has("BarMenuPart")).toBe(true);
    expect(bar.has("MenuSection")).toBe(false);
    expect(context.has("MenuSection")).toBe(true);
  });
});
