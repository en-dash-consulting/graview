import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hubKey } from "@graview/ship/dev";
import { createFileAdapter, openStore } from "@graview/ship";
import { compileDocument } from "@graview/core/check";
import { readRegistry, registerFolder, startHub, type RunningHub } from "@graview/hub";
import { appPlacesFor } from "../../src/places.js";

/*
 * THE HUB KEEPS THE GRAVERSE APP AND APPLIES PLANS ACROSS ITS APPS (Graview
 * HQ feature:f-graverse-app-and-plans). The first thing kept from the page
 * makes the Graverse app in Graview's own folder, outside any repository,
 * registered as an ordinary app — personal to this machine — and opened by
 * the hub like any other. A plan's parts land in the apps the hub opens, on
 * their stores on disk, and one app's part is taken back alone. Every test
 * runs under a temporary GRAVIEW_HOME, with a stand-in for the preview page.
 */

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "graview-hub-graverse-")));
const home = join(scratch, "home");
const before = { home: process.env["GRAVIEW_HOME"], key: process.env["GRAVIEW_DOOR_KEY"] };
const KEY = "a-test-key-for-the-hub-graverse-0123456789";

const app = (name: string, address: string, kind: string) => ({
  format: "graview-document",
  formatVersion: 1,
  name,
  address,
  kinds: { [kind]: { label: "{name}", fields: { name: { type: "string", required: true }, status: { type: "enum", options: ["open", "closed"] } } } },
  acts: { [`add-${kind}`]: { title: `Add a ${kind}`, creates: kind } },
});

const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", ...args], { cwd, stdio: "pipe" });

/** A document app in a git checkout of its own: with a store of its own on disk, as `graview preview --data` leaves one, or only a seed. */
async function documentApp(folder: string, document: Record<string, unknown>, seed: { nodes: unknown[]; edges: unknown[] }, how: "store" | "seed" = "store"): Promise<string> {
  const path = join(scratch, folder);
  mkdirSync(path, { recursive: true });
  writeFileSync(join(path, "app.json"), JSON.stringify(document, null, 2));
  if (how === "seed") writeFileSync(join(path, "app.seed.json"), JSON.stringify(seed, null, 2));
  else {
    const compiled = compileDocument(document);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const opened = await openStore({ app: compiled.app as never, adapter: createFileAdapter(join(path, "data")) as never, seed: seed as never, tick: false });
    await opened.flush();
    opened.close();
  }
  git(path, "init", "-q");
  git(path, "add", "app.json");
  git(path, "commit", "-q", "-m", `The first commit of ${folder}`);
  return path;
}

const keyed = () => ({ authorization: `Bearer ${hubKey(KEY)}`, "content-type": "application/json" });
const graverse = async (url: string, tool: string, args: Record<string, unknown> = {}) => {
  const answered = await fetch(`${url}/universe/graverse`, { method: "POST", headers: keyed(), body: JSON.stringify({ tool, args }) });
  return { status: answered.status, body: (await answered.json()) as Record<string, unknown> };
};

let page = "";

beforeAll(async () => {
  process.env["GRAVIEW_HOME"] = home;
  process.env["GRAVIEW_DOOR_KEY"] = KEY;
  const tasks = await documentApp("tasks", app("Tasks", "@work/tasks", "task"), { nodes: [{ id: "task:ship", kind: "task", name: "Ship the release", status: "open" }], edges: [] });
  const notes = await documentApp("notes", app("Notes", "@work/notes", "note"), { nodes: [{ id: "note:ship", kind: "note", name: "Ship notes", status: "open" }], edges: [] });
  const ideas = await documentApp("ideas", app("Ideas", "@work/ideas", "idea"), { nodes: [{ id: "idea:ship", kind: "idea", name: "Ship faster", status: "open" }], edges: [] }, "seed");
  for (const path of [tasks, notes, ideas]) expect((await registerFolder(join(home, "hub.json"), { path })).ok).toBe(true);
  page = join(scratch, "page");
  mkdirSync(page, { recursive: true });
  writeFileSync(join(page, "index.html"), "<!doctype html><div id=graview-app></div>");
});

afterAll(() => {
  if (before.home === undefined) delete process.env["GRAVIEW_HOME"];
  else process.env["GRAVIEW_HOME"] = before.home;
  if (before.key === undefined) delete process.env["GRAVIEW_DOOR_KEY"];
  else process.env["GRAVIEW_DOOR_KEY"] = before.key;
  rmSync(scratch, { recursive: true, force: true });
});

describe("the hub keeps the Graverse app", () => {
  it("makes it in Graview's folder the first time something is kept, registered and personal to this machine", async () => {
    const running = (await startHub({ port: 0, preview: { page } })) as RunningHub;
    try {
      const nothing = await graverse(running.url, "graverse_kept");
      expect(nothing.body).toMatchObject({ address: null });
      expect(existsSync(join(home, "graverse"))).toBe(false);
      const kept = await graverse(running.url, "bookmark_record", { record: "@work/tasks/task:task:ship", collection: "This week" });
      expect(kept).toMatchObject({ status: 200, body: { said: "Bookmarked Ship the release from Tasks in This week." } });
      expect(JSON.parse(readFileSync(join(home, "graverse", "app.json"), "utf8"))).toMatchObject({ name: "Graverse", address: "@me/graverse" });
      expect(readRegistry(join(home, "hub.json")).apps["@me/graverse"]?.checkouts.map((one) => one.path)).toEqual([realpathSync(join(home, "graverse"))]);
      expect(appPlacesFor(join(scratch, "tasks"), join(home, "hub.json"))?.placeOf("@me/graverse")).toBe("personal");
      const read = await graverse(running.url, "graverse_kept");
      expect(read.body).toMatchObject({ address: "@me/graverse", bookmarks: [{ title: "Ship the release", record: { state: "there", app: "Tasks" } }], collections: [{ name: "This week" }] });
      expect((await graverse(running.url, "bookmark_record", { record: "@work/tasks/task:nothing" })).status).toBe(403);
    } finally {
      await running.close();
    }
  });

  it("keeps what it holds across a restart of the hub", async () => {
    const running = (await startHub({ port: 0, preview: { page } })) as RunningHub;
    try {
      const read = await graverse(running.url, "graverse_kept");
      expect((read.body["bookmarks"] as unknown[]).length).toBe(1);
    } finally {
      await running.close();
    }
  });

  it("refuses a part in an app that is only a seed, in words, rather than keep it until the hub stops", async () => {
    const running = (await startHub({ port: 0, preview: { page } })) as RunningHub;
    try {
      const planned = await graverse(running.url, "plan_change", { title: "Close an idea", parts: [{ app: "@work/ideas", acts: [{ act: "edit-idea", args: { id: "idea:ship", status: "closed" } }] }] });
      const applied = await graverse(running.url, "apply_plan", { plan: (planned.body["plan"] as { id: string }).id });
      expect(applied.body).toMatchObject({ plan: { status: "draft", parts: [{ status: "failed", said: expect.stringMatching(/^@work\/ideas is only a seed on this machine/) }] } });
    } finally {
      await running.close();
    }
  });
});

describe("the hub applies a plan across its apps", () => {
  it("lands each app's part on that app's store on disk, and takes one app's part back alone", async () => {
    const running = (await startHub({ port: 0, preview: { page } })) as RunningHub;
    try {
      const planned = await graverse(running.url, "plan_change", {
        title: "Close out the release",
        parts: [
          { app: "@work/tasks", acts: [{ act: "edit-task", args: { id: "task:ship", status: "closed" } }] },
          { app: "@work/notes", acts: [{ act: "edit-note", args: { id: "note:ship", status: "closed" } }] },
        ],
      });
      expect(planned.status).toBe(200);
      const id = (planned.body["plan"] as { id: string }).id;
      const applied = await graverse(running.url, "apply_plan", { plan: id });
      expect(applied.body).toMatchObject({ plan: { status: "done", parts: [{ status: "done" }, { status: "done" }] } });
      const found = await fetch(`${running.url}/universe/find`, { method: "POST", headers: keyed(), body: JSON.stringify({ query: "status=closed" }) });
      expect(((await found.json()) as { groups: { app: { address: string }; total: number }[] }).groups.filter((group) => group.total > 0).map((group) => group.app.address).filter((address) => address !== "@me/graverse").sort()).toEqual(["@work/notes", "@work/tasks"]);
      const undone = await graverse(running.url, "undo_plan_part", { plan: id, part: "@work/notes" });
      expect(undone.body).toMatchObject({ plan: { status: "partly", parts: [{ app: "@work/tasks", status: "done" }, { app: "@work/notes", status: "undone" }] } });
      const after = await fetch(`${running.url}/universe/find`, { method: "POST", headers: keyed(), body: JSON.stringify({ query: "status=closed" }) });
      expect(((await after.json()) as { groups: { app: { address: string }; total: number }[] }).groups.filter((group) => group.total > 0).map((group) => group.app.address).filter((address) => address !== "@me/graverse")).toEqual(["@work/tasks"]);
    } finally {
      await running.close();
    }
  });

  it("refuses a part in an app that is only a seed, in words, rather than keep it until the hub stops", async () => {
    const running = (await startHub({ port: 0, preview: { page } })) as RunningHub;
    try {
      const planned = await graverse(running.url, "plan_change", { title: "Close an idea", parts: [{ app: "@work/ideas", acts: [{ act: "edit-idea", args: { id: "idea:ship", status: "closed" } }] }] });
      const applied = await graverse(running.url, "apply_plan", { plan: (planned.body["plan"] as { id: string }).id });
      expect(applied.body).toMatchObject({ plan: { status: "draft", parts: [{ status: "failed", said: expect.stringMatching(/^@work\/ideas is only a seed on this machine/) }] } });
    } finally {
      await running.close();
    }
  });
});
