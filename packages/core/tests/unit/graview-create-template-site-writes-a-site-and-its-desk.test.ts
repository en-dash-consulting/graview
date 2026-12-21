import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STARTERS_DIR } from "../../src/cli/add-on.js";
import { create, type CreateIo } from "../../src/cli/create.js";
import { main } from "../../src/cli/index.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { siteFaceFor } from "../../src/index.js";

/**
 * Graview HQ feature:f-site-starter-and-site-mode. `graview create --template
 * site` writes a public website kept as an app: one store, the design at `/`
 * drawn to a visitor with no bar and no theme stylesheet, and the owner's
 * desk at `/desk`, the derived pages. Every word on the page is a record:
 * page copy the owner changes from the desk, with no act of its own and no
 * warning from the checker. (`scripts/smoke-create.mjs` installs, builds,
 * serves and opens it.)
 */
let scratch: string;
let cwd: string;
beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "graview-site-"));
  cwd = process.cwd();
  process.chdir(scratch);
});
afterEach(() => {
  process.chdir(cwd);
  rmSync(scratch, { recursive: true, force: true });
});

async function made(): Promise<string> {
  const out: string[] = [];
  const err: string[] = [];
  const io: CreateIo = { stdout: (t) => void out.push(t), stderr: (t) => void err.push(t), run: () => true, ask: () => undefined };
  expect(await create(["harbor", "--template", "site", "--space", "acme", "--no-install", "--no-git"], io)).toBe(0);
  expect(err.join("")).toBe("");
  return resolve(scratch, "harbor");
}

async function check(file: string): Promise<{ code: number; said: string }> {
  const chunks: string[] = [];
  const spy = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    chunks.push(String(chunk));
    return true;
  });
  try {
    return { code: await main(["check", "--document", file]), said: chunks.join("") };
  } finally {
    spy.mockRestore();
  }
}

describe("graview create --template site", () => {
  it("is a starter the CLI carries by name, beside the software factory", () => {
    expect(existsSync(resolve(STARTERS_DIR, "site/site.template.json"))).toBe(true);
    expect(existsSync(resolve(STARTERS_DIR, "site/views/site/site.js"))).toBe(true);
  });

  it("writes a project whose main draws the design at / to a visitor and the desk at /desk to the owner, over one store", async () => {
    const project = await made();
    const main = readFileSync(resolve(project, "src/main.tsx"), "utf8");
    expect(main).toContain('const DESK = "/desk";');
    expect(main.match(/await openStore\(/g)).toHaveLength(1);
    expect(main).toContain("siteFaceFor(");
    // The theme only where the face says so; the desk mounted at its own base.
    expect(main).toMatch(/if \(face\.themed\) \{/);
    expect(main).toContain("basename: DESK");
    expect(main).not.toContain("three");
    // The design, registered as the home's view.
    expect(existsSync(resolve(project, "views/site.js"))).toBe(true);
    expect(readFileSync(resolve(project, "src/ui/views.tsx"), "utf8")).toContain("views/site.js?raw");
    const pkg = JSON.parse(readFileSync(resolve(project, "package.json"), "utf8")) as { dependencies?: Record<string, string> };
    expect(Object.keys(pkg.dependencies ?? {})).not.toContain("three");
  });

  it("declares a site whose visitors get the design alone and whose owner keeps the app's face", async () => {
    const project = await made();
    const document = JSON.parse(readFileSync(resolve(project, "src/domain/app.json"), "utf8"));
    const compiled = compileDocument(document);
    if (!compiled.ok) throw new Error("the starter's document does not compile");
    expect(siteFaceFor(compiled.app.pages, { kind: "visitor", id: "v", roles: ["visitor"] })).toMatchObject({ visitor: true, themed: false, mark: { href: "/desk" } });
    expect(siteFaceFor(compiled.app.pages, { kind: "human", id: "o", roles: ["owner"] })).toMatchObject({ visitor: false, themed: true });
  });

  it("checks clean: its page copy is changed by the owner with no act of its own and no warning", async () => {
    const project = await made();
    const said = await check(resolve(project, "src/domain/app.json"));
    expect(said.code).toBe(0);
    const document = JSON.parse(readFileSync(resolve(project, "src/domain/app.json"), "utf8"));
    expect(document.kinds.copy.content).toEqual({ editableBy: "owner" });
    expect(Object.values(document.acts as Record<string, { creates?: string; on?: string }>).some((act) => act.creates === "copy" || act.on === "copy")).toBe(false);
    const compiled = compileDocument(document);
    if (!compiled.ok) throw new Error("does not compile");
    expect(checkApp(compiled.app).findings.filter((finding) => finding.severity !== "note")).toEqual([]);
  });
});
