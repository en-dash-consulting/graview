#!/usr/bin/env node
/**
 * THE GRAVERSE PAGE, AS A PERSON USES IT (FR-245).
 *
 * Three apps in two spaces (scripts/lib/graverse-fixtures.mjs) registered
 * with a hub under a GRAVIEW_HOME of its own, the hub started by the built
 * command line on its `ports.mjs` port, and its page opened at the address
 * it printed. Then, in each engine, at a desk and on a phone:
 *
 *   at rest only one label per space shows;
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
 *   and nothing on any page threw.
 *
 *   node scripts/verify-graverse.mjs [--engine=chromium|webkit|firefox] [--quick]
 *
 * `--quick` is Chromium alone. GRAVERSE_SHOTS=<folder> also photographs
 * the page at rest, finding, with an app chosen and with WebGL off, at
 * 1440 and 390 wide. Writes docs/graverse.json.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ENGINES, launchEngine } from "./lib/engine.mjs";
import { FOUND_IN_EACH, HIDDEN, writeGraverseApps } from "./lib/graverse-fixtures.mjs";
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
const SPACES = ["club", "home"];
// The roster is a parent's: their sight keeps the phone numbers from them.
graview("hub", "add", apps["@club/roster"], "--roles", "parent");
graview("hub", "add", apps["@club/fixtures"]);
graview("hub", "add", apps["@home/kitchen"]);

const hubBase = `http://127.0.0.1:${portFor("graverse")}`;
await vacant(portFor("graverse"));
const started = graview("hub", "start", "--port", String(portFor("graverse")));
if (started.code !== 0) {
  process.stderr.write(`verify-graverse: the hub did not start:\n${scrub(started.said)}\n`);
  process.exit(1);
}
const entry = `${hubBase}/?${HUB_KEY_PARAM}=${encodeURIComponent(HUB_KEY)}`;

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

        /* ---- at rest */
        {
          const { page, responses } = await openHub(context, where);
          const space = await drawn(page);
          await settle(page);
          if (space) {
            const labels = await visibleLabels(page);
            const perSpace = Object.fromEntries(SPACES.map((name) => [name, labels.filter((one) => one.kind === "space" && one.space === name).length]));
            claim("atRestOnlyOneLabelPerSpaceShows", where, { labels, ok: labels.every((one) => one.kind === "space") && SPACES.every((name) => perSpace[name] === 1) });
          } else claim("atRestOnlyOneLabelPerSpaceShows", where, { said: "This engine drew no WebGL here: the page is the index alone, with no labels to count.", drawn: false, ok: engine !== "chromium" });
          await shoot(page, `${engine}-${width}-rest`);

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
              await page.mouse.move(press.x, press.y);
              await page.mouse.down();
              for (let i = 1; i <= 8; i++) await page.mouse.move(press.x + (i * 80) / 8, press.y + (i * 40) / 8);
              await page.mouse.up();
              await page.waitForTimeout(100);
              const to = await page.evaluate(() => window.__graverse.project("@home/kitchen"));
              const moved = { x: to.x - from.x, y: to.y - from.y };
              claim("aDragMovesTheGrabbedAppAsFarAsThePointer", where, { moved, ok: Math.abs(moved.x - 80) <= 2 && Math.abs(moved.y - 40) <= 2 });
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

        /* ---- the keyboard alone: an app, then a record */
        if (width === "desk") {
          const { page } = await openHub(context, `${where} keyboard`);
          await page.evaluate(() => document.activeElement?.blur());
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
          await page.evaluate(() => document.activeElement?.blur());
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

        /* ---- WebGL off: the index, find and every panel from the keyboard, and three never loaded */
        {
          const flat = await browser.newContext({ viewport, colorScheme: "dark" });
          await flat.addInitScript(NO_WEBGL);
          const { page, requested } = await openHub(flat, `${where} no WebGL`);
          await page.waitForTimeout(500);
          const space = await drawn(page);
          await page.evaluate(() => document.activeElement?.blur());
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
