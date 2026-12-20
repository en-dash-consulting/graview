import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * A PUBLIC APP SERVED BY `graview serve` IS FOUND BY SEARCH AND AI (Graview
 * HQ feature:f-app-found-by-search-and-ai), run as a stranger runs it: the
 * built bin, a document, and a network in front said to be trusted, so a
 * crawler reaches it with no key. Each page is plain HTML whose head and
 * structured data say what it is; the sitemap lists exactly what a
 * visitor can open; the robots rules and llms.txt are answered; and a
 * field kept from visitors is in none of it, whatever seat a request
 * names in its headers.
 */
const CLI = fileURLToPath(new URL("../../dist/cli.js", import.meta.url));
const FOUND = fileURLToPath(new URL("../../dist/found/found.js", import.meta.url));
const BUILD_PAGE = fileURLToPath(new URL("../../../../scripts/build-preview-page.mjs", import.meta.url));
// Outside the checkout's harness ports (5190–5289): a worktree's own hundred.
const PORT = Number(process.env.GRAVIEW_PORT_BASE ?? 5700) + 91;
const SECRET = "NOTE-ZEBRA-41";
const SITE = "https://club.example";

const document = {
  format: "graview-document",
  formatVersion: 2,
  name: "Lions",
  description: "The under-tens.",
  purpose: { for: "Parents of the under-tens" },
  kinds: {
    game: {
      noun: "game",
      plural: "games",
      description: "Saturday games.",
      fields: { title: { type: "string", required: true }, kickoff: { type: "datetime" }, pitch: { type: "string" }, notes: { type: "text" } },
      label: "{title}",
    },
    player: { noun: "player", plural: "players", fields: { name: { type: "string", required: true } } },
  },
  acts: { "add-game": { title: "Add a game", creates: "game" } },
  policy: {
    grants: [{ roles: ["coach"], mutations: "*" }],
    sees: [
      { roles: "*", kinds: ["game"], hide: ["notes"] },
      { roles: ["coach"], kinds: ["game", "player"] },
    ],
  },
  findable: { kinds: { game: { is: "event", fields: { location: "pitch" } } } },
};
const seed = {
  nodes: [
    { id: "game-opener", kind: "game", title: "The opener", kickoff: "2027-03-06T10:00:00.000Z", pitch: "Riverside", notes: SECRET },
    { id: "player-ann", kind: "player", name: "PLAYER-OKAPI-77" },
  ],
  edges: [],
};

let child: ChildProcess | undefined;
let folder: string;
let url: string;

beforeAll(async () => {
  // The module serve answers search with is built by `pnpm build`'s last step, which a job that only typechecks never runs.
  if (!existsSync(FOUND)) execFileSync(process.execPath, [BUILD_PAGE], { stdio: "ignore" });
  folder = mkdtempSync(join(tmpdir(), "graview-found-"));
  writeFileSync(join(folder, "app.json"), JSON.stringify(document));
  writeFileSync(join(folder, "seed.json"), JSON.stringify(seed));
  const started = spawn(process.execPath, [CLI, "serve", join(folder, "app.json"), "--seed", join(folder, "seed.json"), "--data", join(folder, "data"), "--port", String(PORT), "--trust-seat-headers", "--site", SITE, "--no-sync"], { stdio: ["ignore", "pipe", "pipe"] });
  child = started;
  let said = "";
  started.stdout!.on("data", (chunk) => (said += String(chunk)));
  started.stderr!.on("data", (chunk) => (said += String(chunk)));
  url = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`serve did not start:\n${said}`)), 30_000);
    started.stdout!.on("data", () => {
      const at = /on (http:\/\/\S+)/.exec(said)?.[1];
      if (at) {
        clearTimeout(timer);
        resolve(at.replace(/\/$/, ""));
      }
    });
    started.on("exit", () => reject(new Error(`serve exited before it listened:\n${said}`)));
  });
}, 120_000);

afterAll(() => {
  if (child && child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  if (folder) rmSync(folder, { recursive: true, force: true });
});

/** A crawler's request — or one naming the coach's seat, which nothing here believes. */
const get = async (path: string, headers: Record<string, string> = {}) => {
  const response = await fetch(`${url}${path}`, { headers });
  return { status: response.status, type: response.headers.get("content-type") ?? "", robots: response.headers.get("x-robots-tag"), body: await response.text() };
};

describe("a public app served by graview serve", () => {
  it("answers a page as plain HTML whose structured data says what it is", async () => {
    const page = await get("/games/game-opener");
    expect(page.status).toBe(200);
    expect(page.type).toMatch(/^text\/html/);
    expect(page.body).not.toMatch(/<script(?! type="application\/ld\+json")/);
    expect(page.body).toContain(`<link rel="canonical" href="${SITE}/games/game-opener">`);
    const data = [...page.body.matchAll(/<script type="application\/ld\+json">([^<]*)<\/script>/g)].map((match) => JSON.parse(match[1]!));
    expect(data).toEqual([{ "@context": "https://schema.org", "@type": "Event", name: "The opener", url: `${SITE}/games/game-opener`, startDate: "2027-03-06T10:00:00.000Z", location: { "@type": "Place", name: "Riverside", address: "Riverside" } }].map((one) => expect.objectContaining(one)));
  });

  it("lists in its sitemap exactly what a visitor can open", async () => {
    const sitemap = await get("/sitemap.xml");
    expect(sitemap.status).toBe(200);
    const listed = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]!.slice(SITE.length));
    expect(listed.sort()).toEqual(["/", "/games", "/games/game-opener"]);
    for (const path of listed) expect((await get(path)).status).toBe(200);
    expect((await get("/players/player-ann")).status).toBe(404);
  });

  it("answers its robots rules and llms.txt, and each page as Markdown", async () => {
    expect((await get("/robots.txt")).body).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
    const llms = await get("/llms.txt");
    expect(llms.body).toContain(`- [The opener](${SITE}/games/game-opener.md)`);
    const md = await get("/games/game-opener.md");
    expect(md.type).toMatch(/^text\/markdown/);
    expect(md.body).toMatch(/^# The opener\n/);
  });

  it("holds a field kept from visitors out of every answer, whatever seat a request names", async () => {
    const coach = { "x-graview-seat": "coach", "x-graview-roles": "coach" };
    for (const path of ["/", "/games", "/games/game-opener", "/games/game-opener.md", "/players/player-ann", "/sitemap.xml", "/llms.txt", "/robots.txt", "/index.md"]) {
      for (const headers of [{}, coach]) {
        const answer = await get(path, headers);
        expect(answer.body, path).not.toContain(SECRET);
        expect(answer.body, path).not.toContain("PLAYER-OKAPI-77");
      }
    }
    // The store's own route, asked as the coach, does serve it: the answers above held it out on purpose.
    const graph = await get("/graview/state", coach);
    expect(graph.body).toContain(SECRET);
  });

  it("refuses a --site no page could link to, before it serves anything", () => {
    for (const site of ['https://club.example"x', "https://club.example<x>", "https://club example", "https://club.example/a b", "club.example"]) {
      let status: number | null = 0;
      let said = "";
      try {
        execFileSync(process.execPath, [CLI, "serve", join(folder, "app.json"), "--data", join(folder, "refused"), "--port", String(PORT + 1), "--site", site, "--no-sync"], { stdio: ["ignore", "pipe", "pipe"], timeout: 30_000 });
      } catch (error) {
        status = (error as { status: number | null }).status;
        said = String((error as { stderr?: unknown }).stderr ?? "");
      }
      expect(status, site).toBe(2);
      expect(said).toContain("--site");
    }
  }, 60_000);
});
