import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addOnCommand, carriedAddOns, namedStarter, STARTERS_DIR, type AddOnIo } from "../../src/cli/add-on.js";
import { create, type CreateIo } from "../../src/cli/create.js";
import { main } from "../../src/cli/index.js";
import { compileDocument, instantiateTemplate, templateFindings } from "../../src/check.js";
import { readGraviewTemplate } from "../../src/document/graview-template.js";
import { mergeAddOn, readAddOn } from "../../src/scaffold/add-on.js";
import { Store } from "../../src/index.js";
import { mkdirSync } from "node:fs";

/**
 * Graview HQ feature:f-software-factory-starter-devkit. The dev kit is primed
 * for a software project's loop: one trim starter, a graview-template the CLI
 * carries by name and Graview Cloud lists as it stands, and add-ons taken one
 * command at a time, each bringing its kinds, acts and rules into the
 * declaration and its skill into the project only when it is taken.
 */
const TRIM_KINDS = ["request", "feature", "release", "brief", "job", "job-run"];
const starterFile = resolve(STARTERS_DIR, "software-factory/software-factory.template.json");
const starterText = readFileSync(starterFile, "utf8");
const starter = JSON.parse(starterText) as { id: string; document: { kinds: Record<string, { fields?: Record<string, unknown>; edges?: Record<string, unknown>; computed?: Record<string, unknown> }>; acts: Record<string, unknown>; rules: Record<string, unknown> } };
const addOns = carriedAddOns().filter((one) => one.addOn.starter === "software-factory");

let scratch: string;
let cwd: string;
beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "graview-software-factory-"));
  cwd = process.cwd();
  process.chdir(scratch);
});
afterEach(() => {
  process.chdir(cwd);
  rmSync(scratch, { recursive: true, force: true });
});

function createIo() {
  const out: string[] = [];
  const err: string[] = [];
  const handle: CreateIo = { stdout: (t) => void out.push(t), stderr: (t) => void err.push(t), run: () => true, ask: () => undefined };
  return { handle, out: () => out.join(""), err: () => err.join("") };
}

function addOnIo() {
  const out: string[] = [];
  const err: string[] = [];
  const handle: AddOnIo = { stdout: (t) => void out.push(t), stderr: (t) => void err.push(t) };
  return { handle, out: () => out.join(""), err: () => err.join("") };
}

/** `graview check --document <file>`, quietly: its exit code and what it printed. */
async function check(file: string): Promise<{ code: number; said: string }> {
  const chunks: string[] = [];
  const spy = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    chunks.push(String(chunk));
    return true;
  });
  try {
    const code = await main(["check", "--document", file]);
    return { code, said: chunks.join("") };
  } finally {
    spy.mockRestore();
  }
}

async function factory(): Promise<string> {
  const t = createIo();
  expect(await create(["factory", "--template", "software-factory", "--space", "acme", "--no-install", "--no-git"], t.handle)).toBe(0);
  expect(t.err()).toBe("");
  // The commands run from inside the project, as a person runs them.
  process.chdir(resolve(scratch, "factory"));
  return process.cwd();
}

const declarationOf = (project: string) => JSON.parse(readFileSync(resolve(project, "src/domain/app.json"), "utf8")) as typeof starter.document;

describe("graview create --template software-factory", () => {
  it("makes a project from the starter the CLI carries by name, with the trim kinds only, which passes graview check", async () => {
    expect(namedStarter("software-factory")).toBe(starterFile);
    const project = await factory();
    const declared = declarationOf(project);
    expect(Object.keys(declared.kinds)).toEqual(TRIM_KINDS);
    expect(JSON.parse(readFileSync(resolve(project, "template.json"), "utf8")).id).toBe("software-factory");
    const checked = await check(resolve(project, "src/domain/app.json"));
    expect(checked.said).toContain("checks clean");
    expect(checked.code).toBe(0);
    // No add-on's skill is written up front.
    expect(existsSync(resolve(project, ".claude/skills"))).toBe(false);
  });

  it("opens on the starter's floor: its view written into views/, drawn as the home and run by the project's check", async () => {
    const project = await factory();
    const source = readFileSync(resolve(STARTERS_DIR, "software-factory/views/software-factory/floor.js"), "utf8");
    expect(readFileSync(resolve(project, "views/floor.js"), "utf8")).toBe(source);
    const manifest = JSON.parse(readFileSync(resolve(project, "views/floor.manifest.json"), "utf8")) as { name: string; attach: string; reads: { kinds: string[] } };
    expect(manifest).toMatchObject({ name: "floor", attach: "home", cardinality: "many" });
    expect(manifest.reads.kinds).toEqual(TRIM_KINDS);
    const views = readFileSync(resolve(project, "src/ui/views.tsx"), "utf8");
    expect(views).toContain('import view1Source from "../../views/floor.js?raw";');
    expect(views).toContain("registerWorkerView(");
    expect(readFileSync(resolve(project, "src/raw.d.ts"), "utf8")).toContain('declare module "*?raw"');
    const scripts = (JSON.parse(readFileSync(resolve(project, "package.json"), "utf8")) as { scripts: Record<string, string> }).scripts;
    expect(scripts["check"]).toContain("graview view check views/floor.js --app ./dist/domain/app.js --manifest views/floor.manifest.json");
    expect(scripts["verify"]).toMatch(/(pnpm|npm run) check/);
  });

  it("takes the starter by name even beside a folder called that", async () => {
    mkdirSync(resolve(scratch, "software-factory"));
    const t = createIo();
    expect(await create(["factory", "--template", "software-factory", "--no-install", "--no-git"], t.handle)).toBe(0);
    expect(t.err()).toBe("");
  });

  it("says a name that is neither a file nor a starter, and names the starters there are", async () => {
    const t = createIo();
    expect(await create(["factory", "--template", "no-such-starter", "--no-install", "--no-git"], t.handle)).toBe(2);
    expect(t.err()).toContain("neither a file nor a starter");
    expect(t.err()).toContain("software-factory");
  });
});

describe("the starter's template file", () => {
  it("validates as a graview-template that Graview Cloud can list unchanged", () => {
    const raw = JSON.parse(starterText) as unknown;
    const read = readGraviewTemplate(raw);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    // Read as Cloud reads it, nothing is added, dropped or defaulted: the file is the template as it stands.
    expect(read.template).toEqual(raw);
    expect(templateFindings(raw)).toEqual([]);
    const made = instantiateTemplate(raw);
    expect(made.ok).toBe(true);
    expect(compileDocument(starter.document).ok).toBe(true);
  });

  it("keeps its examples generic and carries no add-on's words", () => {
    for (const { addOn } of addOns) {
      if (addOn.skill) expect(starterText).not.toContain(addOn.skill);
    }
  });
});

/**
 * Graview HQ feature:f-fold-reopens-shipped-feature. A request folded into a
 * feature that has shipped reopens it: the feature goes back to building in
 * the same act, so the request is answered by the feature it is about rather
 * than by a duplicate filed beside it. A feature not yet shipped keeps its
 * stage, and the release that shipped it is not called untrue for it.
 */
describe("the starter's fold-into", () => {
  function storeWith(stage: string) {
    const compiled = compileDocument(starter.document);
    if (!compiled.ok) throw new Error("the starter does not compile");
    const app = compiled.app;
    const snapshot = {
      nodes: [
        { id: "r1", kind: "request", name: "Export as PDF", type: "request", status: "open" },
        { id: "f1", kind: "feature", name: "Export", stage },
        { id: "v1", kind: "release", name: "1.0", state: "published" },
      ],
      edges: [{ kind: "ships", from: "v1", to: "f1" }],
    };
    const store = new Store({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: snapshot as never });
    store.apply({ name: "fold-into", args: { id: "r1", to: "f1" } }, { author: { kind: "human" as const, id: "ann", roles: ["owner"] } });
    const field = (id: string, name: string) => (store.graph.getNode(id) as unknown as Record<string, unknown> | undefined)?.[name];
    return { store, field };
  }

  it("folds a request into a shipped feature and puts that feature back to building in the same act", () => {
    const { store, field } = storeWith("shipped");
    expect(field("f1", "stage")).toBe("building");
    expect(field("r1", "status")).toBe("accepted");
    expect(store.graph.allEdges().some((e) => e.kind === "became" && e.from === "r1" && e.to === "f1")).toBe(true);
    expect(store.log.length).toBe(1);
  });

  it("leaves the stage of a feature that has not shipped as it was", () => {
    for (const stage of ["considering", "planned", "building"]) expect(storeWith(stage).field("f1", "stage")).toBe(stage);
  });

  it("does not call the release that shipped a reopened feature untrue, nor its request still waiting", () => {
    const broken = storeWith("shipped").store.violations().map((v) => v.invariant);
    expect(broken).not.toContain("notes-tell-the-truth");
    expect(broken).not.toContain("delivered-when-shipped");
    // Published notes that list a feature nobody has built yet are still untrue.
    expect(storeWith("planned").store.violations().map((v) => v.invariant)).toContain("notes-tell-the-truth");
  });
});

describe.each(addOns.map((one) => [one.addOn.id, one] as const))("the %s add-on", (id, { addOn, folder }) => {
  it("is not in the starter alone: none of its kinds, fields, acts, rules or skill text", () => {
    const kinds = (addOn.document["kinds"] ?? {}) as Record<string, { noun?: string; fields?: object; edges?: object; computed?: object }>;
    for (const [kind, spec] of Object.entries(kinds)) {
      if (spec.noun !== undefined) {
        expect(starter.document.kinds[kind], `kind ${kind}`).toBeUndefined();
        continue;
      }
      for (const map of ["fields", "edges", "computed"] as const) {
        for (const name of Object.keys(spec[map] ?? {})) expect(starter.document.kinds[kind]?.[map]?.[name], `${kind}.${map}.${name}`).toBeUndefined();
      }
    }
    for (const act of Object.keys((addOn.document["acts"] ?? {}) as object)) expect(starter.document.acts[act], `act ${act}`).toBeUndefined();
    for (const rule of Object.keys((addOn.document["rules"] ?? {}) as object)) expect(starter.document.rules[rule], `rule ${rule}`).toBeUndefined();
    if (addOn.skill) {
      const skill = readFileSync(resolve(folder, "SKILL.md"), "utf8");
      expect(skill).toMatch(new RegExp(`^---\\nname: ${addOn.skill}\\n`));
      expect(starterText).not.toContain(skill.split("\n").slice(5, 8).join("\n"));
    }
    // Taken into the starter, it brings something: it is not already there.
    const merged = mergeAddOn(starter.document, addOn);
    expect(merged.ok && merged.added.length).toBeGreaterThan(0);
  });

  it(`is taken with one command, writes its skill, and leaves graview check passing`, async () => {
    const project = await factory();
    const t = addOnIo();
    expect(await addOnCommand([id], t.handle)).toBe(0);
    expect(t.err()).toBe("");
    expect(t.out()).toContain("compiles and checks clean");
    const declared = declarationOf(project);
    for (const kind of Object.keys((addOn.document["kinds"] ?? {}) as object)) expect(declared.kinds[kind], `kind ${kind}`).toBeDefined();
    for (const act of Object.keys((addOn.document["acts"] ?? {}) as object)) expect(declared.acts[act], `act ${act}`).toBeDefined();
    if (addOn.skill) {
      for (const into of [".claude/skills", ".agents/skills"]) {
        expect(readFileSync(resolve(project, into, addOn.skill, "SKILL.md"), "utf8")).toBe(readFileSync(resolve(folder, "SKILL.md"), "utf8"));
      }
    }
    const checked = await check(resolve(project, "src/domain/app.json"));
    expect(checked.code).toBe(0);
    // Taken twice, nothing moves.
    const before = readFileSync(resolve(project, "src/domain/app.json"), "utf8");
    expect(await addOnCommand([id], addOnIo().handle)).toBe(0);
    expect(readFileSync(resolve(project, "src/domain/app.json"), "utf8")).toBe(before);
  });
});

describe("the workers add-on and the floor", () => {
  it("tells the starter's floor to read the leases it brings, once", async () => {
    const project = await factory();
    const t = addOnIo();
    expect(await addOnCommand(["workers"], t.handle)).toBe(0);
    expect(t.out()).toContain("views/floor.manifest.json");
    const manifest = JSON.parse(readFileSync(resolve(project, "views/floor.manifest.json"), "utf8")) as { reads: { kinds: string[] } };
    expect(manifest.reads.kinds).toEqual([...TRIM_KINDS, "lease"]);
    const before = readFileSync(resolve(project, "views/floor.manifest.json"), "utf8");
    expect(await addOnCommand(["workers"], addOnIo().handle)).toBe(0);
    expect(readFileSync(resolve(project, "views/floor.manifest.json"), "utf8")).toBe(before);
  });

  it("refuses an add-on whose views say anything but what they read", () => {
    const workers = addOns.find((one) => one.addOn.id === "workers")!.addOn;
    expect(readAddOn({ ...workers, views: { floor: { reads: { kinds: ["lease"] } } } }).ok).toBe(true);
    expect(readAddOn({ ...workers, views: { floor: { acts: ["take-lease"] } } }).ok).toBe(false);
    expect(readAddOn({ ...workers, views: { Floor: { reads: { kinds: ["lease"] } } } }).ok).toBe(false);
  });
});

describe("the workers add-on's leases", () => {
  it("let exactly one worker hold a resource, however many leases name it, until it is released", async () => {
    const project = await factory();
    expect(await addOnCommand(["workers"], addOnIo().handle)).toBe(0);
    const compiled = compileDocument(declarationOf(project));
    if (!compiled.ok) throw new Error("the declaration does not compile");
    const app = compiled.app;
    const store = new Store({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}) });
    const author = { kind: "agent" as const, id: "w1", roles: ["owner"] };
    const until = new Date(Date.now() + 3_600_000).toISOString();
    store.apply({ name: "add-lease", args: { what: "feature:f-1" } }, { author });
    // A second lease for the same resource can be made (a creating act has no record to judge); it never holds the resource twice.
    store.apply({ name: "add-lease", args: { what: "feature:f-1" } }, { author });
    const [first, second] = store.graph.allNodes().filter((n) => n.kind === "lease").map((n) => n.id);
    expect(first).toBe("lease:feature-f-1");
    // Made free: nobody holds a lease that take-lease did not give.
    expect(store.graph.allNodes().every((n) => n.kind !== "lease" || (n as { holder?: string }).holder === undefined)).toBe(true);
    store.apply({ name: "take-lease", args: { id: first, by: "w1", until } }, { author });
    expect(() => store.apply({ name: "take-lease", args: { id: first, by: "w2", until } }, { author })).toThrow(/held now/);
    expect(() => store.apply({ name: "take-lease", args: { id: second, by: "w2", until } }, { author })).toThrow(/held now/);
    expect(() => store.apply({ name: "renew-lease", args: { id: first, by: "w2", until } }, { author })).toThrow(/not held by w2/);
    // A held lease cannot be moved to another resource, which would free the duplicate.
    expect(() => store.apply({ name: "rename-lease", args: { id: first, resource: "elsewhere" } }, { author })).toThrow(/held by w1/);
    expect(() => store.apply({ name: "edit-lease", args: { id: first, resource: "elsewhere" } }, { author })).toThrow();
    store.apply({ name: "release-lease", args: { id: first, by: "w1" } }, { author });
    store.apply({ name: "take-lease", args: { id: first, by: "w2", until } }, { author });
  });

  it("refuse a lease made already held", async () => {
    const project = await factory();
    await addOnCommand(["workers"], addOnIo().handle);
    const act = (declarationOf(project).acts["add-lease"] ?? {}) as { args?: Record<string, unknown> };
    expect(Object.keys(act.args ?? {})).toEqual(["what"]);
  });
});

describe("graview add-on", () => {
  it("counts an add-on reworded in the project as taken, and takes what needs it", async () => {
    const project = await factory();
    await addOnCommand(["workers"], addOnIo().handle);
    const file = resolve(project, "src/domain/app.json");
    const declared = declarationOf(project) as Record<string, unknown> & { acts: Record<string, { description?: string }> };
    declared.acts["take-lease"]!.description = "Our own words for the lock.";
    writeFileSync(file, `${JSON.stringify(declared, null, 2)}\n`);
    const t = addOnIo();
    expect(await addOnCommand(["dev-sync"], t.handle)).toBe(0);
    expect(t.err()).toBe("");
    expect(declarationOf(project).acts["take-lease"]).toMatchObject({ description: "Our own words for the lock." });
    const listed = addOnIo();
    await addOnCommand(["--list"], listed.handle);
    expect(listed.out()).toMatch(/workers\s+taken/);
  });

  it("carries the four add-ons, and takes what one needs first", async () => {
    expect(addOns.map((one) => one.addOn.id)).toEqual(["dev-sync", "public-rules", "test-plans", "workers"]);
    const project = await factory();
    const t = addOnIo();
    expect(await addOnCommand(["dev-sync"], t.handle)).toBe(0);
    expect(t.out()).toContain("workers first, which dev-sync needs");
    expect(declarationOf(project).kinds["lease"]).toBeDefined();
    expect(existsSync(resolve(project, ".claude/skills/factory-leases/SKILL.md"))).toBe(true);
  });

  it("takes every add-on together and still checks clean", async () => {
    const project = await factory();
    for (const { addOn } of addOns) expect(await addOnCommand([addOn.id], addOnIo().handle)).toBe(0);
    expect((await check(resolve(project, "src/domain/app.json"))).code).toBe(0);
    expect(readdirSync(resolve(project, ".claude/skills")).sort()).toEqual(addOns.map((one) => one.addOn.skill).filter(Boolean).sort());
  });

  it("refuses, and writes nothing, when the app already has something else under one of its names", async () => {
    const project = await factory();
    const file = resolve(project, "src/domain/app.json");
    const declared = declarationOf(project) as Record<string, unknown> & { acts: Record<string, unknown> };
    declared.acts["add-rule"] = { title: "Add a house rule", creates: "job", description: "Something else entirely." };
    writeFileSync(file, `${JSON.stringify(declared, null, 2)}\n`);
    const before = readFileSync(file, "utf8");
    const t = addOnIo();
    expect(await addOnCommand(["public-rules"], t.handle)).toBe(1);
    expect(t.err()).toContain("acts.add-rule");
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(existsSync(resolve(project, ".claude/skills/factory-public-sync"))).toBe(false);
  });

  it("lists the add-ons and says which are taken", async () => {
    await factory();
    await addOnCommand(["test-plans"], addOnIo().handle);
    const t = addOnIo();
    expect(await addOnCommand(["--list"], t.handle)).toBe(0);
    expect(t.out()).toMatch(/test-plans\s+taken/);
    expect(t.out()).not.toMatch(/workers\s+taken/);
  });

  it("names the add-ons there are when asked for one that is not", async () => {
    await factory();
    const t = addOnIo();
    expect(await addOnCommand(["nightly"], t.handle)).toBe(2);
    expect(t.err()).toContain("dev-sync, public-rules, test-plans, workers");
  });
});
