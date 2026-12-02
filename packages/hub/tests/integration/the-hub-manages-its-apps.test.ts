import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { hubKey } from "@graview/ship/dev";
import { hub } from "@graview/hub/cli";
import { readRegistry, startHub, type RunningHub } from "@graview/hub";
import type { FolderLook, ScanEvent } from "@graview/hub/runtime";

/*
 * THE HUB MANAGES ITS APPS FROM ITS OWN PAGE (Graview HQ
 * feature:f-hub-manages-its-apps): a folder is looked at before it is
 * added, an app or one checkout of it removed, another checkout made
 * current, and the apps on this machine found by a scan whose progress
 * streams a line at a time and stops when its asker hangs up. Every one of
 * those answers only this machine's user, exactly as the hub's other
 * routes do; and a browser that opens the bare address without the key is
 * told what to run, and nothing else.
 */

const FIXTURES = new URL("../../../core/tests/document/fixtures/", import.meta.url);
const DOCUMENT = JSON.parse(readFileSync(new URL("field-trips.gdd.json", FIXTURES), "utf8")) as Record<string, unknown>;
const KEY = "a-test-key-for-the-hub-that-manages-0123456789";
const HUB_KEY = hubKey(KEY);
const keyed = { authorization: `Bearer ${HUB_KEY}` };

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "graview-hub-manage-")));
const home = join(scratch, "home");
const before = { home: process.env["GRAVIEW_HOME"], key: process.env["GRAVIEW_DOOR_KEY"] };
const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", ...args], { cwd, stdio: "pipe" }).toString().trim();

function documentApp(folder: string, options: { readonly address?: string; readonly name?: string; readonly git?: boolean } = {}): string {
  const path = join(scratch, folder);
  mkdirSync(path, { recursive: true });
  writeFileSync(join(path, "app.json"), JSON.stringify({ ...DOCUMENT, ...(options.name ? { name: options.name } : {}), ...(options.address ? { address: options.address } : {}) }, null, 2));
  if (options.git !== false) {
    git(path, "init", "-q");
    git(path, "add", ".");
    git(path, "commit", "-q", "-m", `The first commit of ${folder}`);
  }
  return path;
}

const said: string[] = [];
const quiet = () => {
  said.length = 0;
  vi.spyOn(process.stdout, "write").mockImplementation((text) => (said.push(String(text)), true));
  vi.spyOn(process.stderr, "write").mockImplementation((text) => (said.push(String(text)), true));
};

/** A raw request, for the headers fetch will not let a test set. */
function raw(url: string, method: string, headers: Record<string, string>, body?: string): Promise<{ status: number; text: string; type: string }> {
  return new Promise((done, fail) => {
    const req = request(url, { method, headers }, (res) => {
      let text = "";
      res.on("data", (chunk) => (text += chunk));
      res.on("end", () => done({ status: res.statusCode ?? 0, text, type: String(res.headers["content-type"] ?? "") }));
    });
    req.on("error", fail);
    req.end(body);
  });
}

const post = (hubAt: RunningHub, path: string, body: unknown, headers: Record<string, string> = keyed) => fetch(`${hubAt.url}${path}`, { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body) });

let running: RunningHub;
const work = join(scratch, "work");
let trips: string;
let tripsCopy: string;
let garden: string;

beforeAll(async () => {
  process.env["GRAVIEW_HOME"] = home;
  process.env["GRAVIEW_DOOR_KEY"] = KEY;
  trips = documentApp("work/school/trips", { address: "@school/trips", name: "Field trips" });
  // A second checkout of the same app: a clone, sharing its history.
  tripsCopy = join(scratch, "work", "school", "trips-2");
  execFileSync("git", ["clone", "-q", trips, tripsCopy], { stdio: "pipe" });
  garden = documentApp("work/home/garden", { name: "Garden", git: false });
  running = (await startHub({ port: 0 })) as RunningHub;
});

afterEach(() => vi.restoreAllMocks());

afterAll(async () => {
  await running.close();
  if (before.home === undefined) delete process.env["GRAVIEW_HOME"];
  else process.env["GRAVIEW_HOME"] = before.home;
  if (before.key === undefined) delete process.env["GRAVIEW_DOOR_KEY"];
  else process.env["GRAVIEW_DOOR_KEY"] = before.key;
  rmSync(scratch, { recursive: true, force: true });
});

describe("the hub manages its apps", () => {
  it("refuses every new route without the key, and from another origin or host even with it", async () => {
    for (const [path, body] of [
      ["/hub/look", { path: trips }],
      ["/hub/use", { path: trips }],
      ["/hub/scan", { roots: [work] }],
    ] as const) {
      expect((await post(running, path, body, {})).status, path).toBe(401);
      expect((await post(running, path, body, { authorization: "Bearer not-the-key-at-all-0123456789" })).status, path).toBe(401);
      expect((await raw(`${running.url}${path}`, "POST", { origin: "https://elsewhere.example", "content-type": "application/json", ...keyed }, JSON.stringify(body))).status, path).toBe(403);
      expect((await raw(`${running.url}${path}`, "POST", { host: `elsewhere.example:${running.port}`, "content-type": "application/json", ...keyed }, JSON.stringify(body))).status, path).toBe(403);
    }
    expect(readRegistry(join(home, "hub.json")).apps).toEqual({});
  });

  it("tells a browser at the bare address what to run, and says nothing of the hub or its apps", async () => {
    await post(running, "/hub/apps", { path: trips });
    try {
      const page = await raw(`${running.url}/`, "GET", { accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" });
      expect(page.status).toBe(401);
      expect(page.type).toMatch(/text\/html/);
      expect(page.text).toContain("graview hub open");
      expect(page.text).not.toContain(HUB_KEY);
      expect(page.text).not.toMatch(/Field trips|@school|trips/);
      // A program that asks for JSON is answered in JSON, as before.
      const json = await raw(`${running.url}/`, "GET", { accept: "application/json" });
      expect(json.status).toBe(401);
      expect(json.type).toMatch(/application\/json/);
      expect(JSON.parse(json.text)).toHaveProperty("error");
    } finally {
      await fetch(`${running.url}/hub/apps?address=@school/trips`, { method: "DELETE", headers: keyed });
    }
  });

  it("looks at a folder before it is added: the address it lands at, the space chosen for one that declares none, and a second checkout", async () => {
    const look = (await (await post(running, "/hub/look", { path: trips })).json()) as FolderLook;
    expect(look).toMatchObject({ path: trips, kind: "document", address: "@school/trips", declared: true, name: "Field trips" });
    const undeclared = (await (await post(running, "/hub/look", { path: garden })).json()) as FolderLook;
    expect(undeclared).toMatchObject({ address: "@home/garden", declared: false, space: "home" });
    const chosen = (await (await post(running, "/hub/look", { path: garden, space: "Allotment" })).json()) as FolderLook;
    expect(chosen).toMatchObject({ address: "@allotment/garden", space: "allotment" });
    // Nothing was written by looking.
    expect(readRegistry(join(home, "hub.json")).apps).toEqual({});
    expect((await post(running, "/hub/look", { path: "relative/folder" })).status).toBe(404);

    expect((await post(running, "/hub/apps", { path: trips })).status).toBe(200);
    const second = (await (await post(running, "/hub/look", { path: tripsCopy })).json()) as FolderLook;
    expect(second).toMatchObject({ address: "@school/trips", beside: { address: "@school/trips", path: trips, sharesHistory: true } });
    const again = (await (await post(running, "/hub/look", { path: trips })).json()) as FolderLook;
    expect(again.registered).toBe("@school/trips");
  });

  it("adds a second checkout, makes it current, removes one checkout, then the app", async () => {
    expect((await post(running, "/hub/apps", { path: tripsCopy })).status).toBe(200);
    expect((await post(running, "/hub/apps", { path: "relative/folder" })).status).toBe(400);
    const current = () => readRegistry(join(home, "hub.json")).apps["@school/trips"]?.checkouts.find((one) => one.current)?.path;
    expect(current()).toBe(trips);
    const used = await post(running, "/hub/use", { path: tripsCopy });
    expect(used.status).toBe(200);
    expect(current()).toBe(tripsCopy);
    expect((await fetch(`${running.url}/hub/apps?path=${encodeURIComponent(tripsCopy)}`, { method: "DELETE", headers: keyed })).status).toBe(200);
    expect(current()).toBe(trips);
    expect((await fetch(`${running.url}/hub/apps?address=${encodeURIComponent("@school/trips")}`, { method: "DELETE", headers: keyed })).status).toBe(200);
    expect(readRegistry(join(home, "hub.json")).apps).toEqual({});
    // The undeclared app, added in the space chosen for it.
    expect((await post(running, "/hub/apps", { path: garden, space: "allotment" })).status).toBe(200);
    expect(Object.keys(readRegistry(join(home, "hub.json")).apps)).toEqual(["@allotment/garden"]);
    await fetch(`${running.url}/hub/apps?address=@allotment/garden`, { method: "DELETE", headers: keyed });
  });

  it("hands the page each app's folder beside its name, to show it by, and the address stays its package's", async () => {
    const project = join(scratch, "elsewhere", "pele-dot-wiki");
    mkdirSync(join(project, "src", "footballer", "data"), { recursive: true });
    writeFileSync(join(project, "package.json"), JSON.stringify({ name: "pele", private: true }));
    writeFileSync(join(project, "src", "footballer", "data", "app.json"), JSON.stringify({ ...DOCUMENT, name: "Pelé" }, null, 2));
    git(project, "init", "-q");
    const data = join(project, "src", "footballer", "data");
    const look = (await (await post(running, "/hub/look", { path: data })).json()) as FolderLook;
    expect(look).toMatchObject({ address: "@elsewhere/pele", folder: "pele-dot-wiki", declared: false });
    expect((await post(running, "/hub/apps", { path: data })).status).toBe(200);
    try {
      const listed = (await (await fetch(`${running.url}/hub/apps`, { headers: keyed })).json()) as { apps: { address: string; name: string; folder?: string }[] };
      expect(listed.apps).toEqual([expect.objectContaining({ address: "@elsewhere/pele", name: "Pelé", folder: "pele-dot-wiki" })]);
      const described = (await (await post(running, "/universe/describe", {})).json()) as { apps: { app: { address: string; name: string }; host: { kind: string; folder?: string } }[] };
      expect(described.apps).toEqual([expect.objectContaining({ app: expect.objectContaining({ address: "@elsewhere/pele", name: "Pelé" }), host: expect.objectContaining({ kind: "local", folder: "pele-dot-wiki" }) })]);
    } finally {
      await fetch(`${running.url}/hub/apps?address=@elsewhere/pele`, { method: "DELETE", headers: keyed });
    }
  });

  it("streams a scan's progress and findings a line at a time, registered ones said", async () => {
    await post(running, "/hub/apps", { path: trips });
    try {
      const answered = await fetch(`${running.url}/hub/scan`, { method: "POST", headers: { ...keyed, "content-type": "application/json", accept: "application/x-ndjson" }, body: JSON.stringify({ roots: [work] }) });
      expect(answered.headers.get("content-type")).toMatch(/x-ndjson/);
      const events = (await answered.text()).trim().split("\n").map((line) => JSON.parse(line) as ScanEvent);
      expect(events[0]).toMatchObject({ type: "looking", roots: [work] });
      // The clone shares the original's history: one app, with the clone beside it.
      expect(events.at(-1)).toMatchObject({ type: "done", found: 2, checkouts: 1 });
      const found = events.flatMap((event) => (event.type === "found" ? [event.app] : []));
      const tripsFound = found.filter((one) => one.path === trips).at(-1);
      expect(tripsFound?.registered).toBe("@school/trips");
      expect(tripsFound?.checkouts).toEqual([expect.objectContaining({ path: tripsCopy, worktree: false })]);
      expect(found.find((one) => one.path === garden)?.registered).toBeUndefined();
    } finally {
      await fetch(`${running.url}/hub/apps?address=@school/trips`, { method: "DELETE", headers: keyed });
    }
  });

  it("stops a scan when its asker hangs up", async () => {
    const wide = join(scratch, "wide");
    for (let i = 0; i < 3000; i++) mkdirSync(join(wide, `folder-${i}`, "a", "b"), { recursive: true });
    const begin = async () => {
      const control = new AbortController();
      const answered = await fetch(`${running.url}/hub/scan`, { method: "POST", headers: { ...keyed, "content-type": "application/json", accept: "application/x-ndjson" }, body: JSON.stringify({ roots: [wide] }), signal: control.signal });
      const reader = answered.body!.getReader();
      await reader.read();
      return control;
    };
    // Two scans at once is the most the hub runs: a third is refused while both walk.
    const [one, two] = [await begin(), await begin()];
    const ask = () => fetch(`${running.url}/hub/scan`, { method: "POST", headers: { ...keyed, "content-type": "application/json" }, body: JSON.stringify({ roots: [join(work, "school")] }) });
    expect((await ask()).status).toBe(429);
    one.abort();
    two.abort();
    // Hung up on, both stop walking at once and give their places back.
    await new Promise((done) => setTimeout(done, 50));
    expect((await ask()).status).toBe(200);
  });
});

describe("graview hub scan", () => {
  it("prints the apps a scan finds, unregistered first, and --add registers them", async () => {
    quiet();
    expect(await hub(["scan", work])).toBe(0);
    vi.restoreAllMocks();
    const printed = said.join("");
    expect(printed).toContain("@school/trips");
    expect(printed).toContain("@home/garden");
    expect(printed).toContain(trips);
    expect(printed).toContain(`also in 1 other checkout: ${tripsCopy}`);
    expect(readRegistry(join(home, "hub.json")).apps).toEqual({});
    quiet();
    expect(await hub(["scan", join(work, "school"), "--add"])).toBe(0);
    vi.restoreAllMocks();
    expect(Object.keys(readRegistry(join(home, "hub.json")).apps)).toEqual(["@school/trips"]);
    // The app is registered once, by its first checkout; the clone beside it is added by naming it.
    expect(readRegistry(join(home, "hub.json")).apps["@school/trips"]!.checkouts.map((one) => one.path)).toEqual([trips]);
  });
});
