import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { FolderLook, ScanEvent } from "@graview/hub/runtime";
import type { Checkout } from "../../src/checkout.js";
import { addCheckout, emptyRegistry, folderAddress, type Registry } from "../../src/registry.js";
import { lookAtFolder, scanForApps } from "../../src/scan.js";

/*
 * AN APP THAT DECLARES NO ADDRESS IS NAMED BY ITS PROJECT, not by the folder
 * its declaration happens to sit in: `north-pole/src/domain` is north-pole,
 * `homeflow-graview/app` is homeflow. `graview hub add` and the scan make the
 * address with one function, so both say the same; and a folder registered
 * already is said at the address the hub keeps it under.
 */

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "graview-hub-names-")));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const write = (path: string, text: string) => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
};
const DOCUMENT = (name: string) => JSON.stringify({ format: "graview-document", formatVersion: 1, name, kinds: { note: { noun: "note", plural: "notes", label: "{title}", fields: { title: { type: "string" } } } } });
const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.email=names@example.com", "-c", "user.name=Names", "-c", "init.defaultBranch=main", "-c", "commit.gpgsign=false", ...args], { cwd, stdio: "pipe", env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" } });
const look = (path: string, registry: Registry = emptyRegistry()) => lookAtFolder(path, { registry }) as FolderLook;
const addressOf = (path: string, name = "Some App") => {
  const added = addCheckout(emptyRegistry(), { path, entry: "app.json", data: "data", name } as unknown as Checkout, { now: "2026-12-01T00:00:00Z" });
  return "address" in added ? added.address : added.refused;
};

describe("the address made for an app that declares none", () => {
  it("names a declaration in src/domain by the project that holds it", () => {
    const project = join(scratch, "endash", "north-pole");
    write(join(project, "package.json"), JSON.stringify({ name: "north-pole", dependencies: { "@graview/core": "0.2.20" } }));
    write(join(project, "src", "domain", "app.json"), DOCUMENT("North Pole"));
    const domain = join(project, "src", "domain");
    expect(look(domain)).toMatchObject({ address: "@endash/north-pole", space: "endash", declared: false });
    expect(addressOf(domain)).toBe("@endash/north-pole");
  });

  it("names a declaration in app/ by its package's name, a -graview suffix taken off, in the space its repository sits in", () => {
    const repo = join(scratch, "endash", "homeflow-graview");
    write(join(repo, "package.json"), JSON.stringify({ name: "homeflow-graview", private: true }));
    write(join(repo, "app", "package.json"), JSON.stringify({ name: "@graview/homeflow", graview: { entry: "app.json" } }));
    write(join(repo, "app", "app.json"), DOCUMENT("Homeflow"));
    git(repo, "init", "-q");
    expect(look(join(repo, "app"))).toMatchObject({ address: "@endash/homeflow", declared: false });
    expect(addressOf(join(repo, "app"))).toBe("@endash/homeflow");
  });

  it("names an app/ folder whose package says nothing by its repository, never app", () => {
    const repo = join(scratch, "endash", "squad-graview");
    write(join(repo, "app", "package.json"), JSON.stringify({ name: "app", graview: { entry: "app.json" } }));
    write(join(repo, "app", "app.json"), DOCUMENT("App"));
    git(repo, "init", "-q");
    git(repo, "remote", "add", "origin", "git@github.com:en-dash-consulting/squad-graview.git");
    expect(look(join(repo, "app"))).toMatchObject({ address: "@en-dash-consulting/squad" });
    // Outside a repository, the first folder up whose name is not generic.
    const loose = join(scratch, "loose", "garden");
    write(join(loose, "web", "app.json"), DOCUMENT("App"));
    expect(look(join(loose, "web"))).toMatchObject({ address: "@loose/garden" });
  });

  it("keeps the folder's own name for each app of a monorepo's apps/<name>", () => {
    const repo = join(scratch, "work", "mono");
    write(join(repo, "package.json"), JSON.stringify({ name: "mono", private: true }));
    write(join(repo, "apps", "kitchen", "app.json"), DOCUMENT("Kitchen"));
    write(join(repo, "apps", "garden", "package.json"), JSON.stringify({ name: "@mono/garden", graview: { entry: "app.json" } }));
    write(join(repo, "apps", "garden", "app.json"), DOCUMENT("Garden"));
    git(repo, "init", "-q");
    git(repo, "remote", "add", "origin", "https://github.com/acme/mono.git");
    expect(look(join(repo, "apps", "kitchen"))).toMatchObject({ address: "@acme/kitchen" });
    expect(look(join(repo, "apps", "garden"))).toMatchObject({ address: "@acme/garden" });
  });

  it("prefers the name the package.json says over its folder's, and a -graview suffix is taken off a folder too", () => {
    const tool = join(scratch, "clients", "pricing-tool-v2");
    write(join(tool, "package.json"), JSON.stringify({ name: "@neumo/pricing", graview: { entry: "app.json" } }));
    write(join(tool, "app.json"), DOCUMENT("Pricing"));
    expect(look(tool)).toMatchObject({ address: "@clients/pricing" });
    const suffixed = join(scratch, "clients", "pod-graview");
    write(join(suffixed, "app.json"), DOCUMENT("Pod"));
    expect(look(suffixed)).toMatchObject({ address: "@clients/pod" });
    expect(folderAddress(suffixed, "Pod", "Team Space")).toEqual({ address: "@team-space/pod", space: "team-space" });
  });
});

describe("a folder registered already, in a scan", () => {
  it("is said at the address the hub registered it at, not the one it would be given now", async () => {
    const todo = join(scratch, "registered", "graview", "apps", "todo");
    write(join(todo, "app.json"), DOCUMENT("Todo"));
    const registry: Registry = {
      ...emptyRegistry(),
      apps: { "@examples/todo": { declared: false, checkouts: [{ path: todo, entry: "app.json", data: "data", added: "2026-11-30T00:00:00Z", current: true }] } },
    };
    expect(look(todo, emptyRegistry())).toMatchObject({ address: "@apps/todo" });
    expect(look(todo, registry)).toMatchObject({ address: "@examples/todo", registered: "@examples/todo" });
    const events: ScanEvent[] = [];
    for await (const event of scanForApps({ roots: [join(scratch, "registered")], home: scratch, registry, tempDirs: [] })) events.push(event);
    const found = events.flatMap((event) => (event.type === "found" ? [event.app] : []));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ path: todo, address: "@examples/todo", registered: "@examples/todo" });
    // Only a folder not registered is said at the address it is predicted.
    expect(found[0]!.space).toBeUndefined();
  });
});
