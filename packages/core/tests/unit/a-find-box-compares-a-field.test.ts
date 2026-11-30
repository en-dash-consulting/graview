import { describe, expect, it } from "vitest";
import { z } from "zod";
import { arrange, formatArrangement, parseArrangement } from "../../src/arrange.js";
import { createSchema, defineNode, Graph, isoDate, Store } from "../../src/index.js";
import { conditionWords, parseQuery, search } from "../../src/search.js";

/**
 * EVERY FIND BOX COMPARES A FIELD (Graview HQ feature:f-universe-catalog-and-find).
 *
 * The words took `key:value` and nothing else, so "the quotes over 500"
 * could not be said: a number was narrowed only by `price:at-least:500`,
 * which nobody types. `price>500`, `price<=500`, `due<2026-12-01` and
 * `status=open` now read in every Find box, in an agent's find and in a
 * list's q alike, because they are read once, by core's `parseQuery`.
 */

const quote = defineNode("quote", {
  fields: z.object({ name: z.string(), price: z.number(), status: z.enum(["open", "won", "lost"]), due: isoDate.optional() }),
});
const schema = createSchema([quote]);
const snapshot = {
  nodes: [
    { id: "q-small", kind: "quote", name: "Small fence", price: 90, status: "open", due: "2026-11-20" },
    { id: "q-mid", kind: "quote", name: "Mid fence", price: 500, status: "won", due: "2026-12-01" },
    { id: "q-big", kind: "quote", name: "Big fence", price: 1200, status: "open", due: "2026-12-15" },
    { id: "q-none", kind: "quote", name: "Undated fence", price: 10, status: "lost" },
  ],
  edges: [],
};
const store = () => new Store({ schema, snapshot: snapshot as never });
const found = (query: string) =>
  search(store(), query, { today: "2026-11-30" })
    .hits.flatMap((hit) => (hit.about === "node" ? [hit.id] : []))
    .sort();

describe("a find box compares a field", () => {
  it("reads =, >, <, >= and <= as conditions, and = as the colon it always was", () => {
    expect(parseQuery("fence status=open price>100 price<=1200 due>=2026-12-01 due<2027-01-01")).toEqual({
      words: "fence",
      conditions: [
        { key: "status", value: "open" },
        { key: "price", value: "100", op: ">" },
        { key: "price", value: "1200", op: "<=" },
        { key: "due", value: "2026-12-01", op: ">=" },
        { key: "due", value: "2027-01-01", op: "<" },
      ],
    });
    expect(parseQuery("status=open")).toEqual(parseQuery("status:open"));
  });

  it("leaves a word that only looks like a comparison as a word", () => {
    expect(parseQuery("<3 a>b= =x >").conditions).toEqual([]);
    expect(parseQuery("2>1").conditions).toEqual([]);
  });

  it("says a condition back the way it was typed", () => {
    for (const typed of ["status:open", "price>100", "price<=1200", "due>=2026-12-01", "due<2027-01-01"]) {
      const [condition] = parseQuery(typed).conditions;
      expect(conditionWords(condition!)).toBe(typed.replace("=open", ":open"));
    }
  });

  it("narrows a number by its value", () => {
    expect(found("price>100")).toEqual(["q-big", "q-mid"]);
    expect(found("price>=500")).toEqual(["q-big", "q-mid"]);
    expect(found("price<500")).toEqual(["q-none", "q-small"]);
    expect(found("price<=500")).toEqual(["q-mid", "q-none", "q-small"]);
    expect(found("fence price>100 status=open")).toEqual(["q-big"]);
  });

  it("narrows a day by the day, and a record with no day is in no range", () => {
    expect(found("due<2026-12-01")).toEqual(["q-small"]);
    expect(found("due<=2026-12-01")).toEqual(["q-mid", "q-small"]);
    expect(found("due>2026-12-01")).toEqual(["q-big"]);
  });

  it("narrows a list's q the same way", () => {
    const graph = Graph.from(schema, snapshot as never);
    const listed = arrange(graph.nodesOfKind("quote"), { query: "price>100" }, { schema, graph, today: "2026-11-30" }).nodes.map((node) => node.id).sort();
    expect(listed).toEqual(found("price>100"));
  });

  it("keeps a comparison through an address: a list's filter is written and read back the same", () => {
    const filter = [{ key: "price", value: "100", op: ">" as const }, { key: "due", value: "2026-12-01T10:00", op: "<=" as const }, { key: "status", value: "open" }];
    expect(parseArrangement(formatArrangement({ filter })).filter).toEqual(filter);
  });

  it("compares nothing it cannot read as a number on a number field", () => {
    expect(found("price>lots")).toEqual([]);
  });
});
