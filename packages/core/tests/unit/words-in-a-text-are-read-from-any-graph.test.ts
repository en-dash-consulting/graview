import { describe, expect, it } from "vitest";
import { namedIn } from "../../src/ops/ids-in-text.js";

describe("the ids a text names", () => {
  it("are read from a graph whose records are not held in a map, without throwing", () => {
    const records = { ids: () => ["task:alpha-1"], kindOf: () => undefined };
    const reader = { nodes: (kind: string) => [{ id: `${kind}:x`, kind }] };
    expect(namedIn({ graph: reader as never, log: { all: () => [] } as never }, records, "see task:alpha-1 here")).toEqual(["task:alpha-1"]);
  });

  it("still reads a map's records, as a graph holds them", () => {
    const records = { ids: () => [] as string[], kindOf: () => undefined };
    const graph = { nodes: new Map([["person:beta-2", {}]]) };
    expect(namedIn({ graph: graph as never, log: { all: () => [] } as never }, records, "for person:beta-2 today")).toEqual(["person:beta-2"]);
  });
});
