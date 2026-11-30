import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createFileAdapter, heldBy, holdFileOf, holdStore, hubLockFile, localHubDoor, NO_LOCAL_HUB, serveStore } from "@graview/ship";
import { compileDocument } from "@graview/core/check";
import { doorCookie, hubKey, hubKeyFile, hubProof } from "@graview/ship/dev";
import { hub } from "@graview/hub/cli";
import { hubHome, listApps, readRegistry, registerFolder, startHub, useFolder, type RunningHub } from "@graview/hub";

/*
 * THE LOCAL HUB (FR-242): one process on 127.0.0.1 that knows the apps a
 * person registered, by the address each declares, with every checkout of
 * one app under it; that answers only with this machine's user's key; and
 * that reads an app's store through the server holding it, never a second
 * reader of its files. Every test here runs under a temporary GRAVIEW_HOME.
 */

const FIXTURES = new URL("../../../core/tests/document/fixtures/", import.meta.url);
const DOCUMENT = JSON.parse(readFileSync(new URL("field-trips.gdd.json", FIXTURES), "utf8")) as Record<string, unknown>;
const SEED = readFileSync(new URL("field-trips.seed.json", FIXTURES), "utf8");
const KEY = "a-test-key-for-the-local-hub-0123456789";

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "graview-hub-test-")));
const home = join(scratch, "home");
const before = { home: process.env["GRAVIEW_HOME"], key: process.env["GRAVIEW_DOOR_KEY"] };

const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", ...args], { cwd, stdio: "pipe" }).toString().trim();

/** A checkout of a document app: its app.json (declaring `address` when given), a seed beside it when asked, in a git repository of its own. */
function documentApp(folder: string, options: { readonly address?: string; readonly name?: string; readonly seed?: boolean; readonly message?: string } = {}): string {
  const path = join(scratch, folder);
  mkdirSync(path, { recursive: true });
  writeFileSync(join(path, "app.json"), JSON.stringify({ ...DOCUMENT, ...(options.name ? { name: options.name } : {}), ...(options.address ? { address: options.address } : {}) }, null, 2));
  if (options.seed) writeFileSync(join(path, "app.seed.json"), SEED);
  writeFileSync(join(path, ".gitignore"), "data/\n");
  git(path, "init", "-q");
  git(path, "add", ".");
  git(path, "commit", "-q", "-m", options.message ?? `The first commit of ${folder}`);
  return path;
}

const said: string[] = [];
const quiet = () => {
  said.length = 0;
  vi.spyOn(process.stdout, "write").mockImplementation((text) => (said.push(String(text)), true));
  vi.spyOn(process.stderr, "write").mockImplementation((text) => (said.push(String(text)), true));
};

const registry = () => join(home, "hub.json");
const HUB_KEY = hubKey(KEY);
const keyed = { authorization: `Bearer ${HUB_KEY}` };

/** A raw request, for the headers fetch will not let a test set. */
function raw(url: string, headers: Record<string, string>): Promise<number> {
  return new Promise((done, fail) => {
    const req = request(url, { headers }, (res) => {
      res.resume();
      done(res.statusCode ?? 0);
    });
    req.on("error", fail);
    req.end();
  });
}

async function mcp(url: string, method: string, params: Record<string, unknown> = {}): Promise<{ status: number; body: { result?: { content?: { text: string }[]; tools?: { name: string }[]; isError?: boolean }; error?: { message: string } } }> {
  const answered = await fetch(url, { method: "POST", headers: { ...keyed, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  return { status: answered.status, body: (await answered.json()) as never };
}

beforeAll(() => {
  process.env["GRAVIEW_HOME"] = home;
  process.env["GRAVIEW_DOOR_KEY"] = KEY;
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(() => {
  if (before.home === undefined) delete process.env["GRAVIEW_HOME"];
  else process.env["GRAVIEW_HOME"] = before.home;
  if (before.key === undefined) delete process.env["GRAVIEW_DOOR_KEY"];
  else process.env["GRAVIEW_DOOR_KEY"] = before.key;
  rmSync(scratch, { recursive: true, force: true });
});

describe("the local hub", () => {
  it("nothing is written under the real home folder by any test", () => {
    const set = process.env["GRAVIEW_HOME"];
    delete process.env["GRAVIEW_HOME"];
    try {
      expect(() => hubHome()).toThrow(/set GRAVIEW_HOME/);
    } finally {
      process.env["GRAVIEW_HOME"] = set;
    }
    expect(hubHome()).toBe(home);
    expect(hubLockFile()).toBe(join(home, "hub.lock"));
  });

  it("the hub listens on loopback only and refuses a request without the key", async () => {
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      expect(new URL(running.url).hostname).toBe("127.0.0.1");
      expect((await fetch(`${running.url}/hub/health`)).status).toBe(401);
      expect((await fetch(`${running.url}/hub/health`, { headers: { authorization: "Bearer not-the-key-at-all-0123456789" } })).status).toBe(401);
      expect((await fetch(`${running.url}/hub/apps`, { method: "POST", body: "{}" })).status).toBe(401);
      expect((await fetch(`${running.url}/mcp`, { method: "POST", body: "{}" })).status).toBe(401);
      expect((await fetch(`${running.url}/hub/health`, { headers: keyed })).status).toBe(200);
      // A name that is not this machine's loopback (a page rebinding its own name here), or another site's page: refused even with the key.
      expect(await raw(`${running.url}/hub/health`, { host: `elsewhere.example:${running.port}`, ...keyed })).toBe(403);
      expect(await raw(`${running.url}/hub/health`, { origin: "https://elsewhere.example", ...keyed })).toBe(403);
      // The address it prints carries the key, which a page trades for a cookie and is sent on without it.
      const traded = await fetch(`${running.url}/?graview_hub=${HUB_KEY}`, { redirect: "manual" });
      expect(traded.status).toBe(303);
      expect(traded.headers.get("location")).toBe("/");
      expect(traded.headers.get("set-cookie")).toMatch(/HttpOnly; SameSite=Strict/);
    } finally {
      await running.close();
    }
  });

  it("the hub's key is kept to the hub: the door's key and the door's cookie do not open it, the hub's key does", async () => {
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      expect(HUB_KEY).not.toBe(KEY);
      expect((await fetch(`${running.url}/hub/health`, { headers: { authorization: `Bearer ${KEY}` } })).status).toBe(401);
      expect((await fetch(`${running.url}/hub/health`, { headers: { cookie: doorCookie(KEY) } })).status).toBe(401);
      expect((await fetch(`${running.url}/?graview_door=${KEY}`, { redirect: "manual" })).status).toBe(401);
      expect((await fetch(`${running.url}/hub/health`, { headers: keyed })).status).toBe(200);
      // Written beside the door's key for the agents' line, this user's alone.
      expect(readFileSync(hubKeyFile(home), "utf8").trim()).toBe(HUB_KEY);
    } finally {
      await running.close();
    }
  });

  it("hub open and hub status print no key for a lock whose listener does not answer as the hub", async () => {
    const { createServer } = await import("node:http");
    const other = createServer((_req, res) => res.end("{}"));
    await new Promise<void>((done) => other.listen(0, "127.0.0.1", () => done()));
    const at = `http://127.0.0.1:${(other.address() as { port: number }).port}`;
    writeFileSync(hubLockFile(), JSON.stringify({ command: "hub", pid: process.pid, url: at, since: new Date().toISOString() }));
    try {
      quiet();
      expect(await hub(["open"])).toBe(1);
      expect(await hub(["status"])).toBe(1);
      vi.restoreAllMocks();
      expect(said.join("")).not.toContain(HUB_KEY);
      expect(said.join("")).not.toContain("Authorization");
    } finally {
      rmSync(hubLockFile(), { force: true });
      await new Promise<void>((done) => other.close(() => done()));
    }
  });

  it("the hub proves it holds its key for a caller's nonce, and says nothing else without the key", async () => {
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      const nonce = "a-nonce-the-caller-chose-0123456789";
      const answered = await fetch(`${running.url}/hub/health?nonce=${nonce}`);
      expect(answered.status).toBe(200);
      expect(await answered.json()).toEqual({ proof: hubProof(nonce, running.port, HUB_KEY) });
      expect((await fetch(`${running.url}/hub/health?nonce=short`)).status).toBe(400);
    } finally {
      await running.close();
    }
  });

  it("the hub's cookie is good for one run of the hub alone, and lasts the browser's session", async () => {
    const cookieOfRun = async (): Promise<string> => {
      const running = (await startHub({ port: 0 })) as RunningHub;
      try {
        const traded = await fetch(`${running.url}/?graview_hub=${HUB_KEY}`, { redirect: "manual" });
        const set = traded.headers.get("set-cookie") ?? "";
        expect(set).not.toMatch(/Max-Age|Expires/i);
        const pair = set.split(";")[0]!;
        expect(pair.split("=")[1]).not.toBe(HUB_KEY);
        expect((await fetch(`${running.url}/hub/health`, { headers: { cookie: pair } })).status).toBe(200);
        return pair.split("=")[1]!;
      } finally {
        await running.close();
      }
    };
    const first = await cookieOfRun();
    const second = await cookieOfRun();
    expect(second).not.toBe(first);
  });

  it("a second hub start says where the running hub is and starts nothing", async () => {
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      quiet();
      expect(await hub(["start"])).toBe(0);
      vi.restoreAllMocks();
      expect(said.join("")).toContain(`the local hub already runs at ${running.url} (pid ${process.pid}); nothing was started`);
      expect(heldBy(hubLockFile())?.pid).toBe(process.pid);
      const again = await startHub({ port: 0 });
      expect("heldBy" in again && again.heldBy.url).toBe(running.url);
    } finally {
      await running.close();
    }
  });

  it("a hub lock left by a killed process is taken over", async () => {
    const gone = spawnSync(process.execPath, ["-e", ""]).pid!;
    writeFileSync(hubLockFile(), JSON.stringify({ command: "hub", pid: gone, url: "http://127.0.0.1:1", since: "2026-11-30T00:00:00.000Z" }));
    quiet();
    expect(await hub(["status"])).toBe(1);
    vi.restoreAllMocks();
    expect(said.join("")).toContain("no local hub is running");
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      expect(running.tookOverFrom?.pid).toBe(gone);
      expect(heldBy(hubLockFile())).toMatchObject({ command: "hub", pid: process.pid, url: running.url });
    } finally {
      await running.close();
    }
    expect(heldBy(hubLockFile())).toBeNull();
  });

  it("adding a second checkout of one address lists one app with two checkouts and keeps the first current", async () => {
    const first = documentApp("pricing", { address: "@neumo/pricing", name: "Pricing" });
    const second = join(scratch, "pricing-2");
    execFileSync("git", ["clone", "-q", first, second]);
    git(second, "checkout", "-q", "-b", "feature-x");
    const added = await registerFolder(registry(), { path: first });
    expect(added).toMatchObject({ ok: true, address: "@neumo/pricing" });
    const again = await registerFolder(registry(), { path: second });
    expect(again.ok).toBe(true);
    expect(again.said).toBe(`@neumo/pricing is already here at ${first}. Added ${realpathSync(second)} (feature-x) as another checkout; ${first} stays current. graview hub use ${realpathSync(second)} switches.`);
    const apps = (await listApps(readRegistry(registry()))).filter((app) => app.address === "@neumo/pricing");
    expect(apps).toHaveLength(1);
    expect(apps[0]!.checkouts.map((checkout) => [checkout.path, checkout.current, checkout.branch])).toEqual([
      [first, true, "main"],
      [realpathSync(second), false, "feature-x"],
    ]);
    expect(useFolder(registry(), second).said).toBe(`${realpathSync(second)} is now the current checkout of @neumo/pricing.`);
    expect((await listApps(readRegistry(registry()))).find((app) => app.address === "@neumo/pricing")!.checkouts.find((checkout) => checkout.current)!.path).toBe(realpathSync(second));
    useFolder(registry(), first);
  });

  it("two folders declaring one address with no shared history are refused in a sentence", async () => {
    const other = documentApp("other-pricing", { address: "@neumo/pricing", message: "Somebody else's pricing" });
    const refused = await registerFolder(registry(), { path: other });
    expect(refused).toEqual({
      ok: false,
      said: `${other} also declares @neumo/pricing, but shares no history with ${join(scratch, "pricing")}, so it looks like a different app. Give it its own address, or say --same-app if it is a copy.`,
    });
    expect(readRegistry(registry()).apps["@neumo/pricing"]!.checkouts).toHaveLength(2);
  });

  it("an app with no build is listed as not built, with the command to build it", async () => {
    const path = join(scratch, "crm");
    mkdirSync(path);
    writeFileSync(join(path, "package.json"), JSON.stringify({ name: "crm", private: true, graview: { entry: "dist/domain/app.js", data: "data" } }));
    writeFileSync(join(path, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
    const added = await registerFolder(registry(), { path, space: "neumo" });
    expect(added).toMatchObject({ ok: true, address: "@neumo/crm" });
    expect(added.said).toContain('It declares no address; add "address": "@neumo/crm" to its declaration');
    expect(added.said).toContain(`It is not built yet: run pnpm build in ${path}.`);
    const app = (await listApps(readRegistry(registry()))).find((one) => one.address === "@neumo/crm")!;
    expect(app).toMatchObject({ state: "not-built", said: `not built: run pnpm build in ${path}`, declared: false });
  });

  it("a folder that holds no declaration is refused in a sentence", async () => {
    const path = join(scratch, "nothing-here");
    mkdirSync(path);
    expect(await registerFolder(registry(), { path })).toEqual({ ok: false, said: `${path} holds no Graview declaration: no package.json and no app.json.` });
  });

  it("an app with only a seed is read from the seed and said to be seed-only", async () => {
    const path = documentApp("trips", { address: "@school/trips", seed: true });
    expect((await registerFolder(registry(), { path })).ok).toBe(true);
    const app = (await listApps(readRegistry(registry()))).find((one) => one.address === "@school/trips")!;
    expect(app).toMatchObject({ state: "seed-only", said: "only a seed: no live store on this machine, so it is read from app.seed.json" });
    const page = join(scratch, "page");
    mkdirSync(page, { recursive: true });
    writeFileSync(join(page, "index.html"), "<!doctype html><div id=graview-app></div>");
    const running = (await startHub({ port: 0, preview: { page } })) as RunningHub;
    try {
      const opened = await fetch(`${running.url}/@school/trips/`, { headers: keyed, redirect: "manual" });
      expect(opened.status).toBe(303);
      const at = new URL(opened.headers.get("location")!);
      const key = at.searchParams.get("graview_key")!;
      const state = (await (await fetch(`${at.origin}/graview/state`, { headers: { "x-graview-key": key, "x-graview-seat": "preview", "x-graview-roles": "" } })).json()) as { nodes?: { name?: string }[]; snapshot?: { nodes?: { name?: string }[] } };
      const names = JSON.stringify(state);
      expect(names).toContain("Natural History Museum");
      // Read from the seed: nothing is written beside it, and nobody holds its data folder.
      expect(heldBy(holdFileOf(join(path, "data"), "folder"))).toBeNull();
      expect(() => readFileSync(join(path, "data", "Field trips", "snapshot.json"))).toThrow();
    } finally {
      await running.close();
    }
  });

  it("the hub reads a store a running serve holds through that serve, and never takes its hold", async () => {
    const path = documentApp("served", { address: "@school/served", seed: true });
    expect((await registerFolder(registry(), { path })).ok).toBe(true);
    const compiled = compileDocument(DOCUMENT);
    if (!compiled.ok) throw new Error("the fixture does not compile");
    const data = join(path, "data");
    const hold = holdStore(holdFileOf(data, "folder"), "serve");
    if ("heldBy" in hold) throw new Error("held already");
    const { unseatedSnapshot } = await import("@graview/core");
    const { readSnapshot } = await import("@graview/core/snapshot");
    const served = await serveStore({ app: compiled.app as never, adapter: createFileAdapter(data), seed: unseatedSnapshot(readSnapshot(SEED).snapshot as never) as never, port: 0, host: "127.0.0.1", trustSeatHeaders: true, ownOrigin: true, key: "the-serve-runs-key-0123456789", where: data });
    // The hold says the address serveStore names (localhost); graview serve tells the hub the 127.0.0.1 it listens on.
    const url = `http://127.0.0.1:${served.port}`;
    hold.serving(served.url);
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      // Before the serve says where it answers, the hub refuses rather than opening the store a second time.
      const refused = await fetch(`${running.url}/@school/served/`, { headers: keyed });
      expect(refused.status).toBe(409);
      expect(await refused.text()).toContain("never opens a store another process holds");
      // The serve tells the hub where it answers (graview serve does as it starts, when the hub lists it or --hub registers it).
      const told = await localHubDoor("POST", { path, data, holder: { command: "serve", url, key: "the-serve-runs-key-0123456789", pid: process.pid } });
      expect(told).toMatchObject({ status: 200, body: { registered: true, said: `@school/served is already registered at ${path}.` } });
      const tools = await mcp(`${running.url}/@school/served/mcp`, "tools/list");
      expect(tools.body.result?.tools?.map((tool) => tool.name)).toEqual(expect.arrayContaining(["search_graph", "get_node"]));
      const found = await mcp(`${running.url}/@school/served/mcp`, "tools/call", { name: "search_graph", arguments: { query: "Kew" } });
      expect(found.body.result?.content?.[0]?.text).toContain("Kew Gardens");
      // An act lands on the serve's store, judged there, as an agent acting for the person.
      const acted = await mcp(`${running.url}/@school/served/mcp`, "tools/call", { name: "add-teacher", arguments: { name: "Ms Okafor" } });
      expect(acted.body.result?.isError).not.toBe(true);
      expect(served.store.graph.allNodes().some((node) => (node as { name?: string }).name === "Ms Okafor")).toBe(true);
      expect(served.store.log.all().at(-1)?.author).toMatchObject({ kind: "agent", id: "hub-agent" });
      expect(heldBy(holdFileOf(data, "folder"))).toMatchObject({ command: "serve", url: served.url });
      // The serve draws no page: the hub says so rather than sending a person to it.
      const page = await fetch(`${running.url}/@school/served/`, { headers: keyed });
      expect(await page.text()).toContain("is served by graview serve on");
    } finally {
      await running.close();
      await served.close();
      hold.release();
    }
  });

  it("the hub's own tools list the apps here and open one", async () => {
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      const listed = await mcp(`${running.url}/mcp`, "tools/call", { name: "describe_universe", arguments: {} });
      const apps = JSON.parse(listed.body.result!.content![1]!.text) as { apps: { app: { address: string }; state: string }[] };
      expect(apps.apps.map((app) => app.app.address)).toEqual(expect.arrayContaining(["@neumo/pricing", "@neumo/crm", "@school/trips"]));
      expect(apps.apps.find((app) => app.app.address === "@neumo/crm")?.state).toBe("not-built");
      const opened = await mcp(`${running.url}/mcp`, "tools/call", { name: "open_app", arguments: { app: "@neumo/pricing" } });
      expect(JSON.parse(opened.body.result!.content![0]!.text)).toMatchObject({ address: "@neumo/pricing", url: `${running.url}/@neumo/pricing/`, mcp: `${running.url}/@neumo/pricing/mcp` });
    } finally {
      await running.close();
    }
  });

  it("Register with local hub adds the app, and with no hub running says how to start one", async () => {
    const path = documentApp("notes", { address: "@me/notes" });
    expect(await localHubDoor("POST", { path })).toEqual({ status: 503, body: { said: NO_LOCAL_HUB, registered: false } });
    expect(NO_LOCAL_HUB).toBe("No local hub is running. Start one with `graview hub start`, then choose this again.");
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      expect((await localHubDoor("GET", { path })).body).toEqual({ available: true, hub: true, registered: false });
      expect(await localHubDoor("POST", { path })).toEqual({ status: 200, body: { said: `Registered @me/notes at ${path}.`, registered: true, address: "@me/notes" } });
      expect((await localHubDoor("GET", { path })).body).toEqual({ available: true, hub: true, registered: true });
      expect(await localHubDoor("DELETE", { path })).toEqual({ status: 200, body: { said: `Removed @me/notes (${path}) from the local hub. Its data is untouched.`, registered: false } });
    } finally {
      await running.close();
    }
  });
});
