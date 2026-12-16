import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { diagnose } from "../../src/cli/doctor.js";
import { main } from "../../src/cli/index.js";
import { migrationFindings } from "../../src/cli/migrate.js";

/*
 * A MIGRATION THAT IS DUE IS SAID WHERE A PERSON LOOKS (Graview HQ
 * feature:f-graview-migrate): `graview doctor` when something will not
 * start, `graview check` on every change, and the help, each naming the
 * command that does it.
 */

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});
function product(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "graview-due-"));
  made.push(dir);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}
async function said(argv: string[]): Promise<{ code: number; out: string }> {
  let out = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => ((out += String(chunk)), true));
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => ((out += String(chunk)), true));
  const code = await main(argv);
  vi.restoreAllMocks();
  return { code, out };
}

const FORMAT_1 = `${JSON.stringify({ format: "graview-document", formatVersion: 1, name: "Shop", kinds: { item: { fields: { label: { type: "string" } } } }, lenses: [{ name: "reach", title: "Who may do what", on: "item" }] }, null, 2)}\n`;
const IN_CODE = `export const app = defineApp({ lenses: [{ name: "reach", title: "Who may do what", on: "user" }] });\n`;

describe("graview doctor", () => {
  it("says a format-1 declaration is upgraded only in memory, and to run graview migrate", () => {
    const dir = product({ "package.json": "{}", "app.json": FORMAT_1 });
    const finding = diagnose(dir).find((one) => one.says.startsWith("app.json is format version 1"));
    expect(finding?.level).toBe("note");
    expect(finding?.fix).toBe("Run the product's own graview migrate, which rewrites it in format 2 (graview migrate --dry-run shows the diff first).");
  });

  it("says a source file in a shape this release changed as a problem, and to run graview migrate", () => {
    const dir = product({ "package.json": "{}", "src/domain/app.ts": IN_CODE });
    const finding = diagnose(dir).find((one) => one.says.startsWith("src/domain/app.ts says shapes this release changed"));
    expect(finding).toMatchObject({ level: "problem", says: "src/domain/app.ts says shapes this release changed (format-2 (0.3.0)), in 1 place." });
    expect(finding?.fix).toMatch(/^Run graview migrate: it rewrites what it can and names each change to make by hand/);
  });

  it("says nothing of a migration in a product whose core is another release, which this graview's migrations would not suit", () => {
    const dir = product({ "package.json": "{}", "node_modules/@graview/core/package.json": `{ "name": "@graview/core", "version": "0.0.1" }`, "src/domain/app.ts": IN_CODE });
    expect(diagnose(dir).some((one) => one.says.includes("shapes this release changed"))).toBe(false);
  });

  it("says nothing of a migration once none is due", () => {
    const dir = product({ "package.json": "{}", "src/domain/app.ts": `export const app = defineApp({ viewItems: [] });\n` });
    expect(diagnose(dir).some((one) => /graview migrate/.test(`${one.says} ${one.fix ?? ""}`))).toBe(false);
  });

});

describe("graview's help", () => {
  it("lists graview migrate and says doctor names it", async () => {
    const help = (await said(["--help"])).out;
    expect(help).toContain("graview migrate [<dir>] [--document <file>] [--check] [--dry-run]");
    expect(help).toMatch(/graview doctor[\s\S]*whether graview migrate is due/);
  });
});

describe("graview check", () => {
  it("passes a format-1 document and warns that it is due graview migrate, naming the command", async () => {
    const dir = product({ "package.json": "{}", "app.json": FORMAT_1 });
    const file = join(dir, "app.json");
    const result = await said(["check", "--document", file, "--json"]);
    expect(result.code).toBe(0);
    const findings = (JSON.parse(result.out) as { findings: { code: string; severity: string; fix?: string }[] }).findings;
    const due = findings.find((one) => one.code === "migration-due");
    expect(due?.severity).toBe("warning");
    expect(due?.fix).toBe(`run graview migrate --document ${file}, which rewrites it in place (--dry-run shows the diff first)`);
  });

  it("warns of a module's project that says a shape this release changed", () => {
    const dir = product({ "package.json": "{}", "src/domain/app.ts": IN_CODE });
    const [finding] = migrationFindings(dir);
    expect(finding).toMatchObject({ severity: "warning", code: "migration-due", where: "src/domain/app.ts:1" });
    expect(finding!.fix).toMatch(/^run graview migrate .*: it names each change to make by hand, with the text to write$/);
  });
});
