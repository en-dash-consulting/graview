import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { migrateCommand, planProject } from "../../src/cli/migrate.js";
import { RESPELLED, upgradeDocument, UPGRADES } from "../../src/document/index.js";
import { handChanges, migrateDocument, MIGRATIONS, type Migration } from "../../src/migrate.js";

/*
 * `graview migrate` RUNS WHAT A REGISTRY SAYS (Graview HQ feature:f-graview-migrate).
 * Each breaking release adds one entry to MIGRATIONS: what it moves in a
 * declaration document, and what it names in a source file to change by
 * hand. Adding one is all it takes for the command, `graview doctor` and
 * `graview check` to run and say it.
 */

type Json = Record<string, any>;
const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "graview-migrate-"));
  made.push(dir);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}
/** The command run quietly, with what it said. */
function run(argv: string[], options: { migrations?: readonly Migration[] } = {}): { code: number; out: string; err: string } {
  let out = "";
  let err = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => ((out += String(chunk)), true));
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => ((err += String(chunk)), true));
  const code = migrateCommand(argv, options);
  vi.restoreAllMocks();
  return { code, out, err };
}

const fixtures = new URL("../document/fixtures/format-1/", import.meta.url);
const formatOne = readdirSync(fixtures).filter((file) => file.endsWith(".json")).map((file) => [file, (JSON.parse(readFileSync(new URL(file, fixtures), "utf8")) as { document: Json }).document] as const);
const document = (formatVersion: number, more: Json = {}): Json => ({ format: "graview-document", formatVersion, name: "Shop", kinds: { item: { fields: { label: { type: "string" } } } }, ...more });

/** A release that renames `name` to `title` in a document, and `oldName(` to `newName(` in code. */
const RENAME: Migration = {
  id: "title-not-name",
  since: "9.9.9",
  says: "An app says its title, not its name.",
  document: (doc) => {
    if (doc["format"] !== "graview-document" || !("name" in doc)) return undefined;
    const { name, ...rest } = doc;
    return { ...rest, title: name };
  },
  source: ({ text }) => [...text.matchAll(/\boldName\(/g)].map((match) => ({ line: text.slice(0, match.index).split("\n").length, says: "oldName() is newName() now.", write: "newName(" })),
};

describe("the migrations a release adds", () => {
  it("are run in the order the releases made them, and a step of the document format is one of them", () => {
    expect(MIGRATIONS.map((one) => one.id)).toEqual(["respelled-keys", "format-2", "one-menu"]);
    for (const from of Object.keys(UPGRADES).map(Number)) expect(MIGRATIONS.find((one) => one.formatFrom === from), `the step from format ${from}`).toBeDefined();
  });

  it("move every example app's format-1 declaration as reading it does: the same document upgradeDocument hands back", () => {
    for (const [file, doc] of formatOne) {
      const migrated = migrateDocument(doc);
      expect(migrated.applied, file).toContain("format-2");
      expect(migrated.document, file).toEqual(upgradeDocument(doc).document);
      expect(migrateDocument(migrated.document).applied, `${file}, a second time`).toEqual([]);
    }
  });

  it("write a key renamed within a format by its current name", () => {
    const { was, now } = RESPELLED.find((one) => one.where === "settings[]")!;
    const old = document(2, { settings: [{ id: "tone", title: "Tone", values: ["a"], [was]: "app" }] });
    const { document: moved, applied } = migrateDocument(old) as { document: Json; applied: string[] };
    expect(applied).toEqual(["respelled-keys"]);
    expect(moved["settings"][0]).toMatchObject({ [now]: "app" });
    expect(moved["settings"][0]).not.toHaveProperty(was);
  });
});

describe("a migration added by one entry in the registry", () => {
  const migrations = [...MIGRATIONS, RENAME];

  it("is run by graview migrate after the ones before it, on the documents and templates it is due, and named in the code it changes", () => {
    const dir = project({
      "package.json": "{}",
      "app.json": `${JSON.stringify(document(1), null, 2)}\n`,
      "starters/shop.template.json": `${JSON.stringify({ format: "graview-template", formatVersion: 1, title: "Shop", document: document(2) }, null, 2)}\n`,
      "src/app.ts": `import { oldName } from "./names.js";\n\nexport const label = oldName("shop");\n`,
    });
    const first = run([dir], { migrations });
    expect(first.code, first.out).toBe(1); // a change by hand is left
    const app = JSON.parse(readFileSync(join(dir, "app.json"), "utf8")) as Json;
    expect(app).toMatchObject({ formatVersion: 2, title: "Shop" });
    expect(app).not.toHaveProperty("name");
    const template = JSON.parse(readFileSync(join(dir, "starters/shop.template.json"), "utf8")) as Json;
    expect(template["document"]).toMatchObject({ title: "Shop" });
    expect(template["title"]).toBe("Shop");
    expect(first.out).toContain("✓ app.json: rewritten — format-2 (0.3.0), title-not-name (9.9.9)");
    expect(first.out).toContain("✓ starters/shop.template.json: rewritten — title-not-name (9.9.9)");
    expect(first.out).toContain("✗ src/app.ts: 1 change to make by hand");
    expect(first.out).toContain("title-not-name (9.9.9): An app says its title, not its name.");
    expect(first.out).toContain("line 3: oldName() is newName() now.");
  });

  it("is due nothing once it has run and its change by hand is made", () => {
    const dir = project({ "package.json": "{}", "app.json": `${JSON.stringify(document(2), null, 2)}\n`, "src/app.ts": `export const label = oldName("shop");\n` });
    expect(run([dir], { migrations }).code).toBe(1);
    writeFileSync(join(dir, "src/app.ts"), `export const label = newName("shop");\n`);
    const written = readFileSync(join(dir, "app.json"), "utf8");
    const again = run([dir], { migrations });
    expect(again.code).toBe(0);
    expect(again.out).toMatch(/^✓ nothing is due/);
    expect(readFileSync(join(dir, "app.json"), "utf8")).toBe(written);
    expect(run(["--check", dir], { migrations }).code).toBe(0);
  });

  it("is said by --list, after the ones before it", () => {
    const listed = run(["--list"], { migrations }).out;
    expect(listed.indexOf("format-2 (0.3.0)")).toBeLessThan(listed.indexOf("title-not-name (9.9.9)"));
  });

  it("names nothing in a source file that does not say what it changes", () => {
    expect(handChanges({ file: "a.ts", text: "export const x = newName();\n", kinds: [] }, migrations)).toEqual([]);
  });
});

describe("a declaration rewritten in place", () => {
  it("keeps the file's own indent and whether it ended in a newline", () => {
    const dir = project({ "package.json": "{}", "tabbed.json": JSON.stringify(document(1, { lenses: [{ name: "reach", title: "Who may do what", on: "user" }] }), null, "\t") });
    expect(run([dir]).code).toBe(0);
    const text = readFileSync(join(dir, "tabbed.json"), "utf8");
    expect(text).toMatch(/^\{\n\t"format"/);
    expect(text.endsWith("}")).toBe(true);
    expect(JSON.parse(text)).toMatchObject({ formatVersion: 2, views: { items: [{ id: "who-may-do-what", title: "Who may do what", of: "user", draws: "reach" }] } });
  });

  it("keeps the order of the keys it does not move", () => {
    const dir = project({ "package.json": "{}", "app.json": `${JSON.stringify(document(1, { roles: ["owner"], pages: { primary: ["item"] } }), null, 2)}\n` });
    run([dir]);
    expect(Object.keys(JSON.parse(readFileSync(join(dir, "app.json"), "utf8")) as Json)).toEqual(["format", "formatVersion", "name", "kinds", "roles", "pages"]);
  });

  it("is refused when a later Graview wrote it, and left as it was", () => {
    const later = `${JSON.stringify(document(99), null, 2)}\n`;
    const dir = project({ "package.json": "{}", "app.json": later });
    const said = run([dir]);
    expect(said.code).toBe(1);
    expect(said.out).toContain("✗ app.json: not migrated — it is format version 99, written by a later Graview");
    expect(readFileSync(join(dir, "app.json"), "utf8")).toBe(later);
  });

  it("reads no file under node_modules or dist, and no JSON that is not a declaration", () => {
    const old = `${JSON.stringify(document(1), null, 2)}\n`;
    const dir = project({ "package.json": "{}", "node_modules/x/app.json": old, "dist/app.json": old, "data.json": `{"formatVersion": 1}\n` });
    expect(planProject(dir).rewrites).toEqual([]);
  });
});
