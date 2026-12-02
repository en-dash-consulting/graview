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

describe("a declaration deep in its project, or in a folder named for the framework", () => {
  it("names a declaration nested under src/<word>/data by its project's package, not by its own folder", () => {
    const repo = join(scratch, "nested", "pele-dot-wiki");
    write(join(repo, "package.json"), JSON.stringify({ name: "pele-dot-wiki", private: true }));
    write(join(repo, "src", "footballer", "data", "app.json"), DOCUMENT("Data"));
    // Another tool's app.json beside it is not another Graview app.
    write(join(repo, "src", "mobile", "app.json"), JSON.stringify({ expo: { name: "Pelé" } }));
    git(repo, "init", "-q");
    git(repo, "remote", "add", "origin", "git@github.com:en-dash-consulting/pele-dot-wiki.git");
    const data = join(repo, "src", "footballer", "data");
    expect(look(data)).toMatchObject({ address: "@en-dash-consulting/pele-dot-wiki", declared: false });
    expect(addressOf(data, "Data")).toBe("@en-dash-consulting/pele-dot-wiki");
  });

  it("names a declaration under src/ by its project's folder when its package says no name", () => {
    const repo = join(scratch, "nested", "stadium");
    write(join(repo, "package.json"), JSON.stringify({ private: true }));
    write(join(repo, "src", "seats", "model", "app.json"), DOCUMENT("Model"));
    git(repo, "init", "-q");
    git(repo, "remote", "add", "origin", "https://github.com/acme/stadium.git");
    expect(look(join(repo, "src", "seats", "model"))).toMatchObject({ address: "@acme/stadium" });
  });

  it("names a declaration in a folder called graview by the folder above it, not graview", () => {
    const repo = join(scratch, "nested", "vafb-atlassian");
    write(join(repo, "package.json"), JSON.stringify({ name: "vafb-atlassian", private: true }));
    write(join(repo, "automation-helper", "graview", "app.json"), DOCUMENT("Graview"));
    git(repo, "init", "-q");
    git(repo, "remote", "add", "origin", "git@github.com:endotech/vafb-atlassian.git");
    const folder = join(repo, "automation-helper", "graview");
    expect(look(folder)).toMatchObject({ address: "@endotech/automation-helper", declared: false });
    expect(addressOf(folder, "Graview")).toBe("@endotech/automation-helper");
  });

  it("names a graview folder by the folder above it even when its own package is called graview", () => {
    const repo = join(scratch, "nested", "ops-tools");
    write(join(repo, "package.json"), JSON.stringify({ name: "ops-tools", private: true }));
    write(join(repo, "billing", "graview", "package.json"), JSON.stringify({ name: "graview", graview: { entry: "app.json" } }));
    write(join(repo, "billing", "graview", "app.json"), DOCUMENT("Graview"));
    git(repo, "init", "-q");
    git(repo, "remote", "add", "origin", "https://github.com/acme/ops-tools.git");
    expect(look(join(repo, "billing", "graview"))).toMatchObject({ address: "@acme/billing" });
  });

  it("names a monorepo's apps/web by its repository, never apps, while apps/<name> keeps <name>", () => {
    const repo = join(scratch, "nested", "storefront");
    write(join(repo, "package.json"), JSON.stringify({ name: "storefront", private: true }));
    write(join(repo, "apps", "web", "package.json"), JSON.stringify({ name: "@storefront/web", graview: { entry: "app.json" } }));
    write(join(repo, "apps", "web", "app.json"), DOCUMENT("Web"));
    write(join(repo, "packages", "graview", "app.json"), DOCUMENT("Graview"));
    write(join(repo, "apps", "till", "app.json"), DOCUMENT("Till"));
    git(repo, "init", "-q");
    git(repo, "remote", "add", "origin", "https://github.com/acme/storefront.git");
    expect(look(join(repo, "apps", "web"))).toMatchObject({ address: "@acme/storefront" });
    expect(look(join(repo, "packages", "graview"))).toMatchObject({ address: "@acme/storefront" });
    expect(look(join(repo, "apps", "till"))).toMatchObject({ address: "@acme/till" });
  });

  it("keeps each of several apps under one generic folder by its own name, never one address for them all", () => {
    const repo = join(scratch, "nested", "household");
    write(join(repo, "package.json"), JSON.stringify({ name: "household", private: true }));
    write(join(repo, "src", "kitchen", "app.json"), DOCUMENT("Kitchen"));
    write(join(repo, "src", "garden", "data", "app.json"), DOCUMENT("Garden"));
    write(join(repo, "graview", "chores", "app.json"), DOCUMENT("Chores"));
    write(join(repo, "graview", "budget", "app.json"), DOCUMENT("Budget"));
    git(repo, "init", "-q");
    git(repo, "remote", "add", "origin", "https://github.com/acme/household.git");
    expect(look(join(repo, "src", "kitchen"))).toMatchObject({ address: "@acme/kitchen" });
    expect(look(join(repo, "src", "garden", "data"))).toMatchObject({ address: "@acme/data" });
    expect(look(join(repo, "graview", "chores"))).toMatchObject({ address: "@acme/chores" });
    expect(look(join(repo, "graview", "budget"))).toMatchObject({ address: "@acme/budget" });
  });

  it("keeps a project kept under a folder called src outside any package by its own name", () => {
    const repo = join(scratch, "nested", "home", "src", "orchard");
    write(join(repo, "package.json"), JSON.stringify({ name: "orchard" }));
    write(join(repo, "app.json"), DOCUMENT("Orchard"));
    git(join(scratch, "nested", "home"), "init", "-q");
    expect(look(repo)).toMatchObject({ address: "@src/orchard" });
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
