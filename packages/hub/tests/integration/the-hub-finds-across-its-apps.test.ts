import { execFileSync } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hubKey } from "@graview/ship/dev";
import { LocalUniverseHost, registerFolder, startHub, type RunningHub } from "@graview/hub";
import { findEverywhere, isRefused } from "@graview/hub/runtime";

/*
 * THE HUB FINDS ACROSS ITS APPS (FR-244 over FR-242): the universe's three
 * answers served by the local hub, over the apps registered on this machine,
 * each app asked as the seat the registry names for it. Every test runs
 * under a temporary GRAVIEW_HOME.
 */

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "graview-hub-universe-")));
const home = join(scratch, "home");
const before = { home: process.env["GRAVIEW_HOME"], key: process.env["GRAVIEW_DOOR_KEY"] };
const KEY = "a-test-key-for-the-hub-universe-0123456789";

const ROSTER = {
  format: "graview-document",
  formatVersion: 1,
  name: "Roster",
  address: "@club/roster",
  kinds: { player: { noun: "player", plural: "players", label: "{name}", fields: { name: { type: "string", required: true }, phone: { type: "string" }, status: { type: "enum", options: ["open", "closed"] } } } },
  acts: { "add-player": { title: "Add a player", creates: "player" } },
  roles: ["coach", "parent"],
  policy: { grants: [{ roles: ["coach"], mutations: "*" }], sees: [{ roles: ["coach"], kinds: ["player"] }, { roles: ["parent"], kinds: ["player"], hide: ["phone"] }] },
};
const ROSTER_SEED = {
  nodes: [
    { id: "player:ann", kind: "player", name: "Ann Hollis", phone: "07700 900731", status: "open" },
    { id: "player:bo", kind: "player", name: "Bo Fenwick", phone: "07700 900732", status: "closed" },
  ],
  edges: [],
};
const FIXTURES = {
  format: "graview-document",
  formatVersion: 1,
  name: "Fixtures",
  address: "@club/fixtures",
  kinds: { match: { noun: "match", plural: "matches", label: "{title}", fields: { title: { type: "string", required: true }, ground: { type: "string" } } } },
  acts: { "add-match": { title: "Add a match", creates: "match" } },
};
const FIXTURES_SEED = { nodes: [{ id: "match:hollis", kind: "match", title: "Hollis Cup final", ground: "Fenwick Park" }], edges: [] };

const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", ...args], { cwd, stdio: "pipe" });

function documentApp(folder: string, document: Record<string, unknown>, seed: unknown): string {
  const path = join(scratch, folder);
  mkdirSync(path, { recursive: true });
  writeFileSync(join(path, "app.json"), JSON.stringify(document, null, 2));
  writeFileSync(join(path, "app.seed.json"), JSON.stringify(seed, null, 2));
  git(path, "init", "-q");
  git(path, "add", ".");
  git(path, "commit", "-q", "-m", `The first commit of ${folder}`);
  return path;
}

const keyed = () => ({ authorization: `Bearer ${hubKey(KEY)}`, "content-type": "application/json" });
const post = async (url: string, body: unknown) => {
  const answered = await fetch(url, { method: "POST", headers: keyed(), body: JSON.stringify(body) });
  return { status: answered.status, body: (await answered.json()) as Record<string, unknown> };
};
async function mcp(url: string, method: string, params: Record<string, unknown> = {}) {
  const answered = await fetch(url, { method: "POST", headers: keyed(), body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  return (await answered.json()) as { result?: { content?: { text: string }[]; tools?: { name: string }[]; isError?: boolean } };
}

let roster = "";
let fixtures = "";

beforeAll(async () => {
  process.env["GRAVIEW_HOME"] = home;
  process.env["GRAVIEW_DOOR_KEY"] = KEY;
  roster = documentApp("roster", ROSTER, ROSTER_SEED);
  fixtures = documentApp("fixtures", FIXTURES, FIXTURES_SEED);
  // The person sits in the roster as a parent, whose sight keeps the phone numbers from them.
  expect((await registerFolder(join(home, "hub.json"), { path: roster, roles: ["parent"] })).ok).toBe(true);
  expect((await registerFolder(join(home, "hub.json"), { path: fixtures })).ok).toBe(true);
});

afterAll(() => {
  if (before.home === undefined) delete process.env["GRAVIEW_HOME"];
  else process.env["GRAVIEW_HOME"] = before.home;
  if (before.key === undefined) delete process.env["GRAVIEW_DOOR_KEY"];
  else process.env["GRAVIEW_DOOR_KEY"] = before.key;
  rmSync(scratch, { recursive: true, force: true });
});

describe("the hub finds across its apps", () => {
  it("finds one word in two registered apps, each group named by the app's address", async () => {
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      const found = await post(`${running.url}/universe/find`, { query: "Hollis" });
      expect(found.status).toBe(200);
      const groups = found.body["groups"] as { app: { address: string }; hits: { id: string; url: string }[] }[];
      expect(groups.map((group) => group.app.address).sort()).toEqual(["@club/fixtures", "@club/roster"]);
      expect(groups.find((group) => group.app.address === "@club/roster")!.hits.map((hit) => hit.id)).toEqual(["player:ann"]);
      expect(groups.find((group) => group.app.address === "@club/fixtures")!.hits[0]!.url).toMatch(/^\/@club\/fixtures\//);
      // A condition narrows within an app.
      const open = await post(`${running.url}/universe/find`, { query: "kind:player status=open" });
      expect((open.body["groups"] as { hits: { id: string }[] }[]).flatMap((group) => group.hits.map((hit) => hit.id))).toEqual(["player:ann"]);
    } finally {
      await running.close();
    }
  });

  it("never returns a field the seat's sight keeps, in a hit, a summary or a shape kept on disk", async () => {
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      const found = await post(`${running.url}/universe/find`, { query: "900731" });
      expect((found.body["groups"] as { hits: unknown[] }[]).flatMap((group) => group.hits)).toEqual([]);
      // The query is said back as asked; nothing else of the answer carries it.
      expect(JSON.stringify({ ...found.body, query: undefined })).not.toContain("900731");
      const all = await post(`${running.url}/universe/find`, { query: "kind:player" });
      expect(JSON.stringify(all.body)).not.toContain("900731");
      const described = await post(`${running.url}/universe/describe`, {});
      expect(JSON.stringify(described.body)).not.toContain("900731");
      // The shape kept under Graview's folder holds the declaration's words and no record's.
      const kept = join(home, "hub", "shapes", "club", "roster.json");
      expect(existsSync(kept)).toBe(true);
      const text = readFileSync(kept, "utf8");
      expect(text).not.toContain("Ann Hollis");
      expect(text).not.toContain("900731");
      // Nothing was written beside either app: both were read from their seeds, held by nobody.
      expect(existsSync(join(roster, "data"))).toBe(false);
      expect(existsSync(join(fixtures, "data"))).toBe(false);
    } finally {
      await running.close();
    }
  });

  it("serves describe_universe, find_everywhere and route on /mcp, the Graverse's tools after them, and open_app", async () => {
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      const tools = await mcp(`${running.url}/mcp`, "tools/list");
      expect(tools.result?.tools?.map((tool) => tool.name)).toEqual([
        "describe_universe",
        "find_everywhere",
        "route",
        "graverse_kept",
        "bookmark_record",
        "make_collection",
        "save_search",
        "run_saved_search",
        "link_records",
        "forget_kept",
        "plan_change",
        "plan_merge",
        "plan_bulk_edit",
        "plan_move",
        "apply_plan",
        "undo_plan_part",
        "open_app",
      ]);
      const described = await mcp(`${running.url}/mcp`, "tools/call", { name: "describe_universe", arguments: {} });
      const description = JSON.parse(described.result!.content![1]!.text) as { apps: { app: { address: string } }[] };
      expect(description.apps.map((app) => app.app.address).sort()).toEqual(["@club/fixtures", "@club/roster"]);
      const found = await mcp(`${running.url}/mcp`, "tools/call", { name: "find_everywhere", arguments: { query: "Fenwick" } });
      expect(found.result?.isError).not.toBe(true);
      expect(JSON.parse(found.result!.content![1]!.text).groups).toHaveLength(2);
      const routed = await mcp(`${running.url}/mcp`, "tools/call", { name: "route", arguments: { said: "add a match" } });
      expect(routed.result?.isError).not.toBe(true);
      expect(JSON.parse(routed.result!.content![1]!.text).candidates[0].app.address).toBe("@club/fixtures");
    } finally {
      await running.close();
    }
  });

  it("hands the Graverse page one app's records live, as the seat, and nothing its sight keeps", async () => {
    const running = (await startHub({ port: 0 })) as RunningHub;
    try {
      const cloud = await post(`${running.url}/universe/cloud`, { app: "@club/roster" });
      expect(cloud.status).toBe(200);
      const answer = cloud.body as { kinds: { kind: string; count: number; path: string }[]; points: { id: string; k: number; label: string }[]; beyond: number };
      expect(answer.kinds).toEqual([{ kind: "player", count: 2, records: "/players", path: "/players" }]);
      expect(answer.points.map((point) => point.label).sort()).toEqual(["Ann Hollis", "Bo Fenwick"]);
      expect(answer.beyond).toBe(0);
      // The parent's sight keeps the phone numbers: not one reaches the page.
      expect(JSON.stringify(cloud.body)).not.toContain("900731");
      // An app the hub does not reach is refused, and nothing of it is said.
      const unknown = await post(`${running.url}/universe/cloud`, { app: "@club/nowhere" });
      expect(unknown.status).toBe(403);
      expect(unknown.body["refused"]).toBe("No app at @club/nowhere is in reach.");
      const asked = await fetch(`${running.url}/universe/cloud`, { headers: keyed() });
      expect(asked.status).toBe(405);
    } finally {
      await running.close();
    }
  });

  it("serves the Graverse page at its own address, its files under /graverse/, and nothing outside its folder", async () => {
    const page = join(scratch, "graverse-page");
    mkdirSync(page, { recursive: true });
    writeFileSync(join(page, "index.html"), "<!doctype html><title>Graverse</title><main id=graverse></main>");
    writeFileSync(join(page, "page.js"), "export {};");
    writeFileSync(join(scratch, "secret.js"), "export const secret = 1;");
    const running = (await startHub({ port: 0, graverse: page })) as RunningHub;
    try {
      const root = await fetch(`${running.url}/`, { headers: keyed() });
      expect(root.status).toBe(200);
      expect(root.headers.get("content-type")).toMatch(/^text\/html/);
      expect(await root.text()).toContain("<title>Graverse</title>");
      const script = await fetch(`${running.url}/graverse/page.js`, { headers: keyed() });
      expect(script.headers.get("content-type")).toMatch(/^text\/javascript/);
      expect((await fetch(`${running.url}/graverse/..%2Fsecret.js`, { headers: keyed() })).status).toBe(404);
      expect((await fetch(`${running.url}/graverse/missing.js`, { headers: keyed() })).status).toBe(404);
      // The page, like everything the hub serves, is this machine's user's alone.
      expect((await fetch(`${running.url}/`)).status).toBe(401);
    } finally {
      await running.close();
    }
  });

  it("names an app that answers too slowly and keeps the others' answers", async () => {
    let server: Server | undefined;
    try {
      // The roster answers through a server that never replies in time.
      server = createServer(() => {});
      await new Promise<void>((done) => server!.listen(0, "127.0.0.1", () => done()));
      const slowUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      const host = new LocalUniverseHost({ home, limits: { perAppMs: 200, callMs: 2_000 }, answersAt: (address) => (address === "@club/roster" ? { at: "server", url: slowUrl } : undefined) });
      const found = await findEverywhere(host, { person: { kind: "human", id: "preview", name: "You" } }, "Hollis");
      if (isRefused(found)) throw new Error(found.refused);
      expect(found.slow.map((app) => app.address)).toEqual(["@club/roster"]);
      expect(found.groups.map((group) => group.app.address)).toEqual(["@club/fixtures"]);
      expect(found.slow[0]!.name).toBe("Roster");
      expect(found.said).toMatch(/1 app slow/);
      expect(found.next).toBeDefined();
    } finally {
      server?.closeAllConnections();
      await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
    }
  });
});
