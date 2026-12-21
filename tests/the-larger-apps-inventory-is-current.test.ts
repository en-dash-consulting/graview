import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { inventory, ORACLE_TEST } from "../scripts/lib/larger-apps-inventory.mjs";
import { surfacesFor } from "./large-apps/surfaces.js";

/*
 * THE LARGER-APPS INVENTORY IS CURRENT (Graview HQ feature:f-large-app-suite;
 * docs/larger-apps.md, "How many builders work on it", item 3).
 *
 * `docs/larger-apps-inventory.json` holds one row per consumer that reads
 * the whole app: the design's section 3, and the census made from the code.
 * Each row is a unit of 0.4 work a builder holds under a lease, so a row
 * must point at code that is there, and name an oracle surface that is
 * there. Behind the code, it is written again here, and CI fails until the
 * new one is committed.
 */
const root = resolve(__dirname, "..");
const file = resolve(root, "docs/larger-apps-inventory.json");
const made = inventory();
type Row = { id: string; file: string; function: string; status: string; oracle: string | null; answer?: string; source: string };

describe("the larger-apps inventory", () => {
  it("points every row at a file that is there, and every design row at a function written in it", () => {
    const rows = made.rows as Row[];
    const missing = rows.filter((row) => !existsSync(resolve(root, row.file))).map((row) => `${row.id}: ${row.file}`);
    expect(missing).toEqual([]);
    const unnamed = rows
      .filter((row) => row.source === "design" && row.function !== "(module)" && !row.file.match(/\/src$/) && !row.function.includes("("))
      .filter((row) => !readFileSync(resolve(root, row.file), "utf8").includes(row.function.split(".").pop()!))
      .map((row) => `${row.id}: ${row.function} in ${row.file}`);
    expect(unnamed).toEqual([]);
  });

  it("gives every row an id of its own, a status, and an oracle the suite holds or none", () => {
    const rows = made.rows as Row[];
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
    expect(rows.every((row) => row.status === "open")).toBe(true);
    const surfaces = surfacesFor(0).map((surface) => `${ORACLE_TEST} › ${surface.name}`);
    expect(rows.filter((row) => row.oracle !== null && !surfaces.includes(row.oracle)).map((row) => row.id)).toEqual([]);
    // Every surface the oracle holds is some design row's.
    expect(surfaces.filter((surface) => !rows.some((row) => row.source === "design" && row.oracle === surface))).toEqual([]);
    for (const row of rows.filter((one) => one.source === "design")) expect(row.answer, row.id).toMatch(/^[a-f](, [a-f])*$/);
  });

  it("is the inventory the code and the design make today", () => {
    const kept = existsSync(file) ? readFileSync(file, "utf8") : "";
    const now = `${JSON.stringify(made, null, 2)}\n`;
    if (kept !== now && !process.env["CI"]) writeFileSync(file, now);
    expect(kept === now || !process.env["CI"] ? "current" : "docs/larger-apps-inventory.json is behind: run node scripts/larger-apps-inventory.mjs and commit it").toBe("current");
  });
});
