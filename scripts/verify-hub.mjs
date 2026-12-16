#!/usr/bin/env node
/**
 * THE LOCAL HUB, STARTED AND REGISTERED WITH AS A PERSON DOES (FR-242).
 *
 * Runs the built command line under a GRAVIEW_HOME of its own, never the
 * person's: a checkout of a document app is previewed with its data kept
 * (`graview preview app.json --data data`), and a browser asks:
 *
 *   with no hub running, the page's menu offers "Register with local hub",
 *   and choosing it says how to start one;
 *   `graview hub start` starts one, and a second start says where it runs
 *   and starts nothing;
 *   choosing the item again registers the app (the menu then offers
 *   "Remove from local hub"), and `graview hub list` lists it, held by the
 *   preview;
 *   the hub, opened at the address it printed, lists the app on its page
 *   (the Graverse), and opening it there lands on the app's own page,
 *   through the preview that holds its store, the hold still the preview's;
 *   the hub answers nothing without the key;
 *   and `graview hub stop` stops it and lets go of its lock.
 *
 *   node scripts/verify-hub.mjs [--engine=chromium|webkit|firefox] [--quick]
 *
 * Writes docs/hub.json.
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { admit, keyedFetch, scrub } from "./lib/serve-key.mjs";
import { portFor } from "./lib/ports.mjs";
import { vacant } from "./lib/serve.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
const CLI = resolve(repoRoot, "packages/graview/dist/cli.js");
const DOCUMENT = "packages/core/tests/document/fixtures/field-trips.gdd.json";
const report = { at: new Date().toISOString(), engine: ENGINE, checks: {} };

if (!existsSync(resolve(repoRoot, "packages/graview/dist/preview/index.html")) || !existsSync(resolve(repoRoot, "packages/hub/dist/daemon.js"))) {
  process.stderr.write("verify-hub: the framework is not built. Run pnpm build first.\n");
  process.exit(1);
}

/*
 * A home of its own: the hub's registry, its lock and the door's key are
 * all under it, so the person's own ~/.graview is never read or written.
 */
const scratch = realpathSync(mkdtempSync(join(tmpdir(), "graview-verify-hub-")));
const home = join(scratch, "home");
const KEY = `verify-hub-${Math.random().toString(36).slice(2)}-0123456789`;
// The hub asks for its own key, made from the door's; the door's key itself does not open it.
const { hubKey, HUB_KEY_PARAM } = await import(pathToFileURL(resolve(repoRoot, "packages/ship/dist/dev.js")).href);
const HUB_KEY = hubKey(KEY);
const env = { ...process.env, GRAVIEW_HOME: home, GRAVIEW_DOOR_KEY: KEY };
const checkout = join(scratch, "school", "trips");
mkdirSync(checkout, { recursive: true });
writeFileSync(join(checkout, "app.json"), readFileSync(resolve(repoRoot, DOCUMENT)));
writeFileSync(join(checkout, ".gitignore"), "data/\n");
const git = (...args) => execFileSync("git", ["-c", "user.name=Harness", "-c", "user.email=harness@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: checkout, stdio: "pipe" });
git("init", "-q");
git("add", ".");
git("commit", "-q", "-m", "A school's field trips");

const graview = (...args) => {
  const ran = spawnSync(process.execPath, [CLI, ...args], { cwd: checkout, env, encoding: "utf8", timeout: 60_000 });
  return { code: ran.status, said: `${ran.stdout ?? ""}${ran.stderr ?? ""}` };
};
const hubBase = `http://127.0.0.1:${portFor("hub")}`;
const hubAsk = (path, init = {}) => fetch(`${hubBase}${path}`, { ...init, headers: { authorization: `Bearer ${HUB_KEY}`, ...(init.headers ?? {}) } });

await vacant(portFor("hub"), portFor("hub-preview"));
const previewBase = `http://127.0.0.1:${portFor("hub-preview")}`;
const preview = spawn(process.execPath, [CLI, "preview", "app.json", "--data", "data", "--port", String(portFor("hub-preview"))], { cwd: checkout, env, stdio: ["ignore", "pipe", "pipe"] });
let previewSaid = "";
preview.stdout.on("data", (chunk) => (previewSaid += chunk));
preview.stderr.on("data", (chunk) => (previewSaid += chunk));
const started = Date.now();
for (;;) {
  try {
    if ((await keyedFetch(`${previewBase}/graview/health`)).ok) break;
  } catch {
    // not listening yet
  }
  if (Date.now() - started > 30_000 || preview.exitCode !== null) {
    process.stderr.write(`verify-hub: graview preview did not start:\n${previewSaid}\n`);
    preview.kill();
    process.exit(1);
  }
  await new Promise((ready) => setTimeout(ready, 200));
}
await admit(previewBase);

let browser;
const errors = [];
try {
  browser = await launchEngine(ENGINE);
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
  page.on("pageerror", (error) => errors.push(`preview: ${error.message}`));
  await page.goto(`${previewBase}/`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });

  /** The host actions the profile menu offers, and the one named pressed when it is given; then what the page said. */
  const menu = async (press) => {
    await page.locator('[data-testid="app-menu-open"]:visible').first().click();
    await page.waitForSelector('[data-testid="app-menu"]:not([hidden]) [data-testid="host-bar-action"]', { timeout: 15_000 });
    const offered = await page.$$eval('[data-testid="app-menu"] [data-testid="host-bar-action"]', (actions) => actions.map((one) => one.textContent?.trim() ?? ""));
    if (!press) {
      await page.keyboard.press("Escape");
      return { offered };
    }
    await page.locator('[data-testid="app-menu"] [data-testid="host-bar-action"]', { hasText: press }).first().click();
    const heard = await page
      .waitForFunction(() => {
        const said = [...document.querySelectorAll('[data-testid="notices-said"], [data-testid="notices-alarm"]')].map((one) => one.textContent ?? "").join(" ").trim();
        return said.length > 0 ? said : null;
      }, null, { timeout: 15_000 })
      .then((handle) => handle.jsonValue());
    return { offered, heard };
  };
  const clearNotices = () => page.evaluate(() => document.querySelectorAll('[data-testid="notices-said"], [data-testid="notices-alarm"]').forEach((one) => (one.textContent = "")));

  /* ---- no hub running: the item is offered, and says how to start one */
  {
    const seen = await menu("Register with local hub");
    report.checks.withNoHubRunningTheItemSaysHowToStartOne = {
      ...seen,
      ok: seen.offered.includes("Register with local hub") && seen.heard.includes("No local hub is running. Start one with `graview hub start`, then choose this again."),
    };
    await clearNotices();
  }

  /* ---- start, and a second start */
  {
    const first = graview("hub", "start", "--port", String(portFor("hub")));
    const second = graview("hub", "start", "--port", String(portFor("hub")));
    const health = await hubAsk("/hub/health").then((answered) => answered.status, () => 0);
    report.checks.aSecondHubStartSaysWhereTheRunningHubIsAndStartsNothing = {
      first: scrub(first.said).split("\n").slice(0, 1),
      second: scrub(second.said).trim(),
      health,
      ok: first.code === 0 && first.said.includes(`running at ${hubBase}`) && second.code === 0 && second.said.includes(`the local hub already runs at ${hubBase}`) && second.said.includes("nothing was started") && health === 200,
    };
  }

  /* ---- the hub answers nothing without the key, and only on loopback */
  {
    const bare = await fetch(`${hubBase}/hub/health`).then((answered) => answered.status, () => 0);
    const apps = await fetch(`${hubBase}/hub/apps`, { method: "POST", body: JSON.stringify({ path: checkout }) }).then((answered) => answered.status, () => 0);
    const doorKeyItself = await fetch(`${hubBase}/hub/health`, { headers: { authorization: `Bearer ${KEY}` } }).then((answered) => answered.status, () => 0);
    const lock = JSON.parse(readFileSync(join(home, "hub.lock"), "utf8"));
    report.checks.theHubListensOnLoopbackOnlyAndRefusesARequestWithoutTheKey = { bare, apps, doorKeyItself, at: lock.url, ok: bare === 401 && apps === 401 && doorKeyItself === 401 && new URL(lock.url).hostname === "127.0.0.1" };
  }

  /* ---- registered from the page's menu */
  {
    const seen = await menu("Register with local hub");
    const after = await menu();
    const listed = JSON.parse(graview("hub", "list", "--json").said);
    const app = listed.apps.find((one) => one.address === "@school/trips");
    report.checks.registerWithLocalHubAddsTheApp = {
      ...seen,
      after: after.offered,
      listed: app ? { address: app.address, state: app.state, checkouts: app.checkouts.map((one) => ({ current: one.current, held: one.held ?? null })) } : null,
      ok:
        seen.heard.includes(`Registered ${checkout} as @school/trips.`) &&
        after.offered.includes("Remove from local hub") &&
        !after.offered.includes("Register with local hub") &&
        app?.state === "ready" &&
        app.checkouts.length === 1 &&
        app.checkouts[0].held === "preview",
    };
    await clearNotices();
  }

  /* ---- the hub's page lists it, and opening it lands on the app's own page, through the preview */
  {
    const hubPage = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
    hubPage.on("pageerror", (error) => errors.push(`hub: ${error.message}`));
    await hubPage.goto(`${hubBase}/?${HUB_KEY_PARAM}=${encodeURIComponent(HUB_KEY)}`, { waitUntil: "load" });
    // The hub's page is the Graverse (FR-245): each app is a row of its index, chosen, then opened.
    await hubPage.waitForFunction(() => document.querySelector(".gv")?.dataset.graverse === "ready", null, { timeout: 30_000 });
    const tidied = new URL(hubPage.url()).search === "";
    await hubPage.locator(".gv-list .gv-row.app", { hasText: "Field trips" }).click();
    await hubPage.waitForSelector(".gv-detail:not([hidden]) a.gv-open");
    const listed = await hubPage.$$eval(".gv-detail a.gv-open", (links) => links.map((one) => [one.textContent.replace(/^Open /, ""), one.getAttribute("href")]));
    await hubPage.locator(".gv-detail a.gv-open").click();
    await hubPage.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 }).catch(async (error) => {
      throw new Error(`${error.message}\n  at ${hubPage.url()}: ${(await hubPage.content()).slice(0, 400)}`);
    });
    const landed = new URL(hubPage.url());
    const drawn = await hubPage.evaluate(() => ({ failed: window.__graviewFailed ?? null, title: document.title }));
    const hold = JSON.parse(readFileSync(join(checkout, "data", "graview.lock"), "utf8"));
    report.checks.theHubOpensTheAppThroughThePreviewThatHoldsIt = {
      listed,
      tidied,
      landed: `${landed.origin}${landed.pathname}`,
      drawn,
      hold: { command: hold.command, pid: hold.pid === preview.pid },
      ok:
        listed.some(([name, href]) => name === "Field trips" && href === "/@school/trips/") &&
        tidied &&
        landed.origin === previewBase &&
        !landed.search.includes("graview_key") &&
        drawn.failed === null &&
        drawn.title === "Field trips" &&
        hold.command === "preview" &&
        hold.pid === preview.pid,
    };
    await hubPage.close();
  }

  /* ---- removed from the menu, then stopped */
  {
    const seen = await menu("Remove from local hub");
    const stopped = graview("hub", "stop");
    const status = graview("hub", "status");
    report.checks.removeFromLocalHubAndStopLetGo = {
      heard: seen.heard,
      stopped: stopped.said.trim(),
      status: status.code,
      lock: existsSync(join(home, "hub.lock")),
      ok: seen.heard.includes("Removed @school/trips") && stopped.code === 0 && status.code === 1 && !existsSync(join(home, "hub.lock")),
    };
  }

  report.checks.noPageThrew = { errors, ok: errors.length === 0 };
  report.passed = Object.values(report.checks).every((check) => check.ok);
} catch (error) {
  report.error = String(error?.stack ?? error);
  report.passed = false;
} finally {
  await browser?.close();
  graview("hub", "stop");
  preview.kill();
  report.hubLog = existsSync(join(home, "hub", "hub.log")) ? scrub(readFileSync(join(home, "hub", "hub.log"), "utf8")).split("\n").filter(Boolean).map((line) => line.replace(/^\S+ /, "").replaceAll(scratch, "<scratch>")) : [];
  rmSync(scratch, { recursive: true, force: true });
}

// What was said names the scratch folder, which is this machine's: kept out of the verdict.
const verdict = JSON.stringify(report, null, 2).replaceAll(scratch, "<scratch>").replaceAll(HUB_KEY, "<hub key>").replaceAll(KEY, "<key>");
mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
writeFileSync(resolve(repoRoot, "docs/hub.json"), `${verdict}\n`);
for (const [name, check] of Object.entries(report.checks)) process.stdout.write(`${check.ok ? "ok  " : "FAIL"} ${name}\n`);
if (report.error) process.stdout.write(`${report.error.replaceAll(scratch, "<scratch>")}\n`);
process.stdout.write("wrote docs/hub.json\n");
process.exit(report.passed ? 0 : 1);
