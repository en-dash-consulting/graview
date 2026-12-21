#!/usr/bin/env node
/**
 * THE GRAVERSE PAGE, AS A PERSON USES IT (FR-245).
 *
 * Three apps in two spaces (scripts/lib/graverse-fixtures.mjs) registered
 * with a hub under a GRAVIEW_HOME of its own, the hub started by the built
 * command line on its `ports.mjs` port, and its page opened at the address
 * it printed. Then, in each engine, at a desk and on a phone:
 *
 *   the opening settles in once: the index drawn one time, whole, the
 *   drawing mounted once and the universe laid out once, the panels never
 *   moving from where they first stood, and so when the hub's answers
 *   arrive apart (Graview HQ feature:f-graverse-page-arrives-alive);
 *   the first view comes into the space changed most lately, the one the
 *   index lists first, and names its apps legibly, each with how lately it
 *   changed, and shows what changed lately (the newest records, named in
 *   the index, and the records of the apps changed last standing in the
 *   drawing) without a zoom;
 *   escape steps the drawing back to everything, where at rest only one
 *   label per space shows;
 *   from the keyboard alone, an app is chosen in the index and opened on its
 *   own page through the hub, and a record of it is opened the same way;
 *   a find across apps shows its matches grouped under their app, each
 *   opening its record under that app's address;
 *   while a search is on, every app with matches is labeled with its count,
 *   at rest and from far away;
 *   escape steps back along the breadcrumb, then clears the search once
 *   nothing is chosen;
 *   a field the seat's sight keeps (a player's phone) never reaches the page,
 *   whatever is found or opened;
 *   a drag pressed off an app's middle moves it exactly as far as the pointer;
 *   choosing an app in the drawing and choosing it again enters it: its own
 *   page, on the hub;
 *   with reduced motion, a choice arrives without a glide;
 *   with WebGL off, the index, find and every panel work from the keyboard,
 *   and three is never loaded;
 *   the switch shows every app by its project's folder and back, in the
 *   index, the breadcrumb, the detail and "Apps on this machine", from the
 *   keyboard, remembered after a reload, with no address changed (Graview
 *   HQ feature:f-hub-names-by-package-or-folder);
 *   handed a host's bar, the page wears it in place of its own head, and
 *   given none it draws the head it drew (Graview HQ
 *   feature:f-host-pages-wear-the-bar);
 *   "Apps on this machine" (Graview HQ feature:f-hub-manages-its-apps),
 *   from the keyboard at a desk and by pointer on a phone: a folder is
 *   looked at before it is added and lands at the address it said, in the
 *   space chosen for one that declares none; a second checkout is added,
 *   made current and removed; an app is removed; a scan lists the apps it
 *   finds, those not registered first, and adds one with a press; a scan is
 *   canceled; and the hub's bare address, opened without the key, says what
 *   to run and nothing else;
 *   the outline goes h1, h2, h3 and every word sits in a landmark, on the
 *   hub's page and mounted in a plain element as a host mounts it;
 *   and nothing on any page threw.
 *
 *   node scripts/verify-graverse.mjs [--engine=chromium|webkit|firefox] [--quick]
 *
 * `--quick` is Chromium alone. GRAVERSE_SHOTS=<folder> also photographs
 * the page at rest, finding, with an app chosen, with WebGL off, and the
 * apps on this machine managed and scanned for, at 1440 and 390 wide. Writes docs/graverse.json.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ENGINES, launchEngine } from "./lib/engine.mjs";
import { FOUND_IN_EACH, HIDDEN, writeGraverseApps } from "./lib/graverse-fixtures.mjs";
import { portFor } from "./lib/ports.mjs";
import { scrub } from "./lib/serve-key.mjs";
import { openHostPage, readHostBar, serveHostBar, wearsTheBar } from "./lib/host-bar-page.mjs";
import { vacant } from "./lib/serve.mjs";
import { takeKeyboardOff } from "./lib/leave.mjs";
import { indicatorShape, isTheTileAlone } from "./lib/person-indicator.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CLI = resolve(repoRoot, "packages/graview/dist/cli.js");
const asked = process.argv.find((arg) => arg.startsWith("--engine="))?.slice("--engine=".length);
const quick = process.argv.includes("--quick");
const engines = asked ? [asked] : quick ? ["chromium"] : ENGINES;
const SHOTS = process.env["GRAVERSE_SHOTS"];
const report = { at: new Date().toISOString(), engines, checks: {} };

if (!existsSync(resolve(repoRoot, "packages/graview/dist/graverse/index.html")) || !existsSync(resolve(repoRoot, "packages/hub/dist/daemon.js"))) {
  process.stderr.write("verify-graverse: the framework is not built. Run pnpm build first.\n");
  process.exit(1);
}

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "graview-verify-graverse-")));
const home = join(scratch, "home");
const KEY = `verify-graverse-${Math.random().toString(36).slice(2)}-0123456789`;
const { hubKey, HUB_KEY_PARAM } = await import(pathToFileURL(resolve(repoRoot, "packages/ship/dist/dev.js")).href);
const HUB_KEY = hubKey(KEY);
const env = { ...process.env, GRAVIEW_HOME: home, GRAVIEW_DOOR_KEY: KEY };
const graview = (...args) => {
  const ran = spawnSync(process.execPath, [CLI, ...args], { cwd: scratch, env, encoding: "utf8", timeout: 60_000 });
  return { code: ran.status, said: `${ran.stdout ?? ""}${ran.stderr ?? ""}` };
};
const apps = writeGraverseApps(join(scratch, "apps"));
const ADDRESSES = Object.keys(apps).sort();
const NAMES = { "@club/roster": "Roster", "@club/fixtures": "Fixtures", "@home/kitchen": "Kitchen" };
/*
 * The kitchen and the fixtures keep stores of their own, each changed by a
 * person at a known time: the kitchen an hour ago, the fixtures a day ago.
 * What changed lately is what the first view shows; the roster stays a seed,
 * its declaration last written a month ago, so the home space, the kitchen's,
 * is the one changed most lately.
 */
{
  const monthAgo = new Date(Date.now() - 30 * 86_400_000);
  for (const file of ["app.json", "app.seed.json"]) utimesSync(join(apps["@club/roster"], file), monthAgo, monthAgo);
  const { compileDocument } = await import(pathToFileURL(resolve(repoRoot, "packages/core/dist/check.js")).href);
  const { openStore, createFileAdapter } = await import(pathToFileURL(resolve(repoRoot, "packages/ship/dist/index.js")).href);
  for (const [address, act, args, hoursAgo] of [
    ["@home/kitchen", "add-meal", { name: "Hollis birthday supper" }, 1],
    ["@club/fixtures", "add-match", { title: "Hollis Cup replay" }, 24],
  ]) {
    const document = JSON.parse(readFileSync(join(apps[address], "app.json"), "utf8"));
    const seed = JSON.parse(readFileSync(join(apps[address], "app.seed.json"), "utf8"));
    let clock = new Date(Date.now() - (hoursAgo + 24 * 20) * 3_600_000).toISOString();
    const opened = await openStore({ app: compileDocument(document).app, adapter: createFileAdapter(join(apps[address], "data")), seed, tick: false, storeOptions: { now: () => clock } });
    clock = new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
    opened.store.apply({ name: act, args });
    await opened.flush();
    opened.close();
  }
}
const SPACES = ["club", "home"];
// The roster is a parent's: their sight keeps the phone numbers from them.
graview("hub", "add", apps["@club/roster"], "--roles", "parent");
graview("hub", "add", apps["@club/fixtures"]);
graview("hub", "add", apps["@home/kitchen"]);
/*
 * The apps on this machine not registered yet, for the panel to add and a
 * scan to find: a notebook that declares no address, and a second checkout
 * of the kitchen (a clone, sharing its history). And a wide folder for a
 * scan to be canceled in.
 */
const more = join(scratch, "more");
const NOTES = join(more, "notes");
mkdirSync(NOTES, { recursive: true });
writeFileSync(join(NOTES, "app.json"), `${JSON.stringify({ format: "graview-document", formatVersion: 2, name: "Notes", kinds: { note: { noun: "note", plural: "notes", label: "{title}", fields: { title: { type: "string", required: true } } } } }, null, 2)}\n`);
const KITCHEN_2 = join(more, "kitchen-2");
execFileSync("git", ["clone", "-q", apps["@home/kitchen"], KITCHEN_2], { stdio: "pipe" });
/*
 * A linked worktree of the kitchen, as a walk leaves one, and a test's
 * fixture under docs/: a scan lists the kitchen once, with its clone and its
 * worktree beside it, and never the fixture.
 */
const KITCHEN_WALK = join(more, "kitchen-walk3");
execFileSync("git", ["-C", apps["@home/kitchen"], "worktree", "add", "-q", "-b", "walk3", KITCHEN_WALK], { stdio: "pipe" });
const FIXTURE = join(more, "docs", "fixture");
mkdirSync(FIXTURE, { recursive: true });
writeFileSync(join(FIXTURE, "app.json"), `${JSON.stringify({ format: "graview-document", formatVersion: 2, name: "A fixture", address: "@fixtures/fixture", kinds: { note: { noun: "note", plural: "notes", label: "{title}", fields: { title: { type: "string" } } } } }, null, 2)}\n`);
const WIDE = join(scratch, "wide");
for (let i = 0; i < 6000; i++) mkdirSync(join(WIDE, `folder-${i}`, "a", "b"), { recursive: true });
const registered = () => Object.fromEntries((JSON.parse(graview("hub", "list", "--json").said).apps ?? []).map((app) => [app.address, app.checkouts.map((one) => ({ path: one.path, current: one.current }))]));

const hubBase = `http://127.0.0.1:${portFor("graverse")}`;
await vacant(portFor("graverse"));
const started = graview("hub", "start", "--port", String(portFor("graverse")));
if (started.code !== 0) {
  process.stderr.write(`verify-graverse: the hub did not start:\n${scrub(started.said)}\n`);
  process.exit(1);
}
const entry = `${hubBase}/?${HUB_KEY_PARAM}=${encodeURIComponent(HUB_KEY)}`;

const AXE = readFileSync(resolve(repoRoot, "node_modules/axe-core/axe.min.js"), "utf8");
const DESK = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const errors = [];
const check = (name, value) => {
  report.checks[name] = report.checks[name] ?? {};
  Object.assign(report.checks[name], value);
};
/** A claim held in every engine and width it was asked in: its `ok` is all of theirs. */
const claim = (name, where, seen) => {
  const one = report.checks[name] ?? (report.checks[name] = { ok: true, runs: {} });
  one.runs[where] = seen;
  one.ok = one.ok && seen.ok === true;
};

/** The page opened at the hub, the cookie traded for the key, and settled. */
async function openHub(context, label) {
  const page = await context.newPage();
  const responses = [];
  page.on("pageerror", (error) => errors.push(`${label}: ${error.message}`));
  page.on("response", async (response) => {
    if (!response.url().startsWith(hubBase) || !/\/universe\//.test(response.url())) return;
    responses.push(await response.text().catch(() => ""));
  });
  const requested = [];
  page.on("request", (request) => requested.push(request.url()));
  await page.goto(entry, { waitUntil: "load" });
  await page.waitForFunction(() => window.__graverseReady !== undefined, null, { timeout: 30_000 });
  await page.evaluate(() => window.__graverseReady);
  await page.waitForFunction(() => document.querySelector(".gv")?.dataset.graverse === "ready", null, { timeout: 30_000 });
  return { page, responses, requested };
}

const drawn = (page) => page.evaluate(() => document.querySelector(".gv")?.dataset.space === "drawn");

/**
 * WHAT THE OPENING DID, FROM THE FIRST PAINT: each different set of app rows
 * the index showed, each canvas the drawing mounted, and whether the page was
 * flat (the panels in the middle) each time that changed. Put in every page
 * of a context before anything of it runs.
 */
const OPENING_WATCH = () => {
  const seen = { lists: [], orders: [], canvases: 0, flats: [], rowsAt: null, canvasAt: null };
  const canvases = new WeakSet();
  window.__opening = seen;
  new MutationObserver(() => {
    const rows = [...document.querySelectorAll(".gv-listed .gv-row.app")].map((row) => row.textContent).join("|");
    if (rows && rows !== seen.lists.at(-1)) seen.lists.push(rows);
    // Which app each row is, in order: a count filling in changes the words, never the order.
    const order = [...document.querySelectorAll(".gv-listed .gv-row.app")].map((row) => row.dataset.key).join("|");
    if (order && order !== seen.orders.at(-1)) seen.orders.push(order);
    // When the apps were first drawn, and the drawing, from the page's start.
    if (rows && seen.rowsAt === null) seen.rowsAt = performance.now();
    if (seen.canvasAt === null && document.querySelector(".gv-stage canvas")) seen.canvasAt = performance.now();
    for (const canvas of document.querySelectorAll(".gv-stage canvas")) if (!canvases.has(canvas)) (canvases.add(canvas), seen.canvases++);
    const shell = document.querySelector(".gv");
    if (shell && seen.flats.at(-1) !== shell.classList.contains("flat")) seen.flats.push(shell.classList.contains("flat"));
  }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class"] });
};
const opening = (page) =>
  page.evaluate(() => ({ lists: window.__opening.lists.length, orders: window.__opening.orders.length, canvases: window.__opening.canvases, flats: window.__opening.flats, layouts: document.querySelector(".gv")?.dataset.layouts ?? null, rowsAt: window.__opening.rowsAt, canvasAt: window.__opening.canvasAt }));
const settledOnce = (seen, space) => seen.lists === 1 && seen.flats.length === 1 && seen.flats[0] === !space && seen.canvases === (space ? 1 : 0) && seen.layouts === "1";

/** The app labels shown, each with its box and type size, and what the panels cover: legible means whole on the screen, clear of every panel, and 12 pixels or more. */
const appLabels = (page) =>
  page.evaluate(() => {
    const covers = [...document.querySelectorAll(".gv-index, .gv-detail:not([hidden]), .gv-top")].map((node) => node.getBoundingClientRect()).filter((box) => box.width > 0 && box.height > 0);
    return [...document.querySelectorAll(".gv-lb.app")].map((node) => {
      const box = node.getBoundingClientRect();
      const clear = covers.every((cover) => box.right <= cover.left || box.left >= cover.right || box.bottom <= cover.top || box.top >= cover.bottom);
      const whole = box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
      const px = parseFloat(getComputedStyle(node).fontSize);
      return { app: node.dataset.app, text: node.firstChild?.textContent ?? "", sub: node.querySelector("small")?.textContent ?? "", px, whole, clear, opacity: Number(getComputedStyle(node).opacity) };
    });
  });
/** The records the index names as changed lately, each with its words, and whether it stands on the screen as it opened. */
const latelyShown = async (page) => {
  // What changed lately comes into the place held for it once its records have: waited for, a moment at most.
  await page.waitForFunction(() => document.querySelector("[data-testid=lately]")?.getAttribute("aria-busy") !== "true", null, { timeout: 10_000 }).catch(() => {});
  return latelyRead(page);
};
const latelyRead = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-testid=lately] a")].map((link) => {
      const box = link.getBoundingClientRect();
      return { label: link.querySelector(".l")?.textContent, said: link.querySelector(".gv-why")?.textContent, href: link.getAttribute("href"), onScreen: box.top >= 0 && box.bottom <= innerHeight && box.width > 0 };
    }),
  );
const AGO = /just now|minutes? ago|an hour ago|hours ago|yesterday|days? ago|months? ago|years? ago/;
const settle = (page) => page.waitForFunction(() => !window.__graverse || window.__graverse.gliding() === false, null, { timeout: 10_000 }).then(() => page.waitForTimeout(150));
const focusedKey = (page) => page.evaluate(() => document.activeElement?.dataset?.key ?? document.activeElement?.tagName ?? null);
const visibleLabels = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".gv-lb")]
      .filter((node) => {
        const box = node.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== "hidden" && Number(getComputedStyle(node).opacity) > 0.05;
      })
      .map((node) => ({ kind: node.dataset.label, space: node.dataset.space, app: node.dataset.app ?? null, text: node.textContent })),
  );

/** WebKit on a Mac moves Tab between form controls alone; Option-Tab reaches every link, as a person there presses it. */
let TAB = "Tab";

/** Tabs from where the keyboard is until it is on the control keyed `key` (or one whose key starts so). */
async function tabTo(page, key, most = 60) {
  for (let i = 0; i < most; i++) {
    const now = await focusedKey(page);
    if (now === key || (key.endsWith("*") && typeof now === "string" && now.startsWith(key.slice(0, -1)))) return now;
    await page.keyboard.press(TAB);
  }
  return null;
}

async function shoot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

/** Lands on an app's or a record's own page: the preview's origin, its path, drawn. */
async function landed(page) {
  const arrived = await page.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 30_000 }).then(
    () => true,
    () => false,
  );
  if (!arrived) return { origin: new URL(page.url()).origin, path: new URL(page.url()).pathname, title: await page.title().catch(() => null), failed: "did not arrive at an app's page" };
  const url = new URL(page.url());
  return { origin: url.origin, path: decodeURIComponent(url.pathname), title: await page.title(), failed: await page.evaluate(() => window.__graviewFailed ?? null) };
}

const NO_WEBGL = () => {
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    if (/webgl/i.test(String(kind))) return null;
    return real.call(this, kind, ...rest);
  };
};

try {
  for (const engine of engines) {
    TAB = engine === "webkit" ? "Alt+Tab" : "Tab";
    const browser = await launchEngine(engine);
    try {
      for (const [width, viewport] of [
        ["desk", DESK],
        ["phone", PHONE],
      ]) {
        const where = `${engine} ${width}`;
        const touch = width === "phone" && engine !== "firefox";
        const context = await browser.newContext({ viewport, colorScheme: "dark", ...(touch ? { hasTouch: true, isMobile: engine === "chromium" } : {}) });
        await context.addInitScript(OPENING_WATCH);

        /* ---- the opening, the first view, and at rest */
        {
          const { page, responses } = await openHub(context, where);
          const space = await drawn(page);
          await settle(page);
          const seen = await opening(page);
          claim("theOpeningSettlesInOnce", where, { ...seen, drawn: space, ok: settledOnce(seen, space) });
          // The most recent space is the index's first; the first view comes into it.
          const recentSpace = await page.evaluate(() => document.querySelector(".gv-listed .gv-row.space .t")?.textContent ?? null);
          const lately = await latelyShown(page);
          if (space) {
            const first = await page.evaluate(() => ({ landed: window.__graverse.landed(), stirring: window.__graverse.stirring(), middle: window.__graverse.middle() }));
            const labels = await appLabels(page);
            const inSpace = await page.evaluate((name) => [...document.querySelectorAll(".gv-listed .gv-row.space")].find((row) => row.querySelector(".t")?.textContent === name)?.parentElement?.querySelectorAll(".gv-row.app").length ?? 0, recentSpace);
            const recentApp = await page.evaluate(() => document.querySelector(".gv-listed .gv-row.app")?.dataset.key?.slice(4) ?? null);
            // The names of the space it came into: each whole on the screen, clear of the panels, 12 pixels or more (Graview HQ feature:f-graverse-legible: by name alone).
            const ofSpace = labels.filter((one) => one.app?.startsWith(`@${recentSpace}/`));
            const legible = ofSpace.filter((one) => one.whole && one.clear && one.px >= 12 && one.opacity > 0.9);
            claim("theFirstViewComesIntoTheSpaceChangedMostLatelyAndNamesItsAppsLegibly", where, {
              recentSpace,
              recentApp,
              landed: first.landed,
              labels,
              inSpace,
              ok:
                recentSpace === "home" &&
                recentApp === "@home/kitchen" &&
                first.landed?.space === recentSpace &&
                Math.hypot(first.landed.at.x - first.middle.x, first.landed.at.y - first.middle.y) <= 2 &&
                legible.some((one) => one.app === recentApp) &&
                legible.length === ofSpace.length &&
                legible.length === inSpace,
            });
            claim("theFirstViewShowsWhatChangedLatelyWithoutZooming", where, { lately, stirring: first.stirring, ok: lately.length > 0 && lately.some((one) => one.onScreen) && lately.every((one) => AGO.test(one.said ?? "")) && first.stirring.length > 0 });
            // Counts and ages are the focused app's: nothing is focused as the page opens, so every name stands alone.
            claim("countsAndAgesShowOnlyOnTheFocusedApp", where, { labels, ok: labels.length > 0 && labels.every((one) => one.sub === "") });
          } else {
            claim("theFirstViewComesIntoTheSpaceChangedMostLatelyAndNamesItsAppsLegibly", where, { said: "This engine drew no WebGL here: the page is the index alone, opening on the space changed most lately.", recentSpace, drawn: false, ok: engine !== "chromium" && recentSpace !== null });
            claim("theFirstViewShowsWhatChangedLatelyWithoutZooming", where, { lately, drawn: false, ok: lately.length > 0 && lately.some((one) => one.onScreen) && lately.every((one) => AGO.test(one.said ?? "")) });
            claim("countsAndAgesShowOnlyOnTheFocusedApp", where, { said: "This engine drew no WebGL here: no labels to read.", drawn: false, ok: engine !== "chromium" });
          }
          await shoot(page, `${engine}-${width}-first`);
          // Escape, with nothing chosen and nothing found, steps the drawing back to everything: at rest.
          if (space) {
            await page.keyboard.press("Escape");
            await settle(page);
          }
          if (space) {
            const labels = await visibleLabels(page);
            const perSpace = Object.fromEntries(SPACES.map((name) => [name, labels.filter((one) => one.kind === "space" && one.space === name).length]));
            claim("atRestOnlyOneLabelPerSpaceShows", where, { labels, ok: labels.every((one) => one.kind === "space") && SPACES.every((name) => perSpace[name] === 1) });
          } else claim("atRestOnlyOneLabelPerSpaceShows", where, { said: "This engine drew no WebGL here: the page is the index alone, with no labels to count.", drawn: false, ok: engine !== "chromium" });
          await shoot(page, `${engine}-${width}-rest`);

          /*
           * ---- the outline goes h1 → h2 → h3, and every word sits in a
           * landmark (Graview HQ message:comments-949e597ec6, Cloud's axe
           * pass): on the hub's page, and mounted the way a host mounts it,
           * in an element that is no landmark of its own.
           */
          {
            const outline = async () => {
              await page.addScriptTag({ content: AXE });
              return page.evaluate(async () => {
                const result = await window.axe.run(document, { runOnly: { type: "rule", values: ["heading-order", "region"] }, resultTypes: ["violations"] });
                return result.violations.map((one) => ({ rule: one.id, nodes: one.nodes.map((node) => node.target.join(" ")) }));
              });
            };
            const onTheHub = await outline();
            const hintShown = await page.evaluate(() => { const hint = document.querySelector(".gv-hint"); return !!hint && !hint.hidden && getComputedStyle(hint).display !== "none"; });
            // The mount moved into a plain element, as Cloud mounts the page: nothing of the hub's own <main> left to stand in for a landmark.
            await page.evaluate(() => {
              const main = document.getElementById("graverse");
              const plain = document.createElement("div");
              plain.id = "graverse";
              plain.append(...main.childNodes);
              main.replaceWith(plain);
            });
            const asAHostMountsIt = await outline();
            claim("theOutlineGoesH1H2H3AndEveryWordSitsInALandmarkWhereverThePageIsMounted", where, { onTheHub, asAHostMountsIt, hintShown, ok: onTheHub.length === 0 && asAHostMountsIt.length === 0 });
            await page.reload({ waitUntil: "load" });
            await page.waitForFunction(() => document.querySelector(".gv")?.dataset.graverse === "ready", null, { timeout: 30_000 });
            if (space) {
              await page.waitForFunction(() => document.querySelector(".gv")?.dataset.space === "drawn", null, { timeout: 30_000 });
              await settle(page);
              // Back to everything, where what follows starts.
              await page.keyboard.press("Escape");
              await settle(page);
            }
          }

          /* ---- find across apps: grouped by app, each hit under its app's address */
          await page.keyboard.press("/");
          const inBox = await focusedKey(page);
          await page.keyboard.type(FOUND_IN_EACH);
          await page.waitForFunction((n) => document.querySelectorAll(".gv-group").length >= n && document.querySelector(".gv-count")?.textContent?.includes("so far") === false, ADDRESSES.length, { timeout: 20_000 });
          const groups = await page.$$eval(".gv-group", (nodes) =>
            nodes.map((node) => {
              const hits = [];
              for (let next = node.nextElementSibling; next && !next.classList.contains("gv-group"); next = next.nextElementSibling) for (const link of next.querySelectorAll("a.gv-hit")) hits.push({ href: link.getAttribute("href"), text: link.querySelector(".l")?.textContent });
              return { app: node.querySelector("span")?.textContent, count: Number(node.querySelector(".n")?.textContent), hits };
            }),
          );
          const byApp = Object.fromEntries(ADDRESSES.map((address) => [address, groups.find((group) => group.app === NAMES[address])]));
          claim("findAcrossAppsShowsHitsWithTheirApp", where, {
            inBox,
            groups,
            ok: inBox === "find" && ADDRESSES.every((address) => byApp[address] && byApp[address].hits.length > 0 && byApp[address].hits.every((hit) => hit.href.startsWith(`/${address}/`) && hit.text.includes(FOUND_IN_EACH))),
          });
          if (space) {
            await settle(page);
            const atHome = await visibleLabels(page);
            // From as far as the camera goes.
            await page.mouse.move(viewport.width / 2, viewport.height / 2);
            for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 400);
            await page.waitForTimeout(300);
            const far = await visibleLabels(page);
            const labeled = (labels) => ADDRESSES.every((address) => labels.some((one) => one.kind === "app" && one.app === address && /\d+ found/.test(one.text ?? "")));
            claim("whileASearchIsOnEveryAppWithMatchesIsLabeledWithItsCount", where, { atHome, far, ok: labeled(atHome) && labeled(far) && atHome.every((one) => one.kind === "app") });
          }
          await shoot(page, `${engine}-${width}-find`);

          /* ---- escape steps back, then clears the search once nothing is chosen */
          await page.locator(".gv-group", { hasText: "Roster" }).first().click();
          await page.waitForSelector(".gv-detail:not([hidden]) h2");
          const steps = [];
          for (let i = 0; i < 3; i++) {
            await page.keyboard.press("Escape");
            steps.push(await page.evaluate(() => ({ crumbs: [...document.querySelectorAll(".gv-crumbs button")].map((b) => b.textContent), searching: document.querySelector(".gv").classList.contains("searching"), box: document.querySelector("#gv-q").value })));
          }
          claim("escapeClearsTheSearchOnceNothingIsSelected", where, {
            steps,
            ok: steps[0].searching && steps[0].crumbs.length === 2 && steps[1].searching && steps[1].crumbs.length === 1 && !steps[2].searching && steps[2].box === "",
          });

          /* ---- a hidden field never reaches the page */
          await page.locator("#gv-q").fill(HIDDEN.slice(-6));
          await page.waitForFunction(() => document.querySelector(".gv-count") && !document.querySelector(".gv-count").textContent.includes("so far"), null, { timeout: 20_000 });
          const foundHidden = await page.$$eval("a.gv-hit", (links) => links.length);
          await page.locator("#gv-q").fill("");
          await page.waitForSelector(".gv-list [data-key='app:@club/roster']");
          await page.locator("[data-key='app:@club/roster']").click();
          await page.waitForSelector("[data-key^='record:']", { timeout: 20_000 });
          const html = await page.content();
          // Not drawn, and not sent: no answer the hub gave this page carries it either (the find's query aside, which is the person's own words).
          const sent = responses.filter((text) => text.includes(HIDDEN) || text.replace(/"query":"[^"]*"/g, "").includes(HIDDEN.slice(-6))).length;
          claim("aHiddenFieldNeverAppears", where, { foundHidden, answers: responses.length, sent, inPage: html.includes(HIDDEN) || html.includes(HIDDEN.slice(-6)), ok: foundHidden === 0 && sent === 0 && responses.length > 0 && !html.includes(HIDDEN) && !html.includes(HIDDEN.slice(-6)) });
          await settle(page);
          await shoot(page, `${engine}-${width}-app`);

          /* ---- entering an app in the drawing opens its own page on the hub */
          if (space) {
            // From everything, where every app is on the screen.
            await page.keyboard.press("Escape");
            await page.keyboard.press("Escape");
            await settle(page);
            /* ---- a drag pressed off an app's middle moves the app as far as the pointer, and the pressed point stays under it */
            {
              const from = await page.evaluate(() => window.__graverse.project("@home/kitchen"));
              const press = { x: from.x + 5, y: from.y - 4 };
              // Toward the middle of the screen, so the pointer never leaves the window, where an engine stops telling the page where it is.
              const by = { x: from.x > viewport.width / 2 ? -80 : 80, y: from.y > viewport.height / 2 ? -40 : 40 };
              await page.mouse.move(press.x, press.y);
              await page.mouse.down();
              for (let i = 1; i <= 8; i++) await page.mouse.move(press.x + (i * by.x) / 8, press.y + (i * by.y) / 8);
              await page.mouse.up();
              await page.waitForTimeout(100);
              const to = await page.evaluate(() => window.__graverse.project("@home/kitchen"));
              const moved = { x: to.x - from.x, y: to.y - from.y };
              claim("aDragMovesTheGrabbedAppAsFarAsThePointer", where, { moved, by, ok: Math.abs(moved.x - by.x) <= 2 && Math.abs(moved.y - by.y) <= 2 });
              await settle(page);
            }
            const at = await page.evaluate(() => window.__graverse.project("@club/fixtures"));
            await page.mouse.click(at.x, at.y);
            await settle(page);
            const chosen = await page.evaluate(() => [...document.querySelectorAll(".gv-crumbs button")].map((b) => b.textContent));
            const again = await page.evaluate(() => window.__graverse.project("@club/fixtures"));
            await page.mouse.click(again.x, again.y);
            const opened = await landed(page);
            claim("enteringAnAppOpensItsOwnPageOnTheHub", where, { at, again, chosen, opened, ok: chosen.includes("Fixtures") && opened.failed === null && opened.title === "Fixtures" && opened.origin !== hubBase });
          } else {
            // Said, never silently missing: Chromium must draw; another engine without WebGL here has no drawing to enter.
            const said = { said: "This engine drew no WebGL here.", drawn: false, ok: engine !== "chromium" };
            claim("aDragMovesTheGrabbedAppAsFarAsThePointer", where, said);
            claim("enteringAnAppOpensItsOwnPageOnTheHub", where, said);
          }
          await page.close();
        }

        /*
         * ---- answers arriving apart draw at once and fill in (Graview HQ
         * feature:f-graverse-legible): the hub's answer handed to the page an
         * app's counts at a time, each a beat after it was asked, as a host
         * that pages its describe answers does. Every app is drawn from the
         * first answer, before the second has come; the counts fill in; no
         * row moves; the drawing is mounted once.
         */
        if (width === "desk") {
          const page = await context.newPage();
          page.on("pageerror", (error) => errors.push(`${where} apart: ${error.message}`));
          const asked = [];
          // Whether the apps were drawn before each later answer was handed over.
          const drawnBefore = [];
          // What this browser kept from the pages before is put aside: this page draws from the host alone.
          await page.addInitScript(() => Object.keys(localStorage).filter((key) => key.startsWith("graverse:universe")).forEach((key) => localStorage.removeItem(key)));
          await page.route("**/universe/describe", async (route) => {
            const after = route.request().postDataJSON()?.after;
            const from = typeof after === "string" && after.startsWith("apart:") ? Number(after.slice(6)) : 0;
            asked.push(after ?? null);
            if (after) drawnBefore.push(await page.evaluate(() => document.querySelectorAll(".gv-listed .gv-row.app").length).catch(() => 0));
            const answered = await route.fetch({ postData: "{}" });
            const whole = await answered.json();
            const order = whole.apps.map((one) => one.app.address).sort();
            const left = order.slice(from + 1);
            await new Promise((done) => setTimeout(done, 350));
            await route.fulfill({
              response: answered,
              json: {
                ...whole,
                apps: whole.apps.map((one) => (one.app.address === order[from] ? one : { ...one, facts: undefined })),
                noFactsYet: left,
                ...(left.length > 0 ? { next: `apart:${from + 1}` } : { next: undefined }),
              },
            });
          });
          await page.goto(entry, { waitUntil: "load" });
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.graverse === "ready", null, { timeout: 30_000 });
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.described === "whole", null, { timeout: 30_000 });
          const space = await drawn(page);
          await settle(page);
          const seen = await opening(page);
          const counted = await page.$$eval(".gv-row.app .n", (nodes) => nodes.map((node) => node.textContent));
          claim("answersArrivingApartDrawAtOnceAndFillIn", where, {
            asked,
            drawnBefore,
            counted,
            ...seen,
            drawn: space,
            ok:
              asked.length === ADDRESSES.length &&
              drawnBefore.length > 0 &&
              drawnBefore.every((n) => n === ADDRESSES.length) &&
              counted.length === ADDRESSES.length &&
              counted.every((one) => /^\d+$/.test(one ?? "")) &&
              seen.orders === 1 &&
              seen.flats.length === 1 &&
              seen.canvases === (space ? 1 : 0),
          });
          await page.close();
        }

        /*
         * ---- labels stay calm, a line says what it joins and why, and the
         * universe kept in this browser draws first (Graview HQ
         * feature:f-graverse-legible). The hub's describe answer has a
         * relation from the fixtures' matches to the roster's teams put in
         * it, and two that the page must say nothing of: one to a kind the
         * seat does not see in the kitchen, and kinds "shared" with the
         * kitchen that neither app shows. A place to start names the
         * fixtures and the roster.
         */
        {
          const page = await context.newPage();
          page.on("pageerror", (error) => errors.push(`${where} lines: ${error.message}`));
          await page.route("**/universe/describe", async (route) => {
            const answered = await route.fetch();
            const whole = await answered.json();
            await route.fulfill({
              response: answered,
              json: {
                ...whole,
                apps: whole.apps.map((one) =>
                  one.app.address === "@club/fixtures" && one.shape
                    ? { ...one, shape: { ...one.shape, reachesOut: [...one.shape.reachesOut, { kind: "match", field: "side", address: "@club/roster", kinds: ["team"] }, { kind: "match", field: "dish", address: "@home/kitchen", kinds: ["secret"] }] } }
                    : one,
                ),
                overlap: [...whole.overlap, { apps: ["@club/fixtures", "@home/kitchen"], kinds: [{ kind: "ledger", fields: ["a", "b"] }, { kind: "payslip", fields: ["a", "b"] }] }],
                starts: [{ about: "kind-in-several-spaces", apps: ["@club/fixtures", "@club/roster"], said: "Fixtures and Roster are kept for one club." }, ...whole.starts],
              },
            });
          });
          await page.goto(entry, { waitUntil: "load" });
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.graverse === "ready", null, { timeout: 30_000 });
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.described === "whole", null, { timeout: 30_000 });
          const space = await drawn(page);
          const LINE = "@club/fixtures @club/roster";
          // Every word the drawing shows, each with its box: where one stands over another is read from the page itself.
          const boxes = () =>
            page.evaluate(() =>
              [...document.querySelectorAll(".gv-lb")]
                .filter((node) => Number(getComputedStyle(node).opacity) > 0.05)
                .map((node) => {
                  const box = node.getBoundingClientRect();
                  return { kind: node.dataset.label, app: node.dataset.app ?? null, space: node.dataset.space, line: node.dataset.line ?? null, text: node.firstChild?.textContent ?? "", sub: node.querySelector("small")?.textContent ?? "", left: box.left, right: box.right, top: box.top, bottom: box.bottom };
                }),
            );
          const meets = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
          /** Where a line's reason covers an app's point (the point and its glow, nine pixels round), an app's label or a space's name. */
          const reasonsCovering = async (labels) => {
            const points = await page.evaluate((addresses) => {
              const box = document.querySelector(".gv-stage canvas").getBoundingClientRect();
              return addresses.map((address) => ({ address, ...window.__graverse.project(address) })).filter((one) => one.depth > 0).map((one) => ({ address: one.address, x: box.x + one.x, y: box.y + one.y }));
            }, ADDRESSES);
            const out = [];
            for (const why of labels.filter((one) => one.kind === "line")) {
              for (const point of points) if (meets(why, { left: point.x - 9, right: point.x + 9, top: point.y - 9, bottom: point.y + 9 })) out.push(`"${why.text}" over ${point.address}'s point`);
              for (const other of labels.filter((one) => one.kind === "app" || one.kind === "space")) if (meets(why, other)) out.push(`"${why.text}" over ${other.text}`);
            }
            return out;
          };
          /** Where one kind's name stands over another's, or over an app's. */
          const kindsMeeting = (labels) => {
            const kinds = labels.filter((one) => one.kind === "kind");
            const out = [];
            kinds.forEach((one, i) => {
              for (const other of kinds.slice(i + 1)) if (meets(one, other)) out.push(`${one.text} over ${other.text}`);
              for (const app of labels.filter((label) => label.kind === "app")) if (meets(one, app)) out.push(`${one.text} over ${app.text}`);
            });
            return out;
          };
          const covering = [];
          const kindsOver = [];
          let kindsSeen = 0;
          const overlapping = (labels) => {
            const out = [];
            for (const space of labels.filter((one) => one.kind === "space")) for (const app of labels.filter((one) => one.kind === "app")) if (space.left < app.right && app.left < space.right && space.top < app.bottom && app.top < space.bottom) out.push(`${space.text} over ${app.text}`);
            return out;
          };
          /** Points at an app where it stands on the screen; an app off the screen or under a panel is not pointed at (false). */
          const pointAt = async (address) => {
            const at = await page.evaluate((one) => {
              const seen = window.__graverse.project(one);
              const box = document.querySelector(".gv-stage canvas").getBoundingClientRect();
              const x = box.x + seen.x;
              const y = box.y + seen.y;
              return seen.depth > 0 && document.elementFromPoint(x, y)?.tagName === "CANVAS" ? { x, y } : null;
            }, address);
            if (!at) return false;
            await page.mouse.move(at.x, at.y);
            await page.waitForTimeout(250);
            return true;
          };
          if (space) {
            await settle(page);
            // Pointing at each app, from the first view and from everything: it is named with its count, and at most two others by name alone.
            const hovers = [];
            const clashes = [];
            for (const view of ["first", "everything"]) {
              if (view === "everything") {
                await page.keyboard.press("Escape");
                await settle(page);
              }
              clashes.push(...overlapping(await boxes()));
              for (const address of ADDRESSES) {
                if (!(await pointAt(address))) continue;
                const labels = await boxes();
                const apps = labels.filter((one) => one.kind === "app");
                hovers.push({ view, address, apps: apps.map((one) => `${one.text}${one.sub ? ` (${one.sub})` : ""}`) });
                clashes.push(...overlapping(labels));
                hovers.at(-1).ok = apps.length <= 3 && apps.filter((one) => one.sub).every((one) => one.app === address) && apps.some((one) => one.app === address && /record/.test(one.sub));
              }
            }
            await page.mouse.move(2, viewport.height - 2);
            // Every app pointed at from everything, where each stands clear: a hover the claim could not make does not pass it.
            const fromEverything = new Set(hovers.filter((one) => one.view === "everything").map((one) => one.address));
            claim("aHoverNamesTheAppWithItsCountAndAtMostTwoOthersByName", where, { hovers, ok: fromEverything.size === ADDRESSES.length && hovers.every((one) => one.ok) });

            // Every line drawn has a reason, and only the one with a reason is drawn.
            const lines = await page.evaluate(() => window.__graverse.lines());
            claim("everyDrawnLineHasAReasonAndALineWithoutOneIsNotDrawn", where, { lines, ok: lines.length === 1 && lines[0].key === LINE && lines[0].reasons[0] === "Matches in Fixtures link to teams in Roster" });

            // Choosing the fixtures shows its line, both ends marked and named, the reason on it.
            await page.locator("[data-key='app:@club/fixtures']").click();
            await settle(page);
            const showing = await page.evaluate(() => window.__graverse.showing());
            // Its records come, and their kinds are named.
            await page.waitForFunction(() => document.querySelector(".gv-lb[data-label='kind']"), null, { timeout: 10_000 }).catch(() => {});
            const named = await boxes();
            clashes.push(...overlapping(named));
            covering.push(...(await reasonsCovering(named)));
            kindsOver.push(...kindsMeeting(named));
            kindsSeen += named.filter((one) => one.kind === "kind").length;
            // Each end named: by its own label where it is on the screen, or where the line leaves the screen toward it.
            const endsNamed = [
              ["@club/fixtures", "Fixtures"],
              ["@club/roster", "Roster"],
            ].every(([address, name]) => named.some((one) => (one.kind === "app" && one.app === address) || (one.kind === "line" && one.text === `to ${name}`)));
            const said = named.find((one) => one.kind === "line" && !one.text.startsWith("to "))?.text ?? null;
            claim("aShownLineHasItsEndsMarkedAndNamedAndSaysWhy", where, { showing, endsNamed, said, ok: showing.length === 1 && showing[0].key === LINE && showing[0].marked && endsNamed && said === "matches → teams" });
            await shoot(page, `${engine}-${width}-line`);

            // A place to start, pointed at, lights the line between the apps it names.
            await page.keyboard.press("Escape");
            await page.keyboard.press("Escape");
            await settle(page);
            await page.locator(".gv-note", { hasText: "Fixtures and Roster" }).hover();
            await page.waitForTimeout(250);
            const lit = await page.evaluate(() => window.__graverse.showing());
            covering.push(...(await reasonsCovering(await boxes())));
            claim("aPlaceToStartLightsItsLinesWhilePointedAt", where, { lit, ok: lit.length === 1 && lit[0].key === LINE && lit[0].asked && lit[0].marked });
            await page.mouse.move(2, viewport.height - 2);
            claim("aSpaceNameNeverStandsOverAnAppLabel", where, { clashes, ok: clashes.length === 0 });
            claim("aLinesReasonNeverCoversAnAppOrItsLabel", where, { covering, ok: covering.length === 0 });
            claim("theKindsInsideAnAppNeverStandOverEachOther", where, { kindsSeen, kindsOver, ok: kindsSeen > 0 && kindsOver.length === 0 });
          } else {
            const said = { said: "This engine drew no WebGL here: the page is the index alone.", drawn: false, ok: engine !== "chromium" };
            for (const name of [
              "aHoverNamesTheAppWithItsCountAndAtMostTwoOthersByName",
              "everyDrawnLineHasAReasonAndALineWithoutOneIsNotDrawn",
              "aShownLineHasItsEndsMarkedAndNamedAndSaysWhy",
              "aPlaceToStartLightsItsLinesWhilePointedAt",
              "aSpaceNameNeverStandsOverAnAppLabel",
              "aLinesReasonNeverCoversAnAppOrItsLabel",
              "theKindsInsideAnAppNeverStandOverEachOther",
            ])
              claim(name, where, said);
          }

          // From the keyboard, with or without the drawing: the app's connections are listed, and a line chosen says why and offers each app.
          if (width === "desk") {
            await page.keyboard.press("Escape");
            await page.keyboard.press("Escape");
            await takeKeyboardOff(page);
            await tabTo(page, "app:@club/fixtures");
            await page.keyboard.press("Enter");
            await page.waitForSelector("[data-testid=connections]");
            const onLine = await tabTo(page, `line:${LINE}`);
            await page.keyboard.press("Enter");
            await page.waitForSelector("[data-testid=line-reasons]");
            const chosen = await page.evaluate(() => ({
              heading: document.querySelector(".gv-detail h2")?.textContent,
              focused: document.activeElement?.dataset?.key ?? null,
              reasons: [...document.querySelectorAll("[data-testid=line-reasons] li")].map((li) => li.textContent),
              opens: [...document.querySelectorAll("[data-testid=line-open]")].map((a) => ({ text: a.textContent, href: a.getAttribute("href") })),
              crumbs: [...document.querySelectorAll(".gv-crumbs button")].map((b) => b.textContent),
            }));
            claim("aLineChosenFromTheKeyboardSaysWhyAndOffersEachApp", where, {
              onLine,
              ...chosen,
              ok:
                onLine !== null &&
                chosen.heading === "Fixtures and Roster" &&
                chosen.focused === "detail-heading" &&
                chosen.reasons.length === 1 &&
                chosen.reasons[0] === "Matches in Fixtures link to teams in Roster." &&
                chosen.opens.map((one) => one.text).join("|") === "Open Fixtures|Open Roster" &&
                chosen.opens.every((one) => one.href.startsWith("/@club/")),
            });
            await shoot(page, `${engine}-${width}-line-chosen`);
          }
          await page.close();
        }

        /* ---- the universe kept in this browser draws first, then is reconciled with the hub's slow answer */
        {
          const page = await context.newPage();
          page.on("pageerror", (error) => errors.push(`${where} kept: ${error.message}`));
          await page.goto(entry, { waitUntil: "load" });
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.described === "whole", null, { timeout: 30_000 });
          const keptBefore = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("graverse:universe")));
          // The hub, slow (every describe answer held two seconds), and the kitchen gone from it since the last visit.
          let answeredAt = null;
          await page.route("**/universe/describe", async (route) => {
            await new Promise((done) => setTimeout(done, 2000));
            const answered = await route.fetch();
            const whole = await answered.json();
            await route.fulfill({ response: answered, json: { ...whole, apps: whole.apps.filter((one) => one.app.address !== "@home/kitchen") } });
            answeredAt ??= Date.now();
          });
          const began = Date.now();
          await page.reload({ waitUntil: "load" });
          await page.waitForFunction(() => document.querySelectorAll(".gv-listed .gv-row.app").length > 0, null, { timeout: 30_000 });
          const rowsMs = Date.now() - began;
          const first = await page.evaluate(() => ({ from: document.querySelector(".gv")?.dataset.drawnFrom ?? null, rows: document.querySelectorAll(".gv-listed .gv-row.app").length, opening: { rowsAt: window.__opening.rowsAt, canvasAt: window.__opening.canvasAt } }));
          const drewSpace = await page.waitForFunction(() => document.querySelector(".gv")?.dataset.space === "drawn", null, { timeout: 1500 }).then(
            () => true,
            () => false,
          );
          const beforeTheHub = answeredAt === null;
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.described === "whole", null, { timeout: 30_000 });
          // Reconciled: the kitchen, drawn from what was kept, is taken away, from the index and from the drawing, which slid to the new layout rather than being mounted again.
          await settle(page).catch(() => {});
          const after = await page.evaluate(() => ({
            rows: document.querySelectorAll(".gv-listed .gv-row.app").length,
            kitchen: !!document.querySelector("[data-key='app:@home/kitchen']"),
            relayouts: window.__graverse?.relayouts?.() ?? null,
            canvases: document.querySelectorAll(".gv-stage canvas").length,
          }));
          claim("aKeptUniverseIsDrawnFirstThenReconciled", where, {
            keptBefore,
            rowsMs,
            first,
            drewSpace,
            beforeTheHub,
            after,
            ok:
              keptBefore.length === 1 &&
              first.from === "kept" &&
              first.rows === ADDRESSES.length &&
              rowsMs < 1500 &&
              beforeTheHub &&
              (drewSpace || engine !== "chromium") &&
              after.rows === ADDRESSES.length - 1 &&
              !after.kitchen &&
              (!drewSpace || (after.relayouts >= 1 && after.canvases === 1)),
          });
          // The hub as it is again, so what this browser keeps for the pages after is the whole universe.
          await page.unroute("**/universe/describe");
          await page.reload({ waitUntil: "load" });
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.described === "whole", null, { timeout: 30_000 });
          await page.close();
        }

        /* ---- the keyboard alone: an app, then a record */
        if (width === "desk") {
          const { page } = await openHub(context, `${where} keyboard`);
          await takeKeyboardOff(page);
          const onRow = await tabTo(page, "app:@home/kitchen");
          await page.keyboard.press("Enter");
          await page.waitForSelector(".gv-detail:not([hidden]) h2");
          const afterEnter = await focusedKey(page);
          await page.keyboard.press(TAB);
          const onOpen = await focusedKey(page);
          await page.keyboard.press("Enter");
          const app = await landed(page);
          claim("theKeyboardAloneOpensAnApp", where, { onRow, afterEnter, onOpen, app, ok: onRow !== null && afterEnter === "detail-heading" && onOpen === "open" && app.title === "Kitchen" && app.failed === null });

          await page.goto(entry, { waitUntil: "load" });
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.graverse === "ready", null, { timeout: 30_000 });
          await takeKeyboardOff(page);
          await tabTo(page, "app:@club/roster");
          await page.keyboard.press("Enter");
          await page.waitForSelector("[data-key^='record:']", { timeout: 20_000 });
          const onRecord = await tabTo(page, "record:*");
          const label = await page.evaluate(() => document.activeElement?.querySelector(".t")?.textContent ?? null);
          await page.keyboard.press("Enter");
          const record = await landed(page);
          const shows = label ? await page.getByText(label, { exact: false }).first().isVisible().catch(() => false) : false;
          claim("theKeyboardAloneOpensARecord", where, { onRecord, label, record, shows, ok: onRecord !== null && /^\/players\/player-\d+$/.test(record.path) && record.failed === null && shows });
          await page.close();
        }

        /* ---- reduced motion: a choice arrives without a glide */
        if (await (async () => {
          const probe = await context.newPage();
          await probe.goto("about:blank");
          const can = await probe.evaluate(() => !!document.createElement("canvas").getContext("webgl"));
          await probe.close();
          return can;
        })()) {
          const still = await browser.newContext({ viewport, colorScheme: "dark", reducedMotion: "reduce" });
          const { page } = await openHub(still, `${where} reduced`);
          if (await drawn(page)) {
            await settle(page);
            await page.locator("[data-key='app:@home/kitchen']").click();
            const next = await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done({ gliding: window.__graverse.gliding(), at: window.__graverse.project("@home/kitchen"), middle: window.__graverse.middle() })))));
            const centered = Math.hypot(next.at.x - next.middle.x, next.at.y - next.middle.y);
            claim("withReducedMotionAClickArrivesWithoutAGlide", where, { ...next, centered, ok: next.gliding === false && centered <= 2 });
          } else claim("withReducedMotionAClickArrivesWithoutAGlide", where, { said: "WebGL answered, but the page drew nothing.", ok: false });
          await still.close();
        } else claim("withReducedMotionAClickArrivesWithoutAGlide", where, { said: "This engine drew no WebGL here.", drawn: false, ok: engine !== "chromium" });

        /* ---- the switch: every app by its folder and back, from the keyboard, remembered across a reload, no address changed (on a phone, without WebGL) */
        {
          const named = await browser.newContext({ viewport, colorScheme: "dark" });
          if (width === "phone") await named.addInitScript(NO_WEBGL);
          const { page } = await openHub(named, `${where} by folder`);
          const before = registered();
          const shownNames = () =>
            page.evaluate(() => ({
              switched: document.querySelector("[data-testid='by-folder']")?.getAttribute("aria-checked") ?? null,
              rows: Object.fromEntries([...document.querySelectorAll(".gv-listed [data-key^='app:']")].map((row) => [row.dataset.key.slice(4), row.querySelector(".t")?.textContent ?? null])),
              managed: Object.fromEntries([...document.querySelectorAll("[data-testid='managed'] .gv-managed-app")].map((one) => [one.dataset.address, { name: one.querySelector(".gv-managed-name .t")?.textContent ?? null, address: one.querySelector(".gv-managed-name code")?.textContent ?? null }])),
              crumbs: [...document.querySelectorAll(".gv-crumbs button")].map((one) => one.textContent),
              remembered: (() => {
                try {
                  return localStorage.getItem("graverse:names");
                } catch {
                  return "unreadable";
                }
              })(),
            }));
          // From the find box ("/"), the switch is the next stop: a browser that tabs on from the last press never wanders the panel for it.
          const pressSwitch = async () => {
            await takeKeyboardOff(page);
            await page.keyboard.press("/");
            const reached = await tabTo(page, "by-folder", 6);
            await page.keyboard.press("Enter");
            return reached;
          };
          const openManaged = async () => {
            await page.locator("[data-key='manage-toggle']").click();
            await page.waitForSelector("[data-testid='managed'] .gv-managed-app", { timeout: 15_000 });
          };
          const FOLDERS = { "@club/roster": "roster", "@club/fixtures": "fixtures", "@home/kitchen": "kitchen-table" };
          const byFolders = (seen) => ADDRESSES.every((address) => seen.rows[address] === FOLDERS[address] && seen.managed[address]?.name === FOLDERS[address] && seen.managed[address]?.address === address);
          const byNames = (seen) => ADDRESSES.every((address) => seen.rows[address] === NAMES[address] && seen.managed[address]?.name === NAMES[address] && seen.managed[address]?.address === address);
          await openManaged();
          const atFirst = await shownNames();
          const reachedOn = await pressSwitch();
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.names === "folder", null, { timeout: 10_000 });
          const onFolders = await shownNames();
          const keyAfter = await focusedKey(page);
          await shoot(page, `${engine}-${width}-by-folder`);
          // Remembered on this machine: the page opened again still shows folders.
          await page.reload({ waitUntil: "load" });
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.graverse === "ready", null, { timeout: 30_000 });
          await openManaged();
          await page.locator(".gv-listed [data-key='app:@home/kitchen']").click();
          await page.waitForSelector(".gv-detail:not([hidden]) h2", { timeout: 15_000 });
          const reloaded = await shownNames();
          const heading = await page.locator(".gv-detail h2").textContent();
          await page.keyboard.press("Escape");
          await page.keyboard.press("Escape");
          const reachedOff = await pressSwitch();
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.names === "name", null, { timeout: 10_000 });
          const offAgain = await shownNames();
          await page.reload({ waitUntil: "load" });
          await page.waitForFunction(() => document.querySelector(".gv")?.dataset.graverse === "ready", null, { timeout: 30_000 });
          await openManaged();
          const offReloaded = await shownNames();
          const after = registered();
          claim("theSwitchShowsEveryAppByItsFolderAndBackFromTheKeyboardRememberedAfterAReloadAndNoAddressChanges", where, {
            webgl: width === "phone" ? "off" : "on",
            atFirst,
            reachedOn,
            onFolders,
            keyAfter,
            reloaded,
            heading,
            offAgain,
            offReloaded,
            addresses: { before: Object.keys(before), after: Object.keys(after) },
            ok:
              atFirst.switched === "false" &&
              byNames(atFirst) &&
              reachedOn === "by-folder" &&
              onFolders.switched === "true" &&
              byFolders(onFolders) &&
              onFolders.remembered === "folder" &&
              keyAfter === "by-folder" &&
              reloaded.switched === "true" &&
              byFolders(reloaded) &&
              heading === "kitchen-table" &&
              reloaded.crumbs.includes("kitchen-table") &&
              reachedOff === "by-folder" &&
              offAgain.switched === "false" &&
              byNames(offAgain) &&
              offReloaded.switched === "false" &&
              byNames(offReloaded) &&
              offReloaded.remembered === null &&
              JSON.stringify(after) === JSON.stringify(before),
          });
          await named.close();
        }

        /* ---- WebGL off: the index, find and every panel from the keyboard, and three never loaded */
        {
          const flat = await browser.newContext({ viewport, colorScheme: "dark" });
          await flat.addInitScript(NO_WEBGL);
          const { page, requested } = await openHub(flat, `${where} no WebGL`);
          await page.waitForTimeout(500);
          const space = await drawn(page);
          await takeKeyboardOff(page);
          const onRow = await tabTo(page, "app:@club/fixtures");
          await page.keyboard.press("Enter");
          await page.waitForSelector("[data-key^='record:']", { timeout: 20_000 });
          const heading = await focusedKey(page);
          await page.keyboard.press("/");
          await page.keyboard.type(FOUND_IN_EACH);
          await page.waitForFunction(() => document.querySelectorAll("a.gv-hit").length > 0 && !document.querySelector(".gv-count").textContent.includes("so far"), null, { timeout: 20_000 });
          await page.keyboard.press(TAB);
          const hitKey = await tabTo(page, "hit:*");
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          await shoot(page, `${engine}-${width}-flat-find`);
          await page.keyboard.press("Escape");
          await page.keyboard.press("Escape");
          await page.keyboard.press("Escape");
          await shoot(page, `${engine}-${width}-flat`);
          // The person's indicator (Graview HQ feature:f-one-menu-as-drawn): free-standing at the top right, the same indicator every app's bar opens its menu with, over nothing the page draws.
          const indicator = await page.evaluate(() => {
            const one = document.querySelector('[data-testid="person-indicator"]');
            if (!one) return null;
            const box = one.getBoundingClientRect();
            const overlaps = [...document.querySelectorAll(".gv-mark, .gv-crumbs li, .gv-pill:not([hidden]), .gv-find input")].filter((other) => {
              const r = other.getBoundingClientRect();
              return r.width > 0 && r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
            });
            return { symbol: one.querySelector("svg[data-graview-indicator]") !== null, top: Math.round(box.top), fromRight: Math.round(innerWidth - box.right), inALandmark: one.closest("header, nav") !== null, over: overlaps.map((o) => o.className || `${o.tagName.toLowerCase()}${o.id ? `#${o.id}` : ""}`), clearOfTheHead: overlaps.length === 0 };
          });
          claim("thePersonsIndicatorStandsFreeAtTheTopRight", where, { indicator, ok: indicator !== null && indicator.symbol && indicator.top <= 16 && indicator.fromRight <= 24 && indicator.inALandmark && indicator.clearOfTheHead });
          // Drawn as every app's bar draws it (Graview HQ feature:f-indicator-bigger-tile-no-dot): shape B's tile alone, no dot, about 26px tall in a control a tool's size, pressed across 44 by 44 around it.
          const shape = await page.evaluate(indicatorShape, '[data-testid="person-indicator"]');
          claim("thePersonsIndicatorIsTheTileAloneAToolsSizeInAFortyFourPixelControl", where, { shape, ok: isTheTileAlone(shape) });
          const three = await page.evaluate(() => window.__THREE__ ?? null);
          const fetchedSpace = requested.filter((url) => /\/graverse\/space\.js/.test(url));
          await page.keyboard.press("Escape");
          claim("withWebGLOffTheIndexFindAndEveryPanelWorkFromTheKeyboardAndThreeIsNeverLoaded", where, {
            space,
            onRow,
            heading,
            hitKey,
            overflow,
            three,
            fetchedSpace,
            ok: space === false && onRow !== null && heading === "detail-heading" && hitKey !== null && overflow <= 0 && three === null && fetchedSpace.length === 0,
          });
          await flat.close();
        }
        /* ---- apps on this machine: from the keyboard at a desk, by pointer on a phone */
        {
          const how = width === "desk" ? "keyboard" : "pointer";
          const { page } = await openHub(context, `${where} manage`);
          await settle(page).catch(() => {});
          const at = (key) => page.locator(`[data-key="${key}"]`);
          /** Tabs to the control keyed `key`, forward or back, whichever way it lies from where the keyboard is. */
          const keyTo = async (key) => {
            const back = await page.evaluate((wanted) => {
              const target = document.querySelector(`[data-key="${CSS.escape(wanted)}"]`);
              const active = document.activeElement;
              return !!target && !!active && active !== document.body && !!(target.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING);
            }, key);
            for (let i = 0; i < 160; i++) {
              if ((await focusedKey(page)) === key) return key;
              await page.keyboard.press(back ? `Shift+${TAB}` : TAB);
            }
            return null;
          };
          /** Presses the control keyed `key`: tabbed to and Enter, or pointed at. */
          const pressOn = async (key) => {
            if (how === "keyboard") {
              const reached = await keyTo(key);
              if (reached === null) throw new Error(`the keyboard never reached ${key}`);
              await page.keyboard.press("Enter");
            } else await at(key).click();
          };
          /** Writes into the field keyed `key`: tabbed to and typed, or pointed at and filled. */
          const write = async (key, text) => {
            if (how === "keyboard") {
              if ((await keyTo(key)) === null) throw new Error(`the keyboard never reached ${key}`);
              await page.keyboard.press("ControlOrMeta+a");
              await page.keyboard.type(text);
            } else {
              await at(key).click();
              await at(key).fill(text);
            }
          };
          const said = () => page.locator("[data-testid='manage-said']").textContent();
          const waitSaid = (pattern) => page.waitForFunction((source) => new RegExp(source).test(document.querySelector("[data-testid='manage-said']")?.textContent ?? ""), pattern.source, { timeout: 30_000 });
          const lookSays = (pattern) =>
            page.waitForFunction((source) => new RegExp(source).test(document.querySelector("[data-testid='look']")?.textContent ?? ""), pattern.source, { timeout: 15_000 }).catch(async (error) => {
              throw new Error(`${error.message}: the look said ${JSON.stringify(await page.locator("[data-testid='look']").textContent())}, the box held ${JSON.stringify(await at("manage-path").inputValue())}`);
            });
          const indexed = (address) => page.locator(`.gv-listed [data-key="app:${address}"]`).count();

          await takeKeyboardOff(page);
          await pressOn("manage-toggle");
          await page.waitForSelector("[data-testid='managed'] li", { timeout: 15_000 });
          const managedAtFirst = await page.$$eval("[data-testid='managed'] .gv-managed-app", (items) => items.map((one) => one.dataset.address));
          await shoot(page, `${engine}-${width}-manage`);

          /* a folder that declares no address: looked at, its space chosen, added */
          await write("manage-path", NOTES);
          await lookSays(/lands at @more\/notes/);
          const firstLook = await page.locator("[data-testid='look']").textContent();
          await write("manage-space", "home");
          await lookSays(/lands at @home\/notes/);
          const chosenLook = await page.locator("[data-testid='look']").textContent();
          await shoot(page, `${engine}-${width}-manage-look`);
          await pressOn("manage-add");
          await waitSaid(/Registered/);
          const addedSaid = await said();
          await page.waitForSelector('.gv-listed [data-key="app:@home/notes"]', { timeout: 20_000 });
          const afterAdd = registered();
          claim("aFolderIsLookedAtThenAddedAtTheAddressItSaidFromThePage", where, {
            how,
            managedAtFirst,
            firstLook,
            chosenLook,
            addedSaid,
            indexed: await indexed("@home/notes"),
            registered: Object.keys(afterAdd),
            ok: managedAtFirst.length === 3 && /Notes/.test(firstLook ?? "") && /@home\/notes/.test(chosenLook ?? "") && /Registered/.test(addedSaid ?? "") && "@home/notes" in afterAdd && (await indexed("@home/notes")) === 1,
          });

          /* a second checkout: added beside the first, made current, removed */
          await write("manage-path", KITCHEN_2);
          await lookSays(/Another checkout of @home\/kitchen/);
          const besideLook = await page.locator("[data-testid='look']").textContent();
          await pressOn("manage-add");
          await waitSaid(/another checkout/);
          const twoCheckouts = registered()["@home/kitchen"];
          await pressOn(`use:${KITCHEN_2}`);
          await waitSaid(/now the current checkout/);
          const madeCurrent = registered()["@home/kitchen"];
          await pressOn(`remove:${KITCHEN_2}`);
          await waitSaid(/Removed the checkout/);
          const oneAgain = registered()["@home/kitchen"];
          claim("aSecondCheckoutIsAddedMadeCurrentAndRemovedFromThePage", where, {
            how,
            besideLook,
            twoCheckouts,
            madeCurrent,
            oneAgain,
            ok:
              /Another checkout of @home\/kitchen/.test(besideLook ?? "") &&
              twoCheckouts?.length === 2 &&
              madeCurrent?.find((one) => one.path === KITCHEN_2)?.current === true &&
              oneAgain?.length === 1 &&
              oneAgain[0].current === true &&
              oneAgain[0].path === apps["@home/kitchen"],
          });

          /* an app removed: gone from the hub and from the index */
          await pressOn(`remove:${NOTES}`);
          await waitSaid(/Removed @home\/notes/);
          await page.waitForFunction(() => !document.querySelector('.gv-listed [data-key="app:@home/notes"]'), null, { timeout: 20_000 });
          const afterRemove = registered();
          claim("anAppIsRemovedFromThePage", where, { how, said: await said(), registered: Object.keys(afterRemove), ok: !("@home/notes" in afterRemove) && Object.keys(afterRemove).length === 3 && (await indexed("@home/notes")) === 0 });

          /* a scan: what it finds listed, those not registered first, one added with a press */
          await write("scan-roots", `${join(scratch, "apps")}, ${more}`);
          await pressOn("scan-go");
          await page.waitForFunction(() => document.querySelector("[data-testid='manage']")?.dataset.scan === "done", null, { timeout: 60_000 });
          const results = await page.$$eval("[data-testid='found'] > li", (items) => items.map((one) => ({ address: one.dataset.address, registered: one.dataset.registered ?? null, path: one.dataset.path })));
          const scanSaid = await page.locator("[data-testid='scan-progress']").textContent();
          await shoot(page, `${engine}-${width}-scan`);
          const firstRegistered = results.findIndex((one) => one.registered !== null);
          const unregisteredFirst = firstRegistered === -1 || results.slice(firstRegistered).every((one) => one.registered !== null);
          /* a repository and its worktrees: one app, its other checkouts collapsed beside it */
          const kitchenRow = `[data-testid='found'] > li[data-path="${apps["@home/kitchen"]}"]`;
          const alsoAtFirst = await page.evaluate((row) => {
            const details = document.querySelector(`${row} [data-testid='found-also']`);
            // Shown is both: a closed details element keeps its list's box in Chromium and Firefox, and WebKit calls a list in one visible.
            const list = details?.querySelector("ul");
            return details ? { open: details.open, summary: details.querySelector("summary")?.textContent ?? null, listShown: !!list && list.checkVisibility() && list.getBoundingClientRect().height > 0 } : null;
          }, kitchenRow);
          await pressOn(`found-also:${apps["@home/kitchen"]}`);
          await page.waitForFunction((row) => document.querySelector(`${row} [data-testid='found-also']`)?.open === true, kitchenRow, { timeout: 10_000 });
          const alsoOpened = await page.$$eval(`${kitchenRow} [data-testid='found-also'] li`, (items) => items.map((one) => one.textContent ?? ""));
          await shoot(page, `${engine}-${width}-scan-checkouts`);
          claim("aRepoAndItsWorktreesAreOneAppInTheScan", where, {
            how,
            listed: results.map((one) => one.path),
            alsoAtFirst,
            alsoOpened,
            ok:
              results.filter((one) => one.address === "@home/kitchen").length === 1 &&
              !results.some((one) => [KITCHEN_2, KITCHEN_WALK, FIXTURE].includes(one.path)) &&
              alsoAtFirst?.open === false &&
              alsoAtFirst.listShown === false &&
              /Also in 2 other checkouts/.test(alsoAtFirst.summary ?? "") &&
              alsoOpened.length === 2 &&
              alsoOpened.some((one) => one.includes("kitchen-2")) &&
              alsoOpened.some((one) => one.includes("kitchen-walk3") && one.includes("worktree") && one.includes("walk3")),
          });

          await pressOn(`found-add:${NOTES}`);
          await waitSaid(/Registered/);
          await page.waitForFunction((path) => document.querySelector(`[data-testid='found'] li[data-path="${path}"]`)?.dataset.registered !== undefined, NOTES, { timeout: 20_000 });
          await page.waitForSelector('.gv-listed [data-key="app:@more/notes"]', { timeout: 20_000 });
          const scanAdded = registered();
          claim("aScanListsTheAppsOnThisMachineAndAddsOneWithAPress", where, {
            how,
            results: results.map((one) => ({ address: one.address, registered: one.registered })),
            scanSaid,
            unregisteredFirst,
            added: Object.keys(scanAdded),
            ok:
              results.length === 4 &&
              unregisteredFirst &&
              results.filter((one) => one.registered === null).map((one) => one.path).join() === NOTES &&
              results.filter((one) => one.registered !== null).length === 3 &&
              /found 4 Graview apps, and 2 other checkouts of them/.test(scanSaid ?? "") &&
              "@more/notes" in scanAdded,
          });
          // As it was: the notebook removed again.
          await pressOn(`remove:${NOTES}`);
          await waitSaid(/Removed @more\/notes/);

          /* a scan canceled: it stops, and says so */
          await write("scan-roots", WIDE);
          await pressOn("scan-go");
          if (how === "keyboard") {
            // The keyboard is on Cancel the moment the scan starts.
            await page.waitForFunction(() => document.activeElement?.dataset?.key === "scan-cancel", null, { timeout: 10_000 });
            await page.keyboard.press("Enter");
          } else await at("scan-cancel").click();
          await page.waitForFunction(() => document.querySelector("[data-testid='manage']")?.dataset.scan === "done", null, { timeout: 30_000 });
          const canceled = await page.locator("[data-testid='scan-progress']").textContent();
          claim("aScanIsCanceledFromThePage", where, { how, said: canceled, ok: /It was stopped|The scan was stopped/.test(canceled ?? "") });
          await page.close();
        }

        /*
         * ---- A HOST'S GRAVERSE PAGE WEARS THE HOST'S BAR (Graview HQ feature:f-host-pages-wear-the-bar): the bar an
         * app wears in place of the page's own head, with the rest of the page under it; and given none, the page's head.
         */
        {
          const ownPages = await serveHostBar(repoRoot);
          const context = await browser.newContext({ viewport: width === "desk" ? { width: 1280, height: 800 } : PHONE, colorScheme: "light" });
          try {
            const page = await openHostPage(context, ownPages, "/graverse?bar", errors);
            const own = await page.evaluate(() => ({ heads: document.querySelectorAll(".gv-mark, .gv-you, header.gv-top").length, banners: document.querySelectorAll("header").length }));
            await shoot(page, `${engine}-${width}-host-bar`);
            const seen = await readHostBar(page);
            await shoot(page, `${engine}-${width}-host-bar-menu`);
            await page.keyboard.press("Escape");
            const closed = await page.evaluate(() => document.querySelector('[data-testid="app-menu-item"]')?.getClientRects().length ?? 0);
            await page.addScriptTag({ content: AXE });
            const faults = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map((one) => ({ rule: one.id, nodes: one.nodes.map((node) => node.target.join(" ")) })));
            claim("aHostsBarStandsInPlaceOfThePagesHeadAndTheRestOfThePageUnderIt", where, { ...own, ...seen, ok: own.heads === 0 && own.banners === 1 && wearsTheBar(seen, "Graverse") && seen.current === "Graverse" });
            claim("aHostsBarOnTheGraverseHasNoAccessibilityFaultAndEscapeClosesItsMenu", where, { closed, faults, ok: closed === 0 && faults.length === 0 });
            const plain = await openHostPage(context, ownPages, "/graverse", errors);
            const head = await plain.evaluate(() => ({ heading: document.querySelector("header.gv-top h1.gv-mark")?.textContent ?? null, top: Math.round(document.querySelector(".gv-top").getBoundingClientRect().top), indicator: Boolean(document.querySelector('.gv-you [data-testid="person-indicator"]')), bar: document.querySelectorAll('.gv-bar, [data-testid="app-bar"]').length }));
            claim("givenNoBarThePageDrawsTheHeadItDrew", where, { ...head, ok: head.heading === "Graverse" && head.top < 24 && head.indicator && head.bar === 0 });
          } finally {
            await context.close();
            ownPages.stop();
          }
        }

        /* ---- the bare address, opened without the key: what to run, and nothing else */
        if (width === "desk") {
          const bare = await browser.newContext({ viewport, colorScheme: "dark" });
          const page = await bare.newPage();
          const answered = await page.goto(`${hubBase}/`, { waitUntil: "load" });
          const text = await page.evaluate(() => document.body.innerText);
          const html = await page.content();
          claim("theBareAddressWithoutTheKeySaysWhatToRunAndNothingElse", where, {
            status: answered?.status(),
            text,
            ok: answered?.status() === 401 && text.includes("graview hub open") && !html.includes(HUB_KEY) && !/Roster|Fixtures|Kitchen|@club|@home/.test(html),
          });
          await shoot(page, `${engine}-${width}-bare`);
          await bare.close();
        }
        await context.close();
      }
    } finally {
      await browser.close();
    }
  }
  check("noPageThrew", { errors, ok: errors.length === 0 });
  report.passed = Object.values(report.checks).every((one) => one.ok);
} catch (error) {
  report.error = String(error?.stack ?? error);
  report.passed = false;
} finally {
  graview("hub", "stop");
  report.hubLog = existsSync(join(home, "hub", "hub.log")) ? scrub(readFileSync(join(home, "hub", "hub.log"), "utf8")).split("\n").filter(Boolean).slice(-20).map((line) => line.replace(/^\S+ /, "").replaceAll(scratch, "<scratch>")) : [];
  rmSync(scratch, { recursive: true, force: true });
}

const verdict = JSON.stringify(report, null, 2).replaceAll(scratch, "<scratch>").replaceAll(HUB_KEY, "<hub key>").replaceAll(encodeURIComponent(HUB_KEY), "<hub key>").replaceAll(KEY, "<key>");
mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
writeFileSync(resolve(repoRoot, "docs/graverse.json"), `${verdict}\n`);
for (const [name, one] of Object.entries(report.checks)) process.stdout.write(`${one.ok ? "ok  " : "FAIL"} ${name}\n`);
if (report.error) process.stdout.write(`${report.error.replaceAll(scratch, "<scratch>")}\n`);
process.stdout.write("wrote docs/graverse.json\n");
process.exit(report.passed ? 0 : 1);
