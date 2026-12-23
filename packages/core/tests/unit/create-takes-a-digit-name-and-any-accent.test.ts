import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { create, type CreateIo } from "../../src/cli/create.js";
import { scaffoldProject, validateScaffoldOptions } from "../../src/scaffold/index.js";

/**
 * Graview HQ feature:f-create-digit-names-and-any-accent. A site made on
 * 0.3.6 for "109 Colleton Lane" in a gold accent did not build: the name
 * became `109ColletonLaneApp`, which is not an identifier, and the gold
 * shares a hue with the default warning color, so the brand the project
 * derives threw before its agent docs were written.
 */

const fixture = resolve(import.meta.dirname, "../document/fixtures/vendor-shortlist.template.json");
const template = JSON.parse(readFileSync(fixture, "utf8")) as { title: string; document: Record<string, unknown> };
const core = pathToFileURL(resolve(import.meta.dirname, "../../src/index.ts")).href;

const GOLD = "#d9b26f";
const STREET = "109 Colleton Lane";

function parseProblems(path: string, text: string): readonly string[] {
  const kind = path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind);
  const diagnostics = (source as unknown as { parseDiagnostics: readonly ts.Diagnostic[] }).parseDiagnostics;
  return diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "));
}

let scratch: string;
beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "graview-digit-accent-"));
});
afterEach(() => {
  rmSync(scratch, { recursive: true, force: true });
});

/** Runs a generated module as written, its `@graview/core` this checkout's, its `./app.js` the stand-in given. */
async function runGenerated(text: string, app?: string): Promise<Record<string, unknown>> {
  const js = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  if (app !== undefined) writeFileSync(join(scratch, "app.mjs"), app);
  const file = join(scratch, `module-${Math.random().toString(36).slice(2)}.mjs`);
  writeFileSync(file, js.replace(/from "@graview\/core"/g, `from ${JSON.stringify(core)}`).replace(/from "\.\/app\.js"/g, 'from "./app.mjs"'));
  return (await import(pathToFileURL(file).href)) as Record<string, unknown>;
}

describe("a name that starts with a digit", () => {
  for (const withTemplate of [false, true]) {
    it(`is written into identifiers that start with a letter, and every file parses${withTemplate ? ", made from a template" : ""}`, () => {
      expect(validateScaffoldOptions({ name: STREET })).toEqual([]);
      const project = scaffoldProject({ name: STREET, ...(withTemplate ? { template: template as never } : {}) });
      for (const file of project.files) {
        if (!/\.(ts|tsx|mts)$/.test(file.path)) continue;
        expect({ path: file.path, problems: parseProblems(file.path, file.contents) }).toEqual({ path: file.path, problems: [] });
        expect({ path: file.path, digitFirst: file.contents.match(/\b\d+ColletonLane\w*/g) ?? [] }).toEqual({ path: file.path, digitFirst: [] });
      }
      const app = project.files.find((f) => f.path === "src/domain/app.ts")!.contents;
      expect(app).toMatch(/\bapp109ColletonLaneApp\b/);
      // The name people read is left alone.
      expect(project.files.find((f) => f.path === "index.html")!.contents).toContain(STREET);
    });
  }
});

describe("an accent that shares a hue with the warning color", () => {
  it("is taken by the brand the project writes, which derives both schemes without throwing", async () => {
    expect(validateScaffoldOptions({ name: "Colleton Lane", accent: GOLD })).toEqual([]);
    const project = scaffoldProject({ name: "Colleton Lane", accent: GOLD });
    const brand = project.files.find((f) => f.path === "src/domain/brand.ts")!.contents;
    const made = await runGenerated(brand);
    const written = made["colletonLaneBrand"] as { name: string; schemes: { light: { accent: string }; dark: unknown } };
    expect(written.name).toBe("Colleton Lane");
    expect(written.schemes.light).toBeDefined();
    expect(written.schemes.dark).toBeDefined();
  });

  it("is taken by the brand a project made from a template writes, when its document declares none", async () => {
    const project = scaffoldProject({ name: "Colleton Lane", accent: GOLD, template: template as never });
    const brand = project.files.find((f) => f.path === "src/domain/brand.ts")!.contents;
    const made = await runGenerated(brand, `export const colletonLaneApp = { name: "Colleton Lane" };\n`);
    const written = made["colletonLaneBrand"] as { name: string; schemes: { light: unknown; dark: unknown } };
    expect(written.name).toBe("Colleton Lane");
    expect(written.schemes.light).toBeDefined();
  });
});

describe("an accent no scheme derives from", () => {
  it("is refused before any file is written, with a shade that is taken", () => {
    for (const accent of ["#000000", "#88ff22", "#113388"]) {
      const [problem, ...more] = validateScaffoldOptions({ name: "Colleton Lane", accent });
      expect(more).toEqual([]);
      expect(problem).toContain(accent);
      const shade = /(#[0-9a-f]{6}) would pass\./.exec(problem ?? "")?.[1];
      expect(shade).toBeDefined();
      expect(validateScaffoldOptions({ name: "Colleton Lane", accent: shade! })).toEqual([]);
    }
  });
});

describe("what create says at the end", () => {
  it("names the address the written main.tsx mounts the routed face at", async () => {
    const out: string[] = [];
    const io: CreateIo = { stdout: (text) => void out.push(text), stderr: () => undefined, run: () => true, ask: () => undefined };
    const cwd = process.cwd();
    process.chdir(scratch);
    try {
      expect(await create(["lane", "--name", STREET, "--accent", GOLD, "--port", "5300", "--pm", "npm", "--no-install", "--no-git"], io)).toBe(0);
    } finally {
      process.chdir(cwd);
    }
    const main = readFileSync(join(scratch, "lane/src/main.tsx"), "utf8");
    expect(main).not.toMatch(/(?<![\w.])\/pages\b/);
    const said = out.join("");
    expect(said).not.toMatch(/(?<![\w.])\/pages\b/);
    expect(said).toMatch(/# the routed face, at http:\/\/localhost:5300\/\n/);
  });
});
