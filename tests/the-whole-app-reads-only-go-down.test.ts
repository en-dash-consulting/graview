import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { censusOf, WHOLE_READS, wholeReads, wholeReadsIn } from "../scripts/lib/whole-reads.mjs";

/*
 * THE WHOLE-APP READS ONLY GO DOWN (Graview HQ feature:f-large-app-suite;
 * docs/larger-apps.md, section 7, item 4).
 *
 * Every read of every record, every link, a kind whole, the graph copied or
 * the log whole is a place 0.4 must move onto an index or a page. This
 * counts them in each package's own source (`scripts/lib/whole-reads.mjs`,
 * read from the syntax, so a rename does not hide one) against the counts
 * kept in `docs/larger-apps-census.json`. A package's count that rises
 * fails: a new whole read goes through a named seam instead, or takes one
 * away somewhere else. One that falls is written down here, so the
 * ratchet holds the new floor from then on; CI fails until it is committed.
 */
const root = resolve(__dirname, "..");
const file = resolve(root, "docs/larger-apps-census.json");
type Census = Record<string, { total: number } & Record<string, number>>;

describe("the census of whole-app reads", () => {
  it("counts a read however it is spelled: called, passed on, taken apart, by key, through a renamed receiver", () => {
    const source = `
      // graph.allNodes() in a comment is not code.
      const a = graph.allNodes();
      const read = graph.allEdges;
      const { nodesOfKind } = graph;
      const b = graph["allNodes"]();
      const { "allEdges": edges } = graph;
      const e = graph.edgesOfKind("holds");
      const l = store.log;
      const ops = l.all();
      const c = l["all"]();
      const d = l.all(undefined);
      const f = l.all(...[]);
      const h = store.log.all.call(store.log);
      const i = graph.snapshot.bind(graph)();
      const g = store.graph.snapshot();
      const { snapshot } = graph;
      const { all: every } = store.log;
      switch (prop) { case "allNodes": return 1; }
      if (prop === "allEdges") return 2;
      await Promise.all([one, two]);
      const kept = options.snapshot;
      const text = "allNodes";
    `;
    expect(wholeReadsIn(source).map((site) => site.read)).toEqual([
      "allNodes(", "allEdges(", "nodesOfKind(", "allNodes(", "allEdges(", "edgesOfKind(",
      "log.all()", "log.all()", "log.all()", "log.all()", "log.all()", ".snapshot()", ".snapshot()", ".snapshot()", "log.all()",
      "allNodes(", "allEdges(",
    ]);
  });

  it("names the function each read is in", () => {
    const sites = wholeReadsIn("class Store { size() { return this.graph.allNodes().length; } }\nexport function count(g) { return g.nodesOfKind('x'); }\nconst seen = (g) => g.allEdges();");
    expect(sites.map((site) => site.function)).toEqual(["Store.size", "count", "seen"]);
  });

  it("finds no package reading the whole app more often than the census kept, and keeps the census current", () => {
    const now = censusOf(wholeReads()) as Census;
    const kept: Census = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).packages : {};
    const rose = Object.entries(now)
      .filter(([pkg, counts]) => counts.total > (kept[pkg]?.total ?? 0))
      .map(([pkg, counts]) => `${pkg}: ${kept[pkg]?.total ?? 0} → ${counts.total} (${WHOLE_READS.filter((read) => counts[read]! > (kept[pkg]?.[read] ?? 0)).map((read) => `${read} ${kept[pkg]?.[read] ?? 0} → ${counts[read]}`).join(", ")})`);
    expect(rose, "a package reads the whole app more often than the census allows: read through a named seam, or take a whole read away elsewhere").toEqual([]);
    const stale = JSON.stringify(kept) !== JSON.stringify(now);
    if (stale && !process.env["CI"]) {
      writeFileSync(file, `${JSON.stringify({ about: "Whole-app reads per package, outside tests: tests/the-whole-app-reads-only-go-down.test.ts. A count may only go down.", reads: WHOLE_READS, packages: now }, null, 2)}\n`);
    }
    expect(stale && process.env["CI"] ? "docs/larger-apps-census.json is behind the source: run this test locally and commit what it writes" : "current").toBe("current");
  }, 60_000);
});
