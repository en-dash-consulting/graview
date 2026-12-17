#!/usr/bin/env node
/**
 * WHERE IS MY DATA — driven the way somebody self-hosting would ask it.
 *
 * The store behind HTTP with the op log as the wire: one browser makes a
 * change, another sees it, the server is stopped and started, and the
 * roster is still there. The data is a folder this script reads with
 * `readFileSync`, because a persistence story whose proof needs a debugger
 * is not the story.
 *
 * And a sight that reads the clock (Graview HQ
 * feature:f-sights-say-a-control-plane): a page open as staff on a
 * `graview preview` of a small grants app loses a grant the moment it runs
 * out, with nothing written and no reload, and keeps the one that does not.
 *
 * And a kind its host keeps (Graview HQ feature:f-host-backed-kinds): a
 * preview handed a host in code reads that kind as the seat on an open
 * page, a change at the host arrives with no reload, a press of the host's
 * act is asked of it once and keeps no record, and a host that does not
 * answer is said in a line while the rest of the page stays.
 *
 *   node scripts/verify-served.mjs [--engine=chromium|webkit|firefox]
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { serving, vacant } from "./lib/serve.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { admit, keyedFetch } from "./lib/serve-key.mjs";
import { seatHeaders } from "../packages/ship/dist/index.js";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
const DATA = resolve(repoRoot, "apps/rota/data");
const PORT = portFor("served");
const SERVER = at("served");

const report = { at: new Date().toISOString(), engine: ENGINE, checks: {} };

/** The store's own server, started the way a person would start it. */
function startServer() {
  const child = spawn(
    "node",
    [
      "packages/graview/dist/cli.js",
      "serve",
      "apps/rota/dist/domain/app.js",
      "--data",
      "apps/rota/data",
      "--seed",
      "apps/rota/src/data/example.json",
      "--port",
      String(PORT),
      // The rota page opens it from its own dev server: another origin, named.
      "--allow-origin",
      at("rota"),
    ],
    { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"], detached: true },
  );
  return new Promise((ready, fail) => {
    const timer = setTimeout(() => fail(new Error("the store server did not start")), 30_000);
    let said = "";
    child.stdout.on("data", (chunk) => {
      said += String(chunk);
      // The address it prints carries this run's key: what a person copies, so what this script uses.
      const key = /[?&]graview_key=([\w-]+)/.exec(said)?.[1];
      if (said.includes(SERVER) && key) {
        clearTimeout(timer);
        ready({ child, key });
      }
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      fail(new Error(`the store server exited with ${code}`));
    });
  });
}
const stopServer = ({ child }) => {
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
};

const logLines = () => {
  const path = join(DATA, "rota", "log.jsonl");
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
};

rmSync(DATA, { recursive: true, force: true });
const app = await serving("rota", portFor("rota"), repoRoot);
await vacant(PORT);
let server = await startServer();
let browser;
/** The preview of the grants app the clock's claim opens, while it runs. */
let grantsPreview;

try {
  browser = await launchEngine(ENGINE, { headless: !process.argv.includes("--headed") });
  /** The address `graview serve` printed, as the rota page is handed it. */
  const printed = () => encodeURIComponent(`${SERVER}/?graview_key=${server.key}`);
  const open = async (page, as) => {
    await page.goto(`${at("rota")}/scene/?today=2026-09-14&server=${printed()}&as=${as}`, { waitUntil: "load" });
    await page.waitForFunction(() => "__rotaReady" in window, null, { timeout: 60_000 });
    await page.waitForTimeout(1000);
  };

  /* ------------------------------------ the data is a folder you can open */
  const onDisk = {
    files: ["snapshot.json", "log.jsonl", "meta.json"].filter((name) => existsSync(join(DATA, "rota", name))),
    version: JSON.parse(readFileSync(join(DATA, "rota", "meta.json"), "utf8")).version,
    nodes: JSON.parse(readFileSync(join(DATA, "rota", "snapshot.json"), "utf8")).nodes.length,
  };
  report.checks.theDataIsAFolderYouCanOpen = {
    ...onDisk,
    // `log.jsonl` only exists once something has happened, which is honest.
    ok: onDisk.files.includes("snapshot.json") && onDisk.files.includes("meta.json") && onDisk.version === 3,
  };

  /* ---------------------------- one browser acts, another one sees it */
  const one = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const two = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  one.on("pageerror", (error) => errors.push(error.message));
  two.on("pageerror", (error) => errors.push(error.message));
  await open(one, "user-jo");
  await open(two, "user-ada");

  const covered = (page) =>
    page.evaluate(() =>
      document.querySelector('[data-graview-view="s-fri-repair"]') === null
        ? null
        : (document.querySelector('[data-graview-view="s-fri-repair"]')?.textContent ?? ""),
    );
  // Through the interface: select the uncovered shift and take its repair.
  await one.goto(`${at("rota")}/shifts/s-fri-repair?today=2026-09-14&server=${printed()}&as=user-jo`, {
    waitUntil: "networkidle",
  });
  await one.waitForSelector('[data-testid="record-violations"] [data-graview-repair]', { timeout: 20_000 });
  await one.locator('[data-testid="record-violations"] [data-graview-repair="cover"]').first().click();
  await one.waitForSelector("[data-testid^=form-]", { timeout: 10_000 });
  await one.selectOption("[data-testid^=form-] select", { index: 1 });
  await one.click("[data-testid^=form-] button[type=submit]");
  await one.waitForTimeout(1500);

  const wrote = logLines();
  report.checks.aChangeMadeInABrowserLandsOnDisk = {
    lines: wrote.length,
    intent: wrote.at(-1)?.intent ?? null,
    author: wrote.at(-1)?.author?.id ?? null,
    ok: wrote.length === 1 && String(wrote[0].intent).includes("covers") && wrote[0].author.id === "user-jo",
  };

  /*
   * The other browser, which never heard about it directly — and asked of
   * ITSELF rather than of the server. "Did the server record it" and "did
   * the other person find out" are different questions, and only the second
   * one is what two browsers seeing each other means.
   */
  await two.waitForFunction(
    () => (window.__rotaOps?.() ?? []).length > 0,
    null,
    { timeout: 15_000 },
  ).catch(() => {});
  const heard = await two.evaluate(() => window.__rotaOps?.() ?? []);
  report.checks.theOtherBrowserSeesIt = {
    heard,
    ok: heard.length === 1 && String(heard[0]).includes("covers"),
  };

  /* ------------------------------- stop it, start it, and it is all there */
  stopServer(server);
  await new Promise((settle) => setTimeout(settle, 800));
  server = await startServer();
  const after = await (await fetch(`${SERVER}/graview/state`, { headers: { "x-graview-key": server.key } })).json();
  report.checks.stopItStartItAndItIsAllThere = {
    nodes: after.snapshot.nodes.length,
    edges: after.snapshot.edges.length,
    log: after.log.length,
    version: after.version,
    ok: after.log.length === 1 && after.version === 3 && after.snapshot.edges.length === 18,
  };

  /* ------------------------------ the policy judges there too, in its words */
  const refused = await fetch(`${SERVER}/graview/ops`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-graview-seat": "user-sam", "x-graview-roles": "viewer", "x-graview-key": server.key },
    body: JSON.stringify({ calls: [{ name: "cover", args: { shiftId: "s-sun-clean", volunteerId: "v-ada" } }] }),
  });
  const said = await refused.json();
  report.checks.theSamePolicyJudgesOnTheServer = {
    status: refused.status,
    said: said.error,
    ok: refused.status === 409 && String(said.error).includes("coordinator"),
  };

  /* ------------- a program on this machine without the run's key is not believed */
  const claimed = await fetch(`${SERVER}/graview/ops`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-graview-seat": "user-jo", "x-graview-roles": "coordinator" },
    body: JSON.stringify({ calls: [{ name: "cover", args: { shiftId: "s-sun-clean", volunteerId: "v-ada" } }] }),
  });
  const stale = await fetch(`${SERVER}/graview/state`, { headers: { "x-graview-seat": "user-jo", "x-graview-key": "the-last-runs-key-is-no-key" } });
  report.checks.aSeatIsBelievedOnlyWithTheRunsKey = {
    noKey: claimed.status,
    wrongKey: stale.status,
    ok: claimed.status === 401 && stale.status === 401 && logLines().length === 1,
  };

  /* --------------------------------------- and it says where it keeps it */
  const health = await (await fetch(`${SERVER}/graview/health`)).json();
  report.checks.itSaysWhereTheDataIs = {
    adapter: health.adapter,
    // Relative, so the verdict does not record whose machine it ran on.
    where: relative(repoRoot, health.where),
    ok: health.ok === true && health.adapter === "file" && String(health.where).endsWith("apps/rota/data"),
  };

  /* ------- a grant whose sight ends at a time leaves an open page, with no reload */
  const GRANTS = at("served-time");
  const seedDir = mkdtempSync(join(tmpdir(), "graview-served-time-"));
  // Far enough ahead for a throttled runner to open the page while the grant is still live.
  const runsOutAt = Date.now() + 25_000;
  writeFileSync(
    join(seedDir, "seed.json"),
    JSON.stringify({
      nodes: [
        { id: "grant:keys", kind: "grant", name: "Keys to the hall", expiresAt: new Date(runsOutAt).toISOString() },
        { id: "grant:van", kind: "grant", name: "The van" },
      ],
      edges: [],
    }),
  );
  await vacant(portFor("served-time"));
  grantsPreview = spawn(
    process.execPath,
    ["packages/graview/dist/cli.js", "preview", "scripts/fixtures/sight-time/grants.gdd.json", "--seed", join(seedDir, "seed.json"), "--roles", "staff", "--port", String(portFor("served-time"))],
    { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] },
  );
  for (const started = Date.now(); ; ) {
    const up = await fetch(`${GRANTS}/graview/health`).then((answer) => answer.ok, () => false);
    if (up) break;
    if (Date.now() - started > 30_000 || grantsPreview.exitCode !== null) throw new Error("graview preview of the grants app did not start");
    await new Promise((settle) => setTimeout(settle, 200));
  }
  await admit(GRANTS);
  const staff = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  staff.on("pageerror", (error) => errors.push(`grants: ${error.message}`));
  await staff.goto(`${GRANTS}/grants`, { waitUntil: "load" });
  await staff.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });
  await staff.waitForFunction(() => document.body.innerText.includes("The van"), null, { timeout: 20_000 }).catch(() => {});
  // A mark the page keeps only while it is not loaded again.
  await staff.evaluate(() => (window.__notLoadedAgain = true));
  const before = await staff.evaluate(() => ({ keys: document.body.innerText.includes("Keys to the hall"), van: document.body.innerText.includes("The van") }));
  const shownBefore = Date.now() < runsOutAt;
  await new Promise((settle) => setTimeout(settle, Math.max(0, runsOutAt - Date.now())));
  const gone = await staff
    .waitForFunction(() => !document.body.innerText.includes("Keys to the hall"), null, { timeout: 15_000 })
    .then(() => true, () => false);
  const tookMs = Date.now() - runsOutAt;
  const later = await staff.evaluate(() => ({ van: document.body.innerText.includes("The van"), notLoadedAgain: window.__notLoadedAgain === true }));
  const { principal } = await (await keyedFetch(`${GRANTS}/graview/document`)).json();
  const served = await (await keyedFetch(`${GRANTS}/graview/state`, { headers: seatHeaders(principal) })).json();
  const servedIds = (served.snapshot?.nodes ?? []).filter((node) => node.kind === "grant").map((node) => node.id).sort();
  report.checks.aGrantWhoseSightEndsLeavesAnOpenPageWithoutAReload = {
    shownBefore: shownBefore && before.keys && before.van,
    gone,
    tookMs,
    keptTheOther: later.van,
    notLoadedAgain: later.notLoadedAgain,
    servedIds,
    ok: shownBefore && before.keys && before.van && gone && later.van && later.notLoadedAgain && JSON.stringify(servedIds) === JSON.stringify(["grant:van"]),
  };
  rmSync(seedDir, { recursive: true, force: true });

  /* ------- a kind its host keeps, read live as the seat on an open page (Graview HQ feature:f-host-backed-kinds) */
  const { servePreview } = await import("../packages/ship/dist/index.js");
  const { declarationHash, systemDeclaration } = await import("../packages/core/dist/host.js");
  const yours = JSON.parse(readFileSync(resolve(repoRoot, "scripts/fixtures/host-kinds/yours.gdd.json"), "utf8"));
  /** A host that keeps each seat's own apps, as a service's own tables would, and says every call it was asked. */
  const kept = new Map([
    ["ada", [{ id: "a1", fields: { name: "Ledger" }, version: "1" }]],
    ["bo", [{ id: "b1", fields: { name: "Bo's own" }, version: "1" }]],
  ]);
  const asked = [];
  let slow = false;
  const waited = () => (slow ? new Promise((settle) => setTimeout(settle, 1500)) : Promise.resolve());
  const kindHost = {
    deadlineMs: 600,
    rereadEveryMs: 2000,
    manifest: () => ({ collections: { apps: { fields: { name: "string" }, acts: ["app.rename"] } } }),
    async read(seat, _kind, ids) {
      asked.push(`read:${seat.id}`);
      await waited();
      return ids.map((id) => (kept.get(seat.id) ?? []).find((one) => one.id === id) ?? null);
    },
    async find(seat) {
      asked.push(`find:${seat.id}`);
      await waited();
      return { records: kept.get(seat.id) ?? [] };
    },
    async act(seat, _kind, act, id, args) {
      asked.push(`act:${act}:${seat.id}`);
      const records = kept.get(seat.id) ?? [];
      kept.set(seat.id, records.map((one) => (one.id === id ? { id, fields: { ...one.fields, name: args.name }, version: String(Number(one.version) + 1) } : one)));
      return { ok: true, said: `Renamed to ${args.name}` };
    },
  };
  const system = systemDeclaration({ manifest: kindHost.manifest(), hashes: [declarationHash(yours)], app: "app_yours" });
  await vacant(portFor("served-host"));
  const hosting = await servePreview({
    document: yours,
    page: resolve(repoRoot, "packages/graview/dist/preview"),
    port: portFor("served-host"),
    principal: { kind: "human", id: "ada", roles: ["member"] },
    kindHost: { host: kindHost, system, app: "app_yours", name: "the host" },
    connections: false,
  });
  try {
    const ada = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    ada.on("pageerror", (error) => errors.push(`host kinds: ${error.message}`));
    await ada.goto(`${hosting.address.replace(/\/(\?|$)/, "/apps$1")}`, { waitUntil: "load" });
    await ada.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });
    const shown = await ada.waitForFunction(() => document.body.innerText.includes("Ledger"), null, { timeout: 20_000 }).then(() => true, () => false);
    const others = await ada.evaluate(() => document.body.innerText.includes("Bo's own"));
    report.checks.aKindItsHostKeepsIsReadAsTheSeatOnAnOpenPage = { shown, othersShown: others, ok: shown && !others };

    // The host's records change with nothing told: the page reads them again on its own, with no reload.
    await ada.evaluate(() => (window.__notLoadedAgain = true));
    kept.set("ada", [...kept.get("ada"), { id: "a2", fields: { name: "Garden" }, version: "1" }]);
    const arrived = await ada.waitForFunction(() => document.body.innerText.includes("Garden"), null, { timeout: 15_000 }).then(() => true, () => false);
    // And one the host tells of arrives at once.
    kept.set("ada", [...kept.get("ada"), { id: "a3", fields: { name: "Orchard" }, version: "1" }]);
    const toldAt = Date.now();
    await hosting.served.hostChanged({ kind: "app" });
    const told = await ada.waitForFunction(() => document.body.innerText.includes("Orchard"), null, { timeout: 5_000 }).then(() => true, () => false);
    const notLoadedAgain = await ada.evaluate(() => window.__notLoadedAgain === true);
    report.checks.aChangeAtTheHostReachesTheOpenPageWithoutAReload = { arrived, told, toldMs: Date.now() - toldAt, notLoadedAgain, ok: arrived && told && notLoadedAgain };

    // A press of the host's act on the record's page: judged, asked of the host once, and the record read again.
    const actsBefore = asked.filter((one) => one.startsWith("act:")).length;
    await ada.goto(`${hosting.address.replace(/\/(\?|$)/, "/apps/a1$1")}`, { waitUntil: "load" });
    await ada.waitForFunction(() => window.__graviewReady === true, null, { timeout: 60_000 });
    await ada.waitForFunction(() => document.body.innerText.includes("Ledger"), null, { timeout: 20_000 });
    await ada.getByRole("button", { name: "Rename", exact: true }).first().click();
    const field = ada.locator("[data-testid^=form-] input").first();
    await field.waitFor({ timeout: 10_000 });
    await field.fill("Books");
    await ada.locator("[data-testid^=form-] button[type=submit]").first().click();
    const renamed = await ada.waitForFunction(() => document.body.innerText.includes("Books"), null, { timeout: 15_000 }).then(() => true, () => false);
    const actsAsked = asked.filter((one) => one.startsWith("act:")).length - actsBefore;
    const state = await (await fetch(`${hosting.address.replace(/\/(\?|$)/, "/graview/state$1")}`, { headers: seatHeaders(hosting.principal) })).json();
    const hostActed = (state.log ?? []).filter((op) => op.hostActed !== undefined);
    const stored = (state.snapshot?.nodes ?? []).filter((node) => node.kind === "app");
    report.checks.aHostActPressedOnThePageIsAskedOnceAndKeepsNoRecord = {
      renamed,
      actsAsked,
      hostActed: hostActed.map((op) => op.intent),
      stored: stored.length,
      ok: renamed && actsAsked === 1 && hostActed.length === 1 && hostActed[0].intent === "Renamed to Books" && stored.length === 0,
    };

    // A host that does not answer in time: the page keeps what it read, and says in a line it could not reach it.
    await ada.goto(`${hosting.address.replace(/\/(\?|$)/, "/apps$1")}`, { waitUntil: "load" });
    await ada.waitForFunction(() => window.__graviewReady === true, null, { timeout: 60_000 });
    await ada.waitForFunction(() => document.body.innerText.includes("Books"), null, { timeout: 20_000 });
    slow = true;
    await hosting.served.hostChanged({ kind: "app" });
    const line = await ada
      .waitForFunction(() => document.querySelector('[data-testid="host-window"]')?.textContent ?? false, null, { timeout: 10_000 })
      .then((handle) => handle.jsonValue(), () => null);
    const keptShown = await ada.evaluate(() => document.body.innerText.includes("Books"));
    slow = false;
    report.checks.aHostThatDoesNotAnswerIsSaidInALineAndTheRestStays = { line, keptShown, ok: typeof line === "string" && line.includes("Couldn't reach the host") && keptShown };
  } finally {
    await hosting.close();
  }

  report.pageErrors = errors;
  report.passed = Object.values(report.checks).every((check) => check.ok) && errors.length === 0;
} catch (error) {
  report.error = String(error).slice(0, 1200);
  report.passed = false;
} finally {
  await browser?.close();
  grantsPreview?.kill();
  stopServer(server);
  app.stop();
}

writeFileSync(resolve(repoRoot, "docs/served.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report.checks, null, 1)}\n\nwrote docs/served.json\n`);
process.exit(report.passed ? 0 : 1);
