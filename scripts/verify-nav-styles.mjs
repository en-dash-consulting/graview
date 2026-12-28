#!/usr/bin/env node
/**
 * AN APP SAYS HOW ITS NAV IS DRAWN (Graview HQ feature:f-nav-styles-declared).
 *
 * `pages.nav` is a full-width bar, a pill that ends before the one menu's
 * control, or a side nav — a rail at the page's left listing the app's
 * views in the order `appViews` says them — and the parts it leaves out.
 * On a phone every style draws as the pill, and a side nav's views open as
 * a sheet from it. This mounts a document as a host mounts one (the org
 * app, its eight views) and asks a browser, at a desk's width and a
 * phone's, in the light scheme and the dark:
 *
 *   each style draws as itself on a desk, and as the pill on a phone;
 *   the side nav lists Home and the views in the app's order, marks the one
 *   you are on, keeps the page and the level control clear of it, and is
 *   reached and followed by the keyboard;
 *   a side nav's views open as a sheet from the pill on a phone, and
 *   Escape gives the keyboard back to the control that opened it;
 *   whatever the style, a phone's sheet is one list of the places in the
 *   app's order, with no heading: no Lists, no Pictures;
 *   what the app leaves out is not drawn;
 *   a `set-nav` edit switches the style in place, without a reload;
 *   axe finds nothing in the bar or the rail, in either scheme;
 *   and `graview check` refuses a nav that names a part it does not draw.
 *
 *   node scripts/verify-nav-styles.mjs [--engine=chromium|webkit|firefox] [--quick] [--shots=<dir>] [--serve]
 *
 * Writes docs/nav-styles.json.
 */
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { vacant } from "./lib/serve.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";
import { deadline } from "./lib/deadline.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
const QUICK = process.argv.includes("--quick") || process.env["GRAVIEW_QUICK"] === "1";
const SHOTS = process.argv.find((arg) => arg.startsWith("--shots="))?.slice("--shots=".length);
const VERDICT = resolve(repoRoot, "docs/nav-styles.json");
const DOCUMENT = resolve(repoRoot, "scripts/fixtures/quiet/org.gdd.json");
const SEED = resolve(repoRoot, "scripts/fixtures/quiet/org.seed.json");
const CLI = resolve(repoRoot, "packages/graview/dist/cli.js");
const STYLES = ["bar", "pill", "side"];
const DESK = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const SCHEMES = QUICK ? ["light"] : ["light", "dark"];
const axeSource = readFileSync(resolve(repoRoot, "node_modules/axe-core/axe.min.js"), "utf8");

const report = { at: new Date().toISOString(), engine: ENGINE, document: "scripts/fixtures/quiet/org.gdd.json", checks: {} };
let browser;
let host;
const reach = deadline({
  verdict: VERDICT,
  report,
  cleanup: async () => {
    await browser?.close();
    host?.stop();
  },
});

const HOST_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nav styles</title>
<style>body{margin:0}</style></head>
<body><div id="app"></div><script type="module" src="/entry.js"></script></body></html>`;

/** The host's page: the org document mounted as Cloud mounts an app, its nav as `?nav=` and `?omit=` say, and an edit handed back as a new app. */
async function buildHost() {
  const require = createRequire(import.meta.url);
  const esbuild = require("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-nav-styles-"));
  await esbuild.build({
    stdin: {
      contents: `
        import { mount } from "@graview/embed";
        import { appViews } from "@graview/core";
        import { compileDocumentWithoutCheck, editDocument } from "@graview/core/document";
        import org from ${JSON.stringify(DOCUMENT)};
        import seed from ${JSON.stringify(SEED)};
        const params = new URLSearchParams(location.search);
        const asked = params.get("nav");
        const omit = (params.get("omit") ?? "").split(",").filter(Boolean);
        // With ?company=1, the parts an app may leave out all have something to draw: a room (Talk), a notice (the inbox) and somebody else here (the people).
        const company = params.has("company");
        let declared = company ? { ...org, rooms: { team: { title: "Team" } } } : org;
        const edit = (one) => {
          const edited = editDocument(declared, [one]);
          if (!edited.ok) throw new Error(edited.findings.map((finding) => finding.message).join("; "));
          declared = edited.document;
          return edited.said;
        };
        if (asked || omit.length > 0) edit({ op: "set-nav", ...(asked ? { style: asked } : {}), ...(omit.length > 0 ? { omit } : {}) });
        const compiled = compileDocumentWithoutCheck(declared, { today: () => "2026-12-14" });
        if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
        /* What the side nav must list, from the one list a nav reads, as the bar keys each: a kind's list by its kind, every other view by its id. */
        window.__views = () => appViews(window.__app).filter((view) => view.hidden !== true).map((view) => (view.draws === "list" ? "kind:" + view.of : ":" + view.id));
        window.__app = compiled.app;
        /* An edit an agent makes, handed to the page as a host hands a changed app: the reader stays where they are. */
        window.__setNav = (one) => {
          const said = edit({ op: "set-nav", ...one });
          const next = compileDocumentWithoutCheck(declared, { today: () => "2026-12-14" });
          if (!next.ok) throw new Error(JSON.stringify(next.findings));
          window.__app = next.app;
          window.__handle.setApp(next.app, window.__handle.store);
          return said;
        };
        window.__handle = mount(document.getElementById("app"), {
          app: compiled.app,
          seed,
          face: "pages",
          studio: false,
          routing: "address",
          principal: { kind: "human", id: "u:owner", roles: ["owner"] },
          label: compiled.app.name,
          heading: 1,
          height: "100dvh",
          fonts: false,
          ...(company
            ? {
                notifications: [{ id: "welcome", title: "Welcome to the org", at: "2026-12-14T09:00:00Z" }],
                presence: {
                  here() {},
                  leave() {},
                  onWho(listener) {
                    const ada = { participant: "human:ada:s1", kind: "human", name: "Ada Lovelace", hue: 30, stop: "#", at: new Date().toISOString(), held: "socket" };
                    setTimeout(() => listener([ada]), 50);
                    return () => undefined;
                  },
                },
              }
            : {}),
        });`,
      resolveDir: resolve(repoRoot, "packages/embed"),
      loader: "js",
    },
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "browser",
    outdir: out,
    entryNames: "entry",
    define: { "process.env.NODE_ENV": '"development"' },
    jsx: "automatic",
    plugins: [graviewSources(repoRoot)],
    logLevel: "silent",
  });
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0]);
    const name = path.replace(/^\/+/, "");
    const file = join(out, name);
    if (name.endsWith(".js")) {
      if (!file.startsWith(out) || !existsSync(file)) return (response.writeHead(404), response.end());
      response.writeHead(200, { "content-type": "text/javascript" });
      return response.end(readFileSync(file));
    }
    response.writeHead(200, { "content-type": "text/html" });
    response.end(HOST_PAGE);
  });
  await vacant(portFor("nav-styles-host"));
  await new Promise((ready) => server.listen(portFor("nav-styles-host"), ready));
  return { stop: () => (server.close(), rmSync(out, { recursive: true, force: true })) };
}

const BAR = '[data-testid="app-bar"]';
const RAIL = '[data-testid="app-nav-side"]';

/** The page open with its bar drawn and settled. */
async function open(page, query = "") {
  await page.goto(`${at("nav-styles-host")}/${query}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(`${BAR} [data-testid="app-menu-open"]`, { timeout: 60_000 });
  await page.waitForFunction(() => document.querySelector("[data-graview-one-place] h2") !== null, undefined, { timeout: 60_000 });
  await page.waitForTimeout(500);
}

/** What the bar is, as drawn: its style, its box, the pill's and the menu control's, the rail's and the page's. */
const drawn = (page) =>
  page.evaluate(({ bar, rail }) => {
    const box = (element) => {
      if (!element) return null;
      const r = element.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const header = document.querySelector(bar);
    const row = header?.querySelector(".graview-bar-row");
    const side = document.querySelector(rail);
    // The page: everything it draws, as one box — its leftmost word is where it begins.
    const sheet = document.querySelector("[data-graview-one-place]");
    const drawnOnThePage = sheet ? [...sheet.querySelectorAll("h2, p, a, button, li")].map((one) => one.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0) : [];
    const main = drawnOnThePage.length > 0 ? { getBoundingClientRect: () => ({ left: Math.min(...drawnOnThePage.map((r) => r.left)), right: Math.max(...drawnOnThePage.map((r) => r.right)), top: Math.min(...drawnOnThePage.map((r) => r.top)), bottom: Math.max(...drawnOnThePage.map((r) => r.bottom)), width: 0, height: 0 }) } : null;
    const names = (selector) => [...document.querySelectorAll(`${selector} [data-place-path]`)].map((entry) => (entry.getAttribute("data-testid") ?? "").replace(/^app-place-/, ""));
    const shown = (selector) => {
      const element = document.querySelector(selector);
      return Boolean(element && element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden");
    };
    return {
      style: header?.getAttribute("data-nav") ?? null,
      drawnAs: header?.getAttribute("data-nav-drawn") ?? null,
      header: box(header),
      row: box(row),
      rowRadius: row ? parseFloat(getComputedStyle(row).borderTopLeftRadius) : 0,
      menu: box(header?.querySelector('[data-testid="app-menu-open"]')),
      search: box([...(header?.querySelectorAll('[data-testid="app-find"] input, [data-testid="app-find-open"]') ?? [])].find((one) => one.getClientRects().length > 0)),
      rail: side ? { box: box(side), label: side.getAttribute("aria-label"), names: names(rail), current: (side.querySelector('[aria-current="page"]')?.getAttribute("data-testid") ?? "").replace(/^app-place-/, "") || null } : null,
      main: box(main),
      foot: box(document.querySelector('[data-testid="altitude"] button')),
      window: { width: window.innerWidth, height: window.innerHeight },
      placesOnTheRow: shown(`${bar} .graview-bar-row [data-testid="app-places-open"]`) || shown(`${bar} [data-testid="app-places-standing"]`),
      placeLine: shown('[data-testid="app-place-line"]'),
      viewsInThePill: shown(`${bar} .graview-bar-views [data-testid="app-places-open"]`),
      views: window.__views(),
      keyboardOnBody: document.activeElement === document.body,
      // What a person can press on the bar itself, outside the one menu's card and the side nav's column (Graview HQ feature:f-one-menu-as-drawn).
      onTheBar: [...(header?.querySelectorAll("a, button, input, select, [tabindex]") ?? [])]
        .filter((one) => one.getClientRects().length > 0 && getComputedStyle(one).visibility !== "hidden" && !one.closest('[data-testid="app-menu"], [data-testid="app-places"], [data-testid="app-nav-side"]'))
        .map((one) => one.getAttribute("data-testid") ?? one.tagName.toLowerCase()),
    };
  }, { bar: BAR, rail: RAIL });

/** axe over the bar and what hangs from it, as the a11y pass runs it. */
async function axeOn(page) {
  if (!(await page.evaluate(() => "axe" in window))) await page.addScriptTag({ content: axeSource });
  return page.evaluate(async (bar) => {
    const result = await window.axe.run(document.querySelector(bar), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return result.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).slice(0, 3).join(", ")}`);
  }, BAR);
}

/**
 * Whether the places are Home, then the app's views in the order `appViews`
 * says them: each a list (`kind:<kind>`) or a view (its key ends `:<id>`),
 * none out of order. A view the bar does not offer this seat (a kind with
 * no place, like the app's messages) is passed over; what else the bar
 * offers (Connections, a job) is not one of the views and is passed over too.
 */
const inTheAppsOrder = (keys, views) => {
  if (keys[0] !== "home") return false;
  const at = keys.slice(1).map((key) => views.findIndex((want) => (want.startsWith("kind:") ? key === want : key.startsWith("place:") && key.endsWith(want))));
  const listed = at.filter((index) => index >= 0);
  const others = keys.slice(1).filter((_, index) => at[index] < 0);
  return listed.length >= 2 && listed.every((index, n) => n === 0 || index > listed[n - 1]) && others.every((key) => key === "connections" || key.startsWith("job:"));
};

const isSearch = (id) => id === "nav-find" || id === "find-box" || id === "app-find-open";
/** Whether what can be pressed on the bar is the app (its mark and name, home), its pages, search (its box, or the magnifier it folds to on a narrow bar), Chat beside it (feature:f-chat-beside-the-indicator), and the mark that opens the one menu, the last three in that order: nothing else. */
const barHoldsOnly = (onTheBar) => onTheBar.includes("app-home") && onTheBar.includes("app-menu-open") && onTheBar.filter(isSearch).length === 1 && isSearch(onTheBar.at(-3) ?? "") && onTheBar.at(-2) === "talk-open" && onTheBar.at(-1) === "app-menu-open" && onTheBar.every((id) => isSearch(id) || id === "talk-open" || id === "app-home" || id === "app-menu-open" || id === "app-places-open" || id === "app-places-standing" || id.startsWith("app-place-"));

const shot = async (page, name) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

const check = (name, holds, detail) => {
  report.checks[name] = { ok: Boolean(holds), ...(detail === undefined ? {} : { detail }) };
  process.stdout.write(`${holds ? "ok  " : "FAIL"} ${name}\n`);
};

try {
  host = await buildHost();
  // `--serve`: the host's page alone, to look at each style by hand (`?nav=side&omit=people`).
  if (process.argv.includes("--serve")) {
    reach.done();
    process.stdout.write(`${at("nav-styles-host")}/?nav=side\n`);
    await new Promise(() => undefined);
  }
  browser = await launchEngine(ENGINE, { headless: !process.argv.includes("--headed") });
  const errors = [];

  for (const scheme of SCHEMES) {
    /* ── each style on a desk ─────────────────────────────────────────── */
    for (const style of STYLES) {
      reach(`${style}DrawsAsItselfOnADesk.${scheme}`);
      const context = await browser.newContext({ viewport: DESK, colorScheme: scheme });
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(`${style}/${scheme}: ${error.message}`));
      await open(page, `?nav=${style}&company=1`);
      const at = await drawn(page);
      await shot(page, `${style}-desk-${scheme}`);
      const axe = await axeOn(page);
      const name = `${style}DrawsAsItselfOnADesk.${scheme}`;
      if (style === "bar") {
        check(name, at.drawnAs === "bar" && at.header.width === at.window.width && at.header.height === 48 && at.placesOnTheRow && !at.rail, at);
      } else if (style === "pill") {
        // The row is the pill: rounded, in from the bar's left, and ending before search and the one menu's control, which stand whole at the bar's right end.
        check(name, at.drawnAs === "pill" && at.header.height === 48 && at.rowRadius >= 16 && at.row.left > 0 && at.row.right < at.search.left && at.search.right <= at.menu.left && at.menu.right <= at.window.width && at.placesOnTheRow && !at.rail, at);
      } else {
        const rail = at.rail;
        // Home, then the app's views in the order appViews says them; Connections may follow.
        const inOrder = inTheAppsOrder(rail?.names ?? [], at.views);
        check(name, at.drawnAs === "side" && rail && rail.label?.endsWith("The app’s views") && rail.box.left === 0 && Math.abs(rail.box.top - at.header.top) <= 1 && Math.abs(rail.box.bottom - at.window.height) <= 1 && inOrder && rail.current === "home" && !at.placesOnTheRow, { rail, views: at.views, header: at.header });
        // The page and the level control keep clear of it.
        check(`theSideNavKeepsThePageClearOfIt.${scheme}`, rail && at.main && at.main.left >= rail.box.right + 8 && (!at.foot || at.foot.left >= rail.box.right), { rail: rail?.box, main: at.main, foot: at.foot });
      }
      check(`axeFindsNothingInThe${style[0].toUpperCase()}${style.slice(1)}.${scheme}`, axe.length === 0, axe);
      check(`theBarHoldsOnlyTheAppItsPagesSearchChatAndTheMark.desk.${style}.${scheme}`, barHoldsOnly(at.onTheBar), at.onTheBar);
      await context.close();
    }

    /* ── every style on a phone ───────────────────────────────────────── */
    for (const style of STYLES) {
      reach(`${style}DrawsAsThePillOnAPhone.${scheme}`);
      const context = await browser.newContext({ viewport: PHONE, colorScheme: scheme, hasTouch: true, isMobile: ENGINE !== "firefox" });
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(`${style}/phone/${scheme}: ${error.message}`));
      await open(page, `?nav=${style}&company=1`);
      const at = await drawn(page);
      await shot(page, `${style}-phone-${scheme}`);
      const pill = at.drawnAs === "pill" && at.style === style && at.header.height === 48 && at.row.right < at.search.left && at.search.right <= at.menu.left && at.menu.right <= at.window.width && !at.rail;
      // A phone's pill is as small as the app's name and the place you are on, search and the mark opposite, and nothing else on the bar.
      check(`theBarHoldsOnlyTheAppItsPagesSearchChatAndTheMark.phone.${style}.${scheme}`, barHoldsOnly(at.onTheBar) && at.row.right < at.search.left, { onTheBar: at.onTheBar, row: at.row });
      // A name too long for the pill is cut short on its one line, at 390 and 320, never two lines against the pill's edges (feature:f-after-0-3-8-small-fixes).
      const long = [];
      for (const width of [320, PHONE.width]) {
        await page.setViewportSize({ width, height: PHONE.height });
        long.push(
          await page.evaluate(() => {
            const name = document.querySelector('[data-testid="app-name"]');
            const was = name.textContent;
            name.textContent = "Farm Bureau POM Workshop";
            const box = name.getBoundingClientRect();
            const line = parseFloat(getComputedStyle(name).lineHeight);
            const seen = { width: innerWidth, lines: Math.round(box.height / line), cut: name.scrollWidth > name.clientWidth, shown: Math.round(box.width), across: document.documentElement.scrollWidth };
            name.textContent = was;
            return seen;
          }),
        );
      }
      check(`aLongAppNameStaysOnOneLineInThePill.${style}.${scheme}`, long.every((one) => one.lines === 1 && one.cut && one.shown >= 40 && one.across <= one.width), long);
      // The views open as a sheet from the pill, in the app's order, as wide as the bar; Escape gives the keyboard back.
      const opener = `${BAR} .graview-bar-views [data-testid="app-places-open"]`;
      let sheet = null;
      if (at.viewsInThePill) {
        await page.click(opener);
        await page.waitForSelector('[data-testid="app-places"][data-sheet]:not([hidden])', { timeout: 10_000 });
        await page.waitForTimeout(300);
        sheet = await page.evaluate(() => {
          const pane = document.querySelector('[data-testid="app-places"]');
          const r = pane.getBoundingClientRect();
          const key = (entry) => (entry?.getAttribute("data-testid") ?? "").replace(/^app-place-/, "");
          // What a reader sees in it besides the places themselves: a heading, a group's name (feature:f-nav-one-list-of-places).
          const places = [...pane.querySelectorAll("[data-place-path]")];
          const lists = [...pane.querySelectorAll("ul")].filter((list) => list.querySelector("[data-place-path]"));
          const headings = [...pane.querySelectorAll("p, [role=group]")].filter((one) => !one.closest('[data-place-group="hidden"],[data-place-group="removed"]')).map((one) => one.textContent.trim() || one.getAttribute("aria-label"));
          return { left: Math.round(r.left), right: Math.round(r.right), names: places.map(key), current: key(pane.querySelector('[aria-current="page"]')), lists: lists.length, headings, saysTheSplit: /\b(Lists|Pictures)\b/.test(pane.textContent) };
        });
        await shot(page, `${style}-phone-sheet-${scheme}`);
        await page.keyboard.press("Escape");
        await page.waitForTimeout(300);
        sheet.keyboardBack = await page.evaluate((selector) => document.activeElement === document.querySelector(selector), opener);
      }
      const inOrder = sheet && inTheAppsOrder(sheet.names, at.views);
      // Whatever the style, the sheet is one column of the places in the app's order, with no heading: no Lists, no Pictures.
      check(`theSheetIsOneListInTheAppsOrder.${style}.${scheme}`, inOrder && sheet.lists === 1 && sheet.headings.length === 0 && !sheet.saysTheSplit, { sheet, views: at.views });
      if (style !== "side") {
        check(`${style}DrawsAsThePillOnAPhone.${scheme}`, pill && !at.placeLine && at.viewsInThePill, at);
      } else {
        check(`sideDrawsAsThePillOnAPhoneItsViewsASheet.${scheme}`, pill && !at.placeLine && at.viewsInThePill && inOrder && sheet.left >= 0 && sheet.right <= at.window.width && sheet.current === "home" && sheet.keyboardBack, { at, sheet });
      }
      const axe = await axeOn(page);
      check(`axeFindsNothingInThePillOnAPhone.${style}.${scheme}`, axe.length === 0, axe);
      await context.close();
    }
  }

  /* ── the keyboard on the rail ───────────────────────────────────────── */
  reach("theSideNavIsReachedAndFollowedByTheKeyboardAndMarksWhereYouAre");
  {
    const context = await browser.newContext({ viewport: DESK });
    const page = await context.newPage();
    await open(page, "?nav=side");
    const rail = (await drawn(page)).rail;
    // The second view the rail lists, by its key and its words.
    const target = rail?.names[2];
    let on = null;
    for (let presses = 0; presses < 40; presses += 1) {
      await page.keyboard.press("Tab");
      on = await page.evaluate((selector) => (document.activeElement?.closest(selector) ? (document.activeElement.getAttribute("data-testid") ?? "").replace(/^app-place-/, "") : null), RAIL);
      if (on === target) break;
    }
    const was = new URL(page.url()).pathname;
    if (on === target) {
      await page.keyboard.press("Enter");
      await page.waitForFunction((before) => location.pathname !== before, was, { timeout: 10_000 }).catch(() => undefined);
      await page.waitForTimeout(600);
    }
    const after = await drawn(page);
    check("theSideNavIsReachedAndFollowedByTheKeyboardAndMarksWhereYouAre", on === target && new URL(page.url()).pathname !== was && after.rail?.current === target && !after.keyboardOnBody, { target, on, path: new URL(page.url()).pathname, current: after.rail?.current });
    await context.close();
  }

  /* ── what the app leaves out ────────────────────────────────────────── */
  reach("whatTheAppLeavesOutIsNotDrawn");
  {
    const context = await browser.newContext({ viewport: DESK });
    const page = await context.newPage();
    const parts = async (on) => {
      await on.waitForTimeout(1200);
      return on.evaluate((bar) => ({ inbox: Boolean(document.querySelector(`${bar} [data-testid="inbox-button"]`)), talk: Boolean(document.querySelector(`${bar} [data-testid="talk-open"]`)), people: Boolean(document.querySelector(`${bar} [data-testid="here"]`)), menu: Boolean(document.querySelector(`${bar} [data-testid="app-menu-open"]`)) }), BAR);
    };
    await open(page, "?nav=pill&omit=places,inbox,talk,people&company=1");
    const at = await drawn(page);
    const left = await parts(page);
    // The same page with nothing left out draws every one of them: the omission is what took them away.
    const plain = await browser.newContext({ viewport: DESK });
    const before = await plain.newPage();
    await open(before, "?nav=pill&company=1");
    const whole = { ...(await parts(before)), places: (await drawn(before)).placesOnTheRow };
    check("whatTheAppLeavesOutIsNotDrawn", whole.inbox && whole.talk && whole.people && whole.places && !at.placesOnTheRow && !left.inbox && !left.talk && !left.people && left.menu && at.drawnAs === "pill", { left: { ...left, places: at.placesOnTheRow }, unsaid: whole });
    await plain.close();
    await context.close();
  }

  /* ── an edit switches it, in place ──────────────────────────────────── */
  reach("anEditSwitchesTheNavInPlace");
  {
    const context = await browser.newContext({ viewport: DESK });
    const page = await context.newPage();
    await open(page);
    await page.evaluate(() => (window.__notReloaded = true));
    const steps = [];
    for (const [edit, want] of [
      [{ style: "side" }, "side"],
      [{ style: "pill", omit: ["people"] }, "pill"],
      [{ style: null, omit: null }, "bar"],
    ]) {
      const said = await page.evaluate((one) => window.__setNav(one), edit);
      await page.waitForFunction((style) => document.querySelector('[data-testid="app-bar"]')?.getAttribute("data-nav-drawn") === style, want, { timeout: 10_000 }).catch(() => undefined);
      await page.waitForTimeout(400);
      const at = await drawn(page);
      steps.push({ edit, said, drawnAs: at.drawnAs, rail: Boolean(at.rail) });
    }
    const kept = await page.evaluate(() => window.__notReloaded === true);
    check("anEditSwitchesTheNavInPlace", kept && steps.map((one) => `${one.drawnAs}:${one.rail}`).join(",") === "side:true,pill:false,bar:false" && steps[0].said.some((line) => line.startsWith("The nav is drawn as a side nav")), { steps, kept });
    await context.close();
  }

  /* ── graview check refuses what the nav does not draw ───────────────── */
  reach("graviewCheckRefusesANavThatNamesWhatItDoesNotDraw");
  {
    const scratch = mkdtempSync(join(tmpdir(), "graview-nav-check-"));
    const document = JSON.parse(readFileSync(DOCUMENT, "utf8"));
    const checked = (nav) => {
      const file = join(scratch, "org.gdd.json");
      writeFileSync(file, JSON.stringify({ ...document, pages: { ...(document.pages ?? {}), nav } }));
      const run = spawnSync(process.execPath, [CLI, "check", file], { cwd: repoRoot, encoding: "utf8" });
      return { status: run.status, said: `${run.stdout}${run.stderr}` };
    };
    const good = checked({ style: "side", omit: ["people"] });
    const omit = checked({ style: "pill", omit: ["sidebar"] });
    const style = checked({ style: "floating" });
    rmSync(scratch, { recursive: true, force: true });
    const refused = (run, path) => run.said.split("\n").find((line) => line.startsWith(`✗ ${path}:`)) ?? null;
    check("graviewCheckRefusesANavThatNamesWhatItDoesNotDraw", good.status === 0 && omit.status !== 0 && refused(omit, "pages.nav.omit.0")?.includes('"sidebar"') && style.status !== 0 && refused(style, "pages.nav.style")?.includes('"floating"'), { good: good.status, omit: { status: omit.status, said: refused(omit, "pages.nav.omit.0") }, style: { status: style.status, said: refused(style, "pages.nav.style") } });
  }

  check("noPageErrors", errors.length === 0, errors);
  reach.done();
} catch (error) {
  reach.done();
  if (!report.checks[reach.at()]) report.checks[reach.at()] = { ok: false, stopped: String(error) };
  report.stoppedAt = reach.at();
  report.error = String(error?.stack ?? error);
  process.stderr.write(`${report.error}\n`);
} finally {
  await browser?.close();
  host?.stop();
}

const failed = Object.entries(report.checks).filter(([, one]) => !one.ok).map(([name]) => name);
report.passed = !report.error && failed.length === 0;
writeFileSync(VERDICT, `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(report.passed ? `verify-nav-styles: every claim holds (${Object.keys(report.checks).length})\n` : `verify-nav-styles: ${failed.join(", ") || report.error}\n`);
process.exit(report.passed ? 0 : 1);
