import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { migrateCommand } from "@graview/core/cli";
import { toDocument } from "@graview/core/document";
import { rotaApp } from "@graview/rota";
import { seedbedApp } from "@graview/seedbed";
import { todoApp } from "@graview/todo";
import { afterEach, describe, expect, it, vi } from "vitest";

/*
 * `graview migrate` ON A REAL FORMAT-1 APP (Graview HQ feature:f-graview-migrate).
 *
 * Each example app's declaration as 0.2 wrote it — format 1, kept at
 * `packages/core/tests/document/fixtures/format-1/<app>.json` from the build
 * before format 2 — is a product's app.json that has not been migrated.
 * `graview migrate` rewrites it into what the example declares today, in
 * format 2, with one difference it is right to make: a picture whose kind
 * its bindings name says that kind as `of`, which the upgrade spells out
 * and the examples' code leaves to be read from the bindings.
 */

type Json = Record<string, any>;
const root = resolve(import.meta.dirname, "..");
const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

function run(argv: string[]): { code: number; out: string } {
  let out = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => ((out += String(chunk)), true));
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => ((out += String(chunk)), true));
  const code = migrateCommand(argv);
  vi.restoreAllMocks();
  return { code, out };
}

/** A product whose app.json is the example as format 1 said it. */
function formatOneProduct(name: string): { dir: string; file: string; text: string } {
  const dir = mkdtempSync(join(tmpdir(), `graview-migrate-${name}-`));
  made.push(dir);
  const { document } = JSON.parse(readFileSync(resolve(root, `packages/core/tests/document/fixtures/format-1/${name}.json`), "utf8")) as { document: Json };
  const text = `${JSON.stringify(document, null, 2)}\n`;
  writeFileSync(join(dir, "package.json"), `{ "name": "${name}" }\n`);
  writeFileSync(join(dir, "app.json"), text);
  return { dir, file: join(dir, "app.json"), text };
}

/** A view without the `of` the upgrade spells out where the example's code leaves it to its bindings. */
function withoutSpelledOutOf(migrated: Json, now: Json): Json {
  const copy = structuredClone(migrated);
  const declared = new Map(((now["views"]?.["items"] ?? []) as Json[]).map((item) => [item["id"], item]));
  for (const item of (copy["views"]?.["items"] ?? []) as Json[]) {
    const theirs = declared.get(item["id"]);
    if (theirs && theirs["of"] === undefined && item["of"] !== undefined) {
      // Only where the bindings already name that kind: nothing is said that was not said before.
      expect(Object.keys(item["bindings"] ?? {}), `${String(item["id"])}'s of`).toContain(item["of"]);
      delete item["of"];
    }
  }
  return copy;
}

describe("graview migrate on an example app's format-1 app.json", () => {
  for (const [name, app] of [["todo", todoApp], ["rota", rotaApp], ["seedbed", seedbedApp]] as const) {
    describe(name, () => {
      it("fails --check, writing nothing, while the migration is due", () => {
        const { dir, file, text } = formatOneProduct(name);
        const said = run(["--check", dir]);
        expect(said.code).toBe(1);
        expect(said.out).toContain("✗ app.json: due format-2 (0.3.0); graview migrate rewrites it");
        expect(readFileSync(file, "utf8")).toBe(text);
      });

      it("prints the rewrite as a diff on --dry-run, and writes nothing", () => {
        const { dir, file, text } = formatOneProduct(name);
        const said = run(["--dry-run", dir]);
        expect(said.code).toBe(0);
        expect(said.out).toContain('-  "formatVersion": 1,\n');
        expect(said.out).toContain('+  "formatVersion": 2,\n');
        expect(said.out).toContain("Nothing was written.");
        expect(readFileSync(file, "utf8")).toBe(text);
      });

      it("rewrites it into what the example declares now, but for the of a picture's bindings already name", () => {
        const { dir, file } = formatOneProduct(name);
        const said = run([dir]);
        expect(said.code, said.out).toBe(0);
        expect(said.out).toContain("✓ app.json: rewritten — format-2 (0.3.0)");
        const migrated = JSON.parse(readFileSync(file, "utf8")) as Json;
        const now = toDocument(app as never).document as Json;
        expect(withoutSpelledOutOf(migrated, now)).toEqual(now);
        // Written as the framework writes JSON: two spaces, its keys in the order they were, a final newline.
        expect(readFileSync(file, "utf8")).toBe(`${JSON.stringify(migrated, null, 2)}\n`);
      });

      it("changes nothing a second time, and passes --check after", () => {
        const { dir, file } = formatOneProduct(name);
        run([dir]);
        const once = readFileSync(file, "utf8");
        const again = run([dir]);
        expect(again.code).toBe(0);
        expect(again.out).toMatch(/^✓ nothing is due/);
        expect(readFileSync(file, "utf8")).toBe(once);
        expect(run(["--check", dir]).code).toBe(0);
      });
    });
  }
});
