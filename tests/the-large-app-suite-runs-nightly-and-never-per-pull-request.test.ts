import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { census, largeAppDocument, largeAppKept, largeAppLog, largeAppSeats, largeAppSnapshot, SIZES } from "../scripts/lib/large-app.mjs";

/*
 * THE LARGE-APP SUITE (Graview HQ feature:f-large-app-suite): the app it is
 * made of is the same app every time, its names are not its ids, and it
 * runs at 100,000 and 1,000,000 records every night and never on a pull
 * request, where it would hold a runner for a quarter of an hour.
 */
const root = resolve(__dirname, "..");
const workflows = resolve(root, ".github/workflows");

describe("the large app", () => {
  it("is the same op for op from one seed, and another from another", () => {
    const one = JSON.stringify(largeAppLog({ records: 2_000, ops: 3_000 }));
    expect(JSON.stringify(largeAppLog({ records: 2_000, ops: 3_000 }))).toBe(one);
    expect(JSON.stringify(largeAppLog({ records: 2_000, ops: 3_000, seed: 7 }))).not.toBe(one);
  });

  it("makes every record once, as many as asked, and writes as many ops as asked", () => {
    for (const records of [SIZES["1k"], 5_000]) {
      const snapshot = largeAppSnapshot({ records, ops: records + 500 });
      expect(snapshot.nodes.length).toBe(Object.values(census(records)).reduce((sum, n) => sum + n, 0) + countCommentsAdded(records));
      expect(new Set(snapshot.nodes.map((node: { id: string }) => node.id)).size).toBe(snapshot.nodes.length);
      expect(largeAppLog({ records, ops: records + 500 })).toHaveLength(records + 500);
    }
    expect(SIZES).toEqual({ "1k": 1_000, "20k": 20_000, "100k": 100_000, "1m": 1_000_000 });
  });

  it("names no record by its id, nor by the id of another", () => {
    const { nodes } = largeAppSnapshot({ records: 3_000 });
    const ids = new Set(nodes.map((node: { id: string }) => node.id));
    const named = nodes.map((node: Record<string, unknown>) => String(node["name"] ?? node["title"] ?? node["body"] ?? node["code"]));
    expect(named.filter((name: string) => ids.has(name) || /^[a-z]_[0-9a-z]+$/.test(name))).toEqual([]);
  });

  it("keeps a head that is the log folded by hand, and a checkpoint that is the log up to its horizon", () => {
    const kept = largeAppKept({ records: 1_500, ops: 2_000, tail: 300 });
    expect(kept.horizon).toBe(1_700);
    expect(kept.tail.map((op: { seq: number }) => op.seq)).toEqual(Array.from({ length: 300 }, (_, at) => 1_700 + at));
    const sorted = (snapshot: { nodes: { id: string }[] }) => JSON.stringify([...snapshot.nodes].sort((a, b) => a.id.localeCompare(b.id)));
    expect(sorted(kept.head)).toBe(sorted(largeAppSnapshot({ records: 1_500, ops: 2_000 })));
    expect(sorted(kept.checkpoint.base)).toBe(sorted(largeAppSnapshot({ records: 1_500, ops: 1_700 })));
    expect(Object.keys(kept.checkpoint.creators)).toHaveLength(kept.checkpoint.base.nodes.length);
  });

  it("declares every sight variant the 0.4 reads lead with, and seats for them", () => {
    const sees = JSON.stringify(largeAppDocument().policy.sees);
    for (const variant of ['"own":true', '"via":"assignees"', '"where":', '"follows":"about"', '"reachedFrom":', '"hide":["email"]']) expect(sees).toContain(variant);
    expect(Object.keys(largeAppSeats()).sort()).toEqual(["admin", "agentA", "guest", "reader", "staffA", "staffB"]);
  });
});

describe("the large-app suite's run", () => {
  const nightly = readFileSync(resolve(workflows, "nightly.yml"), "utf8");

  it("runs every night at 100,000 and 1,000,000 records, and keeps its verdict", () => {
    const job = nightly.slice(nightly.indexOf("\n  large-apps:"), nightly.indexOf("\n  engines:"));
    expect(job).toContain("run: node scripts/large-apps.mjs\n");
    expect(job).toContain("path: docs/large-apps.json");
    expect(job).toMatch(/timeout-minutes: \d+/);
    expect(readFileSync(resolve(root, "scripts/large-apps.mjs"), "utf8")).toContain('option("sizes", "100k,1m")');
  });

  it("is run by no other workflow, so a pull request never waits on it", () => {
    const others = readdirSync(workflows).filter((name) => name.endsWith(".yml") && name !== "nightly.yml");
    expect(others.filter((name) => readFileSync(resolve(workflows, name), "utf8").includes("large-apps.mjs"))).toEqual([]);
  });
});

/** The comments the edits add after the records are made, in the ops past the records asked: counted from the log itself. */
function countCommentsAdded(records: number): number {
  return largeAppLog({ records, ops: records + 500 })
    .slice(records)
    .filter((op: { primitives: { op: string }[] }) => op.primitives.some((primitive) => primitive.op === "add-node")).length;
}
