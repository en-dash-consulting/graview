#!/usr/bin/env node
/**
 * THE GRAVERSE APP, AS A PERSON USES IT (Graview HQ feature:f-graverse-app-and-plans, FR-247).
 *
 * Three apps with stores of their own (a kitchen, a cookbook and a pantry,
 * each a document app in a git checkout) registered with a hub under a
 * GRAVIEW_HOME of its own, the hub started by the built command line on its
 * `ports.mjs` port, and the Graverse page opened at the address it printed.
 * Each engine starts from nothing, and at a desk:
 *
 *   a found record is bookmarked with a press, the Graverse app made for it
 *   in Graview's folder and registered, and the bookmark listed under Kept
 *   across apps, opening the record in its own app;
 *   a find is saved, then run again with a press across every app, its
 *   matches shown and counted;
 *   two results chosen in a find, of two apps, are linked;
 *   chosen results are moved to another app as a plan, applied across the
 *   two apps from the page: made in one with the same id, set aside in the
 *   other;
 *   a plan whose second app refuses its part stops there, says that app's
 *   words, and resumes from that part with a press once the cause is gone;
 *   one app's part of a plan is taken back alone, the other app's standing;
 *   an agent reaches all of it through the hub's own tools;
 *   and nothing on any page threw.
 *
 *   node scripts/verify-graverse-app.mjs [--engine=chromium|webkit|firefox] [--quick]
 *
 * `--quick` is Chromium alone. GRAVERSE_SHOTS=<folder> photographs each
 * step. Writes docs/graverse-app.json.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ENGINES, launchEngine } from "./lib/engine.mjs";
import { portFor } from "./lib/ports.mjs";
import { scrub } from "./lib/serve-key.mjs";
import { vacant } from "./lib/serve.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = resolve(repoRoot, "packages/graview/dist/cli.js");
const asked = process.argv.find((arg) => arg.startsWith("--engine="))?.slice("--engine=".length);
const quick = process.argv.includes("--quick");
const engines = asked ? [asked] : quick ? ["chromium"] : ENGINES;
const SHOTS = process.env["GRAVERSE_SHOTS"];
const report = { at: new Date().toISOString(), engines, checks: {} };

if (!existsSync(resolve(repoRoot, "packages/graview/dist/graverse/index.html")) || !existsSync(resolve(repoRoot, "packages/hub/dist/runtime/graverse.js"))) {
  process.stderr.write("verify-graverse-app: the framework is not built. Run pnpm build first.\n");
  process.exit(1);
}

const { hubKey, HUB_KEY_PARAM } = await import(pathToFileURL(resolve(repoRoot, "packages/ship/dist/dev.js")).href);
const { createFileAdapter, openStore } = await import(pathToFileURL(resolve(repoRoot, "packages/ship/dist/index.js")).href);
const { compileDocument } = await import(pathToFileURL(resolve(repoRoot, "packages/core/dist/check.js")).href);

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "graview-verify-graverse-app-")));
const KEY = `verify-graverse-app-${Math.random().toString(36).slice(2)}-0123456789`;
const HUB_KEY = hubKey(KEY);
const PORT = portFor("graverse-app");
const hubBase = `http://127.0.0.1:${PORT}`;

const recipes = (name, address) => ({
  format: "graview-document",
  formatVersion: 1,
  name,
  address,
  kinds: { recipe: { noun: "recipe", plural: "recipes", label: "{title}", fields: { title: { type: "string", required: true }, course: { type: "string" } } } },
  acts: { "add-recipe": { title: "Add a recipe", creates: "recipe" } },
});
const APPS = {
  kitchen: {
    document: recipes("Kitchen", "@home/kitchen"),
    nodes: [
      { id: "recipe:soup", kind: "recipe", title: "Pumpkin soup", course: "starter" },
      { id: "recipe:pie", kind: "recipe", title: "Pumpkin pie", course: "dessert" },
      { id: "recipe:crumble", kind: "recipe", title: "Apple crumble", course: "dessert" },
    ],
  },
  cookbook: { document: recipes("Cookbook", "@home/cookbook"), nodes: [{ id: "recipe:bread", kind: "recipe", title: "Soda bread", course: "side" }] },
  pantry: {
    document: {
      format: "graview-document",
      formatVersion: 1,
      name: "Pantry",
      address: "@home/pantry",
      kinds: { item: { noun: "item", plural: "items", label: "{name}", fields: { name: { type: "string", required: true }, stock: { type: "integer" } } } },
      acts: { "add-item": { title: "Add an item", creates: "item" } },
    },
    nodes: [{ id: "item:pumpkin", kind: "item", name: "Pumpkin", stock: 2 }],
  },
};

/** Each engine starts from nothing: a home of its own, three checkouts with stores of their own, registered, and a hub started. */
async function setUp(engine) {
  const at = join(scratch, engine);
  const home = join(at, "home");
  const env = { ...process.env, GRAVIEW_HOME: home, GRAVIEW_DOOR_KEY: KEY };
  const graview = (...args) => {
    const ran = spawnSync(process.execPath, [CLI, ...args], { cwd: at, env, encoding: "utf8", timeout: 60_000 });
    return { code: ran.status, said: `${ran.stdout ?? ""}${ran.stderr ?? ""}` };
  };
  for (const [folder, { document, nodes }] of Object.entries(APPS)) {
    const path = join(at, folder);
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "app.json"), `${JSON.stringify(document, null, 2)}\n`);
    writeFileSync(join(path, ".gitignore"), "data/\n");
    const compiled = compileDocument(document);
    if (!compiled.ok) throw new Error(`${folder} does not compile: ${JSON.stringify(compiled.findings)}`);
    const opened = await openStore({ app: compiled.app, adapter: createFileAdapter(join(path, "data")), seed: { nodes, edges: [] }, tick: false });
    await opened.flush();
    opened.close();
    execFileSync("git", ["-c", "user.name=Verify", "-c", "user.email=verify@example.com", "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", "init", "-q"], { cwd: path });
    execFileSync("git", ["-c", "user.name=Verify", "-c", "user.email=verify@example.com", "-c", "commit.gpgsign=false", "add", "."], { cwd: path });
    execFileSync("git", ["-c", "user.name=Verify", "-c", "user.email=verify@example.com", "-c", "commit.gpgsign=false", "commit", "-q", "-m", `The first commit of ${folder}`], { cwd: path });
    const added = graview("hub", "add", path);
    if (added.code !== 0) throw new Error(`could not register ${folder}: ${scrub(added.said)}`);
  }
  await vacant(PORT);
  const started = graview("hub", "start", "--port", String(PORT));
  if (started.code !== 0) throw new Error(`the hub did not start: ${scrub(started.said)}`);
  return {
    home,
    stop: () => graview("hub", "stop"),
    log: () => (existsSync(join(home, "hub", "hub.log")) ? scrub(readFileSync(join(home, "hub", "hub.log"), "utf8")).split("\n").filter(Boolean).slice(-12).map((line) => line.replace(/^\S+ /, "").replaceAll(scratch, "<scratch>")) : []),
  };
}

const keyed = { authorization: `Bearer ${HUB_KEY}`, "content-type": "application/json" };
/** One of the Graverse's tools, as the page asks it. */
async function tool(name, args = {}) {
  const answered = await fetch(`${hubBase}/universe/graverse`, { method: "POST", headers: keyed, body: JSON.stringify({ tool: name, args }) });
  return { status: answered.status, body: await answered.json() };
}
/** What a find across every app holds now, by app: the labels it found, an archived one marked so. */
async function foundNow(query) {
  const answered = await fetch(`${hubBase}/universe/find`, { method: "POST", headers: keyed, body: JSON.stringify({ query }) });
  const body = await answered.json();
  return Object.fromEntries((body.groups ?? []).filter((group) => group.total > 0).map((group) => [group.app.address, group.hits.map((hit) => `${hit.label}${hit.archived ? " (archived)" : ""}`).sort()]));
}
async function mcp(method, params = {}) {
  const answered = await fetch(`${hubBase}/mcp`, { method: "POST", headers: { ...keyed, accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  return answered.json();
}

const errors = [];
const check = (name, value) => {
  report.checks[name] = report.checks[name] ?? {};
  Object.assign(report.checks[name], value);
};
/** A claim held in every engine it was asked in: its `ok` is all of theirs. */
const claim = (name, where, seen) => {
  const one = report.checks[name] ?? (report.checks[name] = { ok: true, runs: {} });
  one.runs[where] = seen;
  one.ok = one.ok && seen.ok === true;
};

async function shoot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

/** The page, opened at the hub with the key traded for its cookie, and settled. Drawn flat: what is kept is the page's, not the drawing's. */
async function openPage(context, label) {
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${label}: ${error.message}`));
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
      return /webgl/i.test(String(kind)) ? null : real.call(this, kind, ...rest);
    };
  });
  await page.goto(`${hubBase}/?${HUB_KEY_PARAM}=${encodeURIComponent(HUB_KEY)}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__graverseReady !== undefined, null, { timeout: 30_000 });
  await page.evaluate(() => window.__graverseReady);
  await page.waitForFunction(() => document.querySelector(".gv")?.dataset.graverse === "ready", null, { timeout: 30_000 });
  return page;
}

/** A find typed into the page's box, waited for until every app answered. */
async function findOnPage(page, query) {
  await page.fill("#gv-q", query);
  await page.press("#gv-q", "Enter");
  await page.waitForFunction((q) => document.querySelector("[data-testid=found-count]") && !/so far/.test(document.querySelector("[data-testid=found-count]").textContent) && document.querySelector(".gv-pill b")?.textContent === q, query, { timeout: 30_000 });
}
const said = (page) => page.locator("[data-testid=kept-said]").textContent();
/** Waits until the status line says something matching, and answers it. */
async function saidLike(page, pattern) {
  await page.waitForFunction((source) => new RegExp(source).test(document.querySelector("[data-testid=kept-said]")?.textContent ?? ""), pattern.source, { timeout: 30_000 }).catch(() => {});
  return said(page);
}
async function clearFind(page) {
  await page.fill("#gv-q", "");
  await page.press("#gv-q", "Enter");
  await page.waitForFunction(() => !document.querySelector(".gv")?.classList.contains("searching"), null, { timeout: 10_000 });
}
const hitAt = (page, label) => page.locator(".gv-hit-at", { has: page.locator(".gv-hit .l", { hasText: label }) }).first();
/** A plan's parts as the page shows them: each app's address and status. */
const partsShown = (card) => card.locator("[data-testid=plan-part]").evaluateAll((nodes) => nodes.map((node) => [node.dataset.app, node.dataset.status]));

try {
  for (const engine of engines) {
    const where = `${engine}`;
    const hub = await setUp(engine);
    const browser = await launchEngine(engine);
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
      const page = await openPage(context, where);

      /* ---- a found record, bookmarked with a press */
      {
        const before = (await tool("graverse_kept")).body;
        await findOnPage(page, "pumpkin soup");
        await hitAt(page, "Pumpkin soup").locator("[data-testid=bookmark]").click();
        const words = await saidLike(page, /^Bookmarked/);
        await clearFind(page);
        await page.waitForSelector("[data-testid=kept-bookmark]", { timeout: 15_000 });
        const listed = await page.locator("[data-testid=kept-bookmark]").evaluateAll((nodes) => nodes.map((node) => ({ text: node.textContent, href: node.getAttribute("href") })));
        const registry = JSON.parse(readFileSync(join(hub.home, "hub.json"), "utf8"));
        const made = registry.apps["@me/graverse"]?.checkouts?.[0]?.path;
        await shoot(page, `${engine}-bookmarked`);
        const opened = listed[0]?.href ? await (async () => {
          const record = await context.newPage();
          await record.goto(new URL(listed[0].href, hubBase).href, { waitUntil: "load" });
          await record.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 30_000 }).catch(() => {});
          const seen = { path: decodeURIComponent(new URL(record.url()).pathname), title: await record.title(), failed: await record.evaluate(() => window.__graviewFailed ?? null) };
          await record.close();
          return seen;
        })() : null;
        claim("aFoundRecordIsBookmarkedWithAPressAndListedUnderKeptAcrossApps", where, {
          before: before.address,
          said: words,
          listed,
          made: made ? made.replaceAll(scratch, "<scratch>") : null,
          opened,
          ok:
            before.address === null &&
            words === "Bookmarked Pumpkin soup from Kitchen." &&
            listed.length === 1 &&
            /Pumpkin soup/.test(listed[0].text) &&
            made === realpathSync(join(hub.home, "graverse")) &&
            existsSync(join(hub.home, "graverse", "app.json")) &&
            opened?.failed === null &&
            /\/recipes\/recipe:soup$/.test(opened?.path ?? ""),
        });
      }

      /* ---- a find saved, then run again across every app with a press */
      {
        await findOnPage(page, "pumpkin");
        await page.locator("[data-testid=save-search]").click();
        const saved = await saidLike(page, /^Saved/);
        await clearFind(page);
        await page.waitForSelector("[data-testid=kept-search]", { timeout: 15_000 });
        await page.locator("[data-testid=run-search]").first().click();
        const ran = await saidLike(page, /^pumpkin: \d+ match/);
        await page.waitForFunction(() => document.querySelector(".gv")?.classList.contains("searching") && !/so far/.test(document.querySelector("[data-testid=found-count]")?.textContent ?? "so far"), null, { timeout: 30_000 });
        const groups = await page.locator(".gv-group > span:first-child").allTextContents();
        await shoot(page, `${engine}-saved-search-run`);
        const kept = (await tool("graverse_kept")).body;
        claim("aSavedSearchRunsAgainAcrossEveryAppWithAPress", where, {
          saved,
          ran,
          query: await page.inputValue("#gv-q"),
          groups,
          kept: kept.searches,
          ok: saved === "Saved “pumpkin” as pumpkin." && /^pumpkin: 3 matches now\.$/.test(ran ?? "") && groups.includes("Kitchen") && groups.includes("Pantry") && kept.searches?.[0]?.found === 3 && typeof kept.searches?.[0]?.ran === "string",
        });
      }

      /* ---- two results of two apps, chosen and linked */
      {
        await findOnPage(page, "pumpkin");
        await hitAt(page, "Pumpkin pie").locator("[data-testid=choose]").check();
        // The pantry's Pumpkin: the hit whose label is exactly "Pumpkin".
        await page.locator(".gv-hit-at", { has: page.locator(".gv-hit .l", { hasText: /^Pumpkin$/ }) }).locator("[data-testid=choose]").check();
        const chosenLabels = await page.locator(".gv-hit-at:has([data-testid=choose]:checked) .gv-hit .l").allTextContents();
        await page.waitForSelector("[data-testid=cleanup-link]", { timeout: 10_000 });
        await page.locator("[data-testid=cleanup-link]").click();
        const linked = await saidLike(page, /^Linked/);
        await clearFind(page);
        await page.waitForSelector("[data-testid=kept-link]", { timeout: 15_000 });
        const line = await page.locator("[data-testid=kept-link]").first().textContent();
        claim("twoResultsOfTwoAppsAreChosenAndLinked", where, { chosenLabels, said: linked, line, ok: /^Linked Pumpkin pie \(Kitchen\) and Pumpkin \(Pantry\)/.test(linked ?? "") && /Pumpkin pie ↔ Pumpkin/.test(line ?? "") });
      }

      /* ---- chosen results moved to another app: a plan applied across two apps */
      {
        await findOnPage(page, "apple crumble");
        await hitAt(page, "Apple crumble").locator("[data-testid=choose]").check();
        await page.waitForSelector("[data-testid=cleanup-move]", { timeout: 10_000 });
        await page.selectOption("[data-testid=cleanup-move] select", "@home/cookbook");
        await page.locator("[data-testid=cleanup-move] button[type=submit]").click();
        const planned = await saidLike(page, /^Planned/);
        const card = page.locator("[data-testid=cleanup] [data-testid=kept-plan]");
        await card.waitFor({ timeout: 15_000 });
        const before = await partsShown(card);
        await card.locator("[data-testid=plan-apply]").click();
        await page.waitForFunction(() => document.querySelector("[data-testid=cleanup] [data-testid=kept-plan]")?.dataset.status === "done", null, { timeout: 30_000 }).catch(() => {});
        const after = await partsShown(page.locator("[data-testid=cleanup] [data-testid=kept-plan]"));
        await shoot(page, `${engine}-plan-applied`);
        const found = await foundNow("apple crumble");
        claim("aPlanIsAppliedAcrossTwoAppsFromThePage", where, {
          planned,
          before,
          after,
          found,
          ok:
            /^Planned “Move 1 recipe from Kitchen to Cookbook”: 2 parts/.test(planned ?? "") &&
            JSON.stringify(before) === JSON.stringify([["@home/cookbook", "pending"], ["@home/kitchen", "pending"]]) &&
            JSON.stringify(after) === JSON.stringify([["@home/cookbook", "done"], ["@home/kitchen", "done"]]) &&
            // Made in the cookbook, set aside in the kitchen: archived there, never lost.
            JSON.stringify(found) === JSON.stringify({ "@home/cookbook": ["Apple crumble"], "@home/kitchen": ["Apple crumble (archived)"] }),
        });
        await clearFind(page);
      }

      /* ---- a plan stopped by its second app's refusal, resumed once the cause is gone, and one app's part taken back */
      {
        const planned = (
          await tool("plan_change", {
            title: "Bake for the fair",
            parts: [
              { app: "@home/kitchen", acts: [{ act: "edit-recipe", args: { id: "recipe:pie", course: "fair" } }] },
              { app: "@home/pantry", acts: [{ act: "edit-item", args: { id: "item:flour", stock: 4 } }] },
            ],
          })
        ).body;
        await page.reload({ waitUntil: "load" });
        await page.waitForFunction(() => document.querySelector(".gv")?.dataset.graverse === "ready", null, { timeout: 30_000 });
        const card = page.locator(`[data-testid=kept] [data-plan="${planned.plan.id}"]`);
        await card.waitFor({ timeout: 15_000 });
        await card.locator("[data-testid=plan-apply]").click();
        await page.waitForFunction((id) => document.querySelector(`[data-testid=kept] [data-plan="${id}"] [data-app="@home/pantry"]`)?.dataset.status === "failed", planned.plan.id, { timeout: 30_000 }).catch(() => {});
        const stopped = await partsShown(card);
        const refusal = await card.locator('[data-app="@home/pantry"] .said').textContent().catch(() => null);
        const resume = await card.locator("[data-testid=plan-apply]").textContent().catch(() => null);
        await shoot(page, `${engine}-plan-stopped`);
        // The cause goes: the flour the pantry's part edits is added there, by a plan of its own.
        const fix = (await tool("plan_change", { title: "Stock flour", parts: [{ app: "@home/pantry", acts: [{ act: "add-item", args: { id: "item:flour", name: "Flour", stock: 1 } }] }] })).body;
        await tool("apply_plan", { plan: fix.plan.id });
        await card.locator("[data-testid=plan-apply]").click();
        await page.waitForFunction((id) => document.querySelector(`[data-testid=kept] [data-plan="${id}"]`)?.dataset.status === "done", planned.plan.id, { timeout: 30_000 }).catch(() => {});
        const resumed = await partsShown(card);
        const pie = await foundNow("course=fair");
        const flour = await foundNow("stock=4");
        claim("aPlanStoppedByAnAppsRefusalResumesFromThatPartWithAPress", where, {
          stopped,
          refusal,
          resume,
          resumed,
          pie,
          flour,
          ok:
            JSON.stringify(stopped) === JSON.stringify([["@home/kitchen", "done"], ["@home/pantry", "failed"]]) &&
            refusal === "“Change the item” names a record that is not there." &&
            resume === "Resume" &&
            JSON.stringify(resumed) === JSON.stringify([["@home/kitchen", "done"], ["@home/pantry", "done"]]) &&
            JSON.stringify(pie) === JSON.stringify({ "@home/kitchen": ["Pumpkin pie"] }) &&
            JSON.stringify(flour) === JSON.stringify({ "@home/pantry": ["Flour"] }),
        });

        await card.locator('[data-app="@home/pantry"] [data-testid=part-undo]').click();
        await page.waitForFunction((id) => document.querySelector(`[data-testid=kept] [data-plan="${id}"] [data-app="@home/pantry"]`)?.dataset.status === "undone", planned.plan.id, { timeout: 30_000 }).catch(() => {});
        const undone = await partsShown(card);
        await shoot(page, `${engine}-part-taken-back`);
        claim("oneAppsPartOfAPlanIsTakenBackAloneTheOtherAppsStanding", where, {
          undone,
          said: await said(page),
          flour: await foundNow("stock=4"),
          pie: await foundNow("course=fair"),
          ok: JSON.stringify(undone) === JSON.stringify([["@home/kitchen", "done"], ["@home/pantry", "undone"]]) && JSON.stringify(await foundNow("stock=4")) === "{}" && JSON.stringify(await foundNow("course=fair")) === JSON.stringify({ "@home/kitchen": ["Pumpkin pie"] }),
        });
      }

      /* ---- an agent, through the hub's own tools */
      {
        const listed = await mcp("tools/list");
        const names = (listed.result?.tools ?? []).map((one) => one.name);
        const read = await mcp("tools/call", { name: "graverse_kept", arguments: {} });
        const text = read.result?.content?.[0]?.text ?? "";
        const bookmarked = await mcp("tools/call", { name: "bookmark_record", arguments: { record: "@home/cookbook/recipe:recipe:bread", collection: "Breads" } });
        claim("anAgentReachesTheGraverseThroughTheHubsTools", where, {
          names,
          text,
          bookmarked: bookmarked.result?.content?.[0]?.text,
          ok:
            ["graverse_kept", "bookmark_record", "save_search", "run_saved_search", "link_records", "plan_change", "plan_move", "apply_plan", "undo_plan_part"].every((one) => names.includes(one)) &&
            /^Kept in @me\/graverse: 1 bookmark, 0 collections, 1 saved search, 1 link, 3 plans\./.test(text) &&
            bookmarked.result?.content?.[0]?.text === "Bookmarked Soda bread from Cookbook in Breads.",
        });
      }
      await context.close();
    } finally {
      await browser.close();
      hub.stop();
      report.hubLog = hub.log();
    }
  }
  check("noPageThrew", { errors, ok: errors.length === 0 });
  report.passed = Object.values(report.checks).every((one) => one.ok);
} catch (error) {
  report.error = String(error?.stack ?? error);
  report.passed = false;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

const verdict = JSON.stringify(report, null, 2).replaceAll(scratch, "<scratch>").replaceAll(HUB_KEY, "<hub key>").replaceAll(encodeURIComponent(HUB_KEY), "<hub key>").replaceAll(KEY, "<key>");
mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
writeFileSync(resolve(repoRoot, "docs/graverse-app.json"), `${verdict}\n`);
for (const [name, one] of Object.entries(report.checks)) process.stdout.write(`${one.ok ? "ok  " : "FAIL"} ${name}\n`);
if (report.error) process.stdout.write(`${report.error.replaceAll(scratch, "<scratch>")}\n`);
process.stdout.write("wrote docs/graverse-app.json\n");
process.exit(report.passed ? 0 : 1);
