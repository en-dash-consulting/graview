import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FolderLook, ScanEvent } from "@graview/hub/runtime";

/*
 * A SCAN FINDS GRAVIEW APPS BY THEIR MANIFESTS ALONE (Graview HQ
 * feature:f-hub-manages-its-apps). It walks the folders it was given, as
 * deep as it was told and no deeper, past the folders no app lives in, and
 * reads a folder's package.json and app.json, never an app's code: the
 * person's press on "Add" is what runs a declaration, never the scan.
 */

const loaded = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock("@graview/core/cli", async (actual) => {
  const real = (await actual()) as Record<string, unknown>;
  return {
    ...real,
    loadApp: (...args: unknown[]) => {
      loaded.calls.push(String(args[0]));
      return (real["loadApp"] as (...a: unknown[]) => unknown)(...args);
    },
  };
});

const { lookAtFolder, scanForApps, SCAN_SKIPS } = await import("../../src/scan.js");
const { emptyRegistry } = await import("../../src/registry.js");

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "graview-hub-scan-")));
const marker = join(scratch, "a-declaration-ran");

const write = (path: string, text: string) => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
};
const DOCUMENT = (name: string, address?: string) => JSON.stringify({ format: "graview-document", formatVersion: 1, name, ...(address ? { address } : {}), kinds: { note: { noun: "note", plural: "notes", label: "{title}", fields: { title: { type: "string" } } } } });
/** An app in code whose declaration, were it ever run, would leave a mark. */
function codeApp(folder: string, options: { readonly address?: string; readonly name: string; readonly entry?: boolean }): void {
  write(join(folder, "package.json"), JSON.stringify({ name: `@someone/${options.name.toLowerCase()}`, dependencies: { "@graview/core": "^0.2.19" }, ...(options.entry ? { graview: { entry: "./dist/domain/app.js", data: "./data" } } : {}) }));
  const source = `import { writeFileSync } from "node:fs";\nwriteFileSync(${JSON.stringify(marker)}, "ran");\nexport const app = { name: "${options.name}",${options.address ? ` address: "${options.address}",` : ""} schema: {} };\n`;
  write(join(folder, "src", "domain", "app.ts"), `export const app = defineApp({\n  name: "${options.name}",\n${options.address ? `  address: "${options.address}",\n` : ""}  schema,\n});\n`);
  write(join(folder, "dist", "domain", "app.js"), source);
}

async function scan(options: Parameters<typeof scanForApps>[0]): Promise<{ readonly events: ScanEvent[]; readonly found: FolderLook[]; readonly done: Extract<ScanEvent, { type: "done" }> }> {
  const events: ScanEvent[] = [];
  for await (const event of scanForApps(options)) events.push(event);
  // An app found again in another checkout replaces what was said of it, as the CLI and the page read it.
  const byGroup = new Map<string, FolderLook>();
  for (const event of events) if (event.type === "found") byGroup.set(event.app.group ?? event.app.path, event.app);
  const found = [...byGroup.values()];
  return { events, found, done: events.find((event): event is Extract<ScanEvent, { type: "done" }> => event.type === "done")! };
}

const root = join(scratch, "work");

beforeAll(() => {
  // A document app, declared.
  write(join(root, "school", "trips", "app.json"), DOCUMENT("Field trips", "@school/trips"));
  // An app in code that names its entry, declared in its source.
  codeApp(join(root, "neumo", "pricing"), { name: "Pricing", address: "@neumo/pricing", entry: true });
  // A monorepo of two apps, one declared, one not.
  write(join(root, "mono", "package.json"), JSON.stringify({ name: "mono", private: true, devDependencies: { typescript: "5" } }));
  codeApp(join(root, "mono", "apps", "todo"), { name: "Todo", address: "@mono/todo" });
  write(join(root, "mono", "apps", "garden", "package.json"), JSON.stringify({ name: "garden", dependencies: { "@graview/ship": "0.2.19" } }));
  write(join(root, "mono", "apps", "garden", "app.json"), DOCUMENT("Garden"));
  // A package that uses the framework but declares no app: not one.
  write(join(root, "mono", "packages", "helpers", "package.json"), JSON.stringify({ name: "helpers", dependencies: { "@graview/core": "0.2.19" } }));
  // A package.json that is no Graview app's.
  write(join(root, "plain", "package.json"), JSON.stringify({ name: "plain", dependencies: { react: "19" } }));
  write(join(root, "plain", "app.json"), JSON.stringify({ name: "not a document", expo: {} }));
  // Where no app is looked for: dependencies, dot-folders, a Library, build output.
  write(join(root, "mono", "node_modules", "hidden", "app.json"), DOCUMENT("In node_modules", "@x/modules"));
  write(join(root, ".config", "hidden", "app.json"), DOCUMENT("In a dot-folder", "@x/dot"));
  write(join(root, "Library", "hidden", "app.json"), DOCUMENT("In a Library", "@x/library"));
  write(join(root, "mono", "dist", "hidden", "app.json"), DOCUMENT("In build output", "@x/dist"));
  // Seven folders down from the root: beyond a depth of six.
  write(join(root, "a", "b", "c", "d", "e", "f", "g", "app.json"), DOCUMENT("Deep", "@x/deep"));
  // A manifest too large to be a manifest.
  write(join(root, "huge", "package.json"), JSON.stringify({ name: "huge", dependencies: { "@graview/core": "1" }, graview: { entry: "app.json" }, padding: "x".repeat(600 * 1024) }));
  write(join(root, "huge", "app.json"), DOCUMENT("Huge"));
  // A loop of links, and a link out of the root to an app outside it.
  mkdirSync(join(root, "loop"), { recursive: true });
  symlinkSync(join(root, "loop"), join(root, "loop", "again"));
  symlinkSync(root, join(root, "loop", "up"));
  write(join(scratch, "outside", "app.json"), DOCUMENT("Outside", "@x/outside"));
  symlinkSync(join(scratch, "outside"), join(root, "out"));
});

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

describe("a scan for Graview apps", () => {
  it("finds each app by its manifests: documents, apps in code, and each app of a monorepo", async () => {
    const { found, done } = await scan({ roots: [root], home: scratch });
    const by = Object.fromEntries(found.map((one) => [one.path, one]));
    expect(Object.keys(by).sort()).toEqual([join(root, "mono", "apps", "garden"), join(root, "mono", "apps", "todo"), join(root, "neumo", "pricing"), join(root, "school", "trips")].sort());
    expect(by[join(root, "school", "trips")]).toMatchObject({ kind: "document", address: "@school/trips", declared: true, name: "Field trips" });
    expect(by[join(root, "neumo", "pricing")]).toMatchObject({ kind: "code", address: "@neumo/pricing", declared: true, name: "Pricing", built: true });
    expect(by[join(root, "mono", "apps", "todo")]).toMatchObject({ kind: "code", address: "@mono/todo", declared: true, name: "Todo" });
    // Declaring none, it is given the address its folder makes, as `add` would give it.
    expect(by[join(root, "mono", "apps", "garden")]).toMatchObject({ kind: "document", address: "@apps/garden", declared: false, space: "apps", name: "Garden" });
    expect(done).toMatchObject({ found: 4 });
    expect(done.stopped).toBeUndefined();
  });

  it("never imports or runs an app's code", async () => {
    await scan({ roots: [root], home: scratch });
    lookAtFolder(join(root, "neumo", "pricing"), { registry: emptyRegistry() });
    expect(loaded.calls).toEqual([]);
    expect(existsSync(marker)).toBe(false);
  });

  it("goes no deeper than it is told, and past node_modules, dot-folders, a Library and build output", async () => {
    const { found } = await scan({ roots: [root], home: scratch });
    const names = found.map((one) => one.name);
    for (const skipped of ["In node_modules", "In a dot-folder", "In a Library", "In build output", "Deep", "Huge"]) expect(names).not.toContain(skipped);
    const deeper = await scan({ roots: [root], home: scratch, depth: 8 });
    expect(deeper.found.map((one) => one.name)).toContain("Deep");
  });

  it("follows no link: a loop of links ends, and an app reached only by a link out of the root is not found", async () => {
    const { found, done } = await scan({ roots: [root], home: scratch, depth: 12 });
    expect(found.map((one) => one.name)).not.toContain("Outside");
    expect(found.every((one) => one.path.startsWith(`${root}/`))).toBe(true);
    expect(done.folders).toBeLessThan(60);
  });

  it("stops when it is canceled, and says so", async () => {
    // Wide enough that a walk not stopped would take many more folders than the few before the cancel.
    const wide = join(scratch, "wide");
    for (let i = 0; i < 300; i++) mkdirSync(join(wide, `folder-${i}`, "inner"), { recursive: true });
    const control = new AbortController();
    const events: ScanEvent[] = [];
    for await (const event of scanForApps({ roots: [wide], home: scratch, signal: control.signal, progressEvery: 10 })) {
      events.push(event);
      if (event.type === "progress") control.abort();
    }
    const done = events.at(-1) as Extract<ScanEvent, { type: "done" }>;
    expect(done.type).toBe("done");
    expect(done.stopped).toBe("canceled");
    expect(done.folders).toBeLessThan(100);
  });

  it("stops at its folder limit, and says so", async () => {
    const { done } = await scan({ roots: [root], home: scratch, maxFolders: 5 });
    expect(done.stopped).toBe("folders");
    expect(done.folders).toBeLessThanOrEqual(5);
  });

  it("refuses a root that is not an absolute folder, or the whole disk", async () => {
    const { events } = await scan({ roots: ["relative/folder", "/", join(scratch, "no-such-folder")], home: scratch });
    expect(events.filter((event) => event.type === "refused")).toHaveLength(3);
  });

  it("reads ~ as the person's home folder", async () => {
    const { found } = await scan({ roots: ["~/work/school"], home: scratch });
    expect(found.map((one) => one.address)).toEqual(["@school/trips"]);
  });

  it("says which apps are registered already, and a second checkout of one that is", async () => {
    const registry = {
      ...emptyRegistry(),
      apps: { "@school/trips": { declared: true, checkouts: [{ path: join(root, "school", "trips"), entry: "app.json", data: "data", added: "2026-11-30T00:00:00Z", current: true as const }] } },
    };
    const copy = join(scratch, "elsewhere", "trips-2");
    write(join(copy, "app.json"), DOCUMENT("Field trips", "@school/trips"));
    expect(lookAtFolder(join(root, "school", "trips"), { registry })).toMatchObject({ registered: "@school/trips" });
    const second = lookAtFolder(copy, { registry });
    expect(second).toMatchObject({ address: "@school/trips", beside: { address: "@school/trips", path: join(root, "school", "trips"), sharesHistory: false } });
    expect("said" in second && second.said).toMatch(/another checkout|copy/);
  });

  it("reads no file a manifest names outside its folder, and says no control character back", () => {
    const away = join(scratch, "away");
    write(join(away, "package.json"), JSON.stringify({ name: "away", graview: { entry: "../outside/app.json" } }));
    expect(lookAtFolder(away, { registry: emptyRegistry() })).toMatchObject({ refused: expect.stringMatching(/outside its folder/) });
    const loud = join(scratch, "loud");
    write(join(loud, "app.json"), DOCUMENT("Loud\u001b[31m red\u0007"));
    const look = lookAtFolder(loud, { registry: emptyRegistry() });
    expect("name" in look && look.name).toBe("Loud [31m red");
  });

  it("gives an app that declares no address the space a person chose", () => {
    expect(lookAtFolder(join(root, "mono", "apps", "garden"), { registry: emptyRegistry(), space: "Kitchen Table" })).toMatchObject({ address: "@kitchen-table/garden", space: "kitchen-table", declared: false });
    expect(lookAtFolder(join(root, "plain"), { registry: emptyRegistry() })).toMatchObject({ refused: expect.stringMatching(/no Graview app/) });
  });

  it("walks past documentation, test fixtures and scratch folders, and lists the skips it keeps", async () => {
    const tree = join(scratch, "skips");
    write(join(tree, "real", "app.json"), DOCUMENT("Real", "@x/real"));
    write(join(tree, "examples", "kept", "app.json"), DOCUMENT("An example", "@x/example"));
    for (const folder of ["docs", "fixtures", "__fixtures__", "test", "tests", "e2e", "tmp", "coverage", "out", "build", ".claude"]) write(join(tree, "real", folder, "inner", "app.json"), DOCUMENT(`In ${folder}`, `@x/in-${folder.replace(/[^a-z0-9]/g, "")}`));
    // An app called fixtures is an app: a folder of a skipped name is looked at itself, and only what is below it walked past.
    write(join(tree, "club", "fixtures", "app.json"), DOCUMENT("Fixtures", "@club/fixtures"));
    write(join(tree, "club", "fixtures", "deeper", "app.json"), DOCUMENT("Below fixtures", "@x/below"));
    const { found } = await scan({ roots: [tree], home: scratch, tempDirs: [] });
    expect(found.map((one) => one.name).sort()).toEqual(["An example", "Fixtures", "Real"]);
    for (const folder of ["docs", "fixtures", "__fixtures__", "test", "tests", "e2e", "tmp", "node_modules", "dist"]) expect(Object.keys(SCAN_SKIPS)).toContain(folder);
    expect(SCAN_SKIPS["node_modules"]!.itselfLookedAt).toBe(false);
    expect(Object.keys(SCAN_SKIPS)).not.toContain("apps");
    expect(Object.keys(SCAN_SKIPS)).not.toContain("examples");
    // Named as a root, a skipped folder is looked through.
    const named = await scan({ roots: [join(tree, "real", "docs")], home: scratch, tempDirs: [] });
    expect(named.found.map((one) => one.name)).toEqual(["In docs"]);
  });
});

describe("a repository and its worktrees in a scan", () => {
  const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.email=scan@example.com", "-c", "user.name=Scan", "-c", "init.defaultBranch=main", "-c", "commit.gpgsign=false", ...args], { cwd, stdio: "pipe", env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" } });
  const work = join(scratch, "machine");
  const repo = join(work, "graview");

  beforeAll(() => {
    // A repository of two apps, and a fixture under docs/ a test builds from.
    write(join(repo, "apps", "todo", "app.json"), DOCUMENT("Todo", "@mono/todo"));
    write(join(repo, "apps", "garden", "app.json"), DOCUMENT("Garden"));
    write(join(repo, "docs", "fixtures", "app.json"), DOCUMENT("A fixture", "@x/fixture"));
    // An app inside a dependency of one of them.
    write(join(repo, "apps", "todo", "node_modules", "dep", "app.json"), DOCUMENT("A dependency's", "@x/dep"));
    git(repo, "init", "-q");
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", "first");
    // Two linked worktrees beside it, one named like a walk's copy, and a clone sharing its history.
    git(repo, "worktree", "add", "-q", "-b", "feature", join(work, "graview-feature"));
    git(repo, "worktree", "add", "-q", "-b", "walk", join(work, "graview-walk12"));
    git(work, "clone", "-q", repo, join(work, "graview-clone"));
    // A repository of its own that declares the same address and shares no history: a different app.
    const other = join(work, "elsewhere");
    write(join(other, "apps", "todo", "app.json"), DOCUMENT("Todo", "@mono/todo"));
    git(other, "init", "-q");
    git(other, "add", "-A");
    git(other, "commit", "-q", "-m", "unrelated");
  });

  it("lists each app once, its repository's own checkout first and the worktrees and clones beside it, and no fixture", async () => {
    const { found, done } = await scan({ roots: [work], home: scratch, tempDirs: [] });
    const names = found.map((one) => `${one.name} ${one.path}`).sort();
    expect(names).toEqual([`Garden ${join(repo, "apps", "garden")}`, `Todo ${join(repo, "apps", "todo")}`, `Todo ${join(work, "elsewhere", "apps", "todo")}`].sort());
    const todo = found.find((one) => one.path === join(repo, "apps", "todo"))!;
    expect(todo.worktree).toBeUndefined();
    expect(todo.branch).toBe("main");
    expect(todo.scratch).toBeUndefined();
    const others = Object.fromEntries((todo.checkouts ?? []).map((one) => [one.path, one]));
    expect(Object.keys(others).sort()).toEqual([join(work, "graview-clone", "apps", "todo"), join(work, "graview-feature", "apps", "todo"), join(work, "graview-walk12", "apps", "todo")].sort());
    expect(others[join(work, "graview-feature", "apps", "todo")]).toMatchObject({ worktree: true, branch: "feature" });
    expect(others[join(work, "graview-clone", "apps", "todo")]).toMatchObject({ worktree: false });
    expect(others[join(work, "graview-walk12", "apps", "todo")]).toMatchObject({ worktree: true, scratch: expect.stringMatching(/scratch copy/) });
    expect(found.find((one) => one.path === join(work, "elsewhere", "apps", "todo"))!.checkouts).toBeUndefined();
    for (const name of ["A fixture", "A dependency's"]) expect(found.map((one) => one.name)).not.toContain(name);
    expect(done).toMatchObject({ found: 3, checkouts: 6 });
    expect(done.said).toMatch(/found 3 Graview apps, and 6 other checkouts of them/);
  });

  it("shows the repository's own checkout first even when a worktree is found before it", async () => {
    // Named first, the worktree's folders are walked first.
    const events: ScanEvent[] = [];
    for await (const event of scanForApps({ roots: [join(work, "graview-feature"), repo], home: scratch, tempDirs: [] })) events.push(event);
    const todo = events.flatMap((event) => (event.type === "found" && event.app.name === "Todo" ? [event.app] : []));
    expect(todo[0]!.path).toBe(join(work, "graview-feature", "apps", "todo"));
    expect(todo[0]!.worktree).toBe(true);
    expect(new Set(todo.map((one) => one.group)).size).toBe(1);
    expect(todo.at(-1)).toMatchObject({ path: join(repo, "apps", "todo"), checkouts: [{ path: join(work, "graview-feature", "apps", "todo"), worktree: true }] });
  });

  it("shows the clone registered already first, of two clones", async () => {
    const registry = { ...emptyRegistry(), apps: { "@mono/todo": { declared: true, checkouts: [{ path: join(work, "graview-clone", "apps", "todo"), entry: "app.json", data: "data", added: "2026-12-01T00:00:00Z", current: true as const }] } } };
    const { found } = await scan({ roots: [join(work, "graview"), join(work, "graview-clone")], home: scratch, tempDirs: [], registry });
    const todo = found.find((one) => one.name === "Todo")!;
    expect(todo).toMatchObject({ path: join(work, "graview-clone", "apps", "todo"), registered: "@mono/todo" });
    expect(todo.checkouts?.map((one) => one.path)).toEqual([join(repo, "apps", "todo")]);
  });

  it("marks a copy that sits in a temporary folder, or is named like a scratch copy, without hiding it", async () => {
    const tmpNamed = join(work, "tmp-todo");
    write(join(tmpNamed, "app.json"), DOCUMENT("Tmp todo", "@x/tmp-todo"));
    const { found } = await scan({ roots: [work], home: scratch, tempDirs: [] });
    expect(found.find((one) => one.path === tmpNamed)).toMatchObject({ scratch: expect.stringMatching(/scratch copy/) });
    const inTemp = await scan({ roots: [join(work, "elsewhere")], home: scratch, tempDirs: [work] });
    expect(inTemp.found[0]).toMatchObject({ scratch: expect.stringMatching(/temporary folder/) });
    rmSync(tmpNamed, { recursive: true, force: true });
  });
});
