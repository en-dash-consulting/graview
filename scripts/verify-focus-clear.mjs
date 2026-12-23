#!/usr/bin/env node
/**
 * WHAT THE KEYBOARD IS ON IS NEVER UNDER THE LEVEL CONTROL
 * (Graview HQ hq:feature:f-focus-clear-of-the-level-bar; WCAG 2.4.11, 2.4.12).
 *
 * The one face's control — Page · Nearby · Map, and the timeline beside it
 * — stands fixed at the window's bottom left over the page. Tab moved to a
 * link near the window's bottom edge, the browser scrolled it just into
 * sight, and the control stood over it. Held here, on a long roadmap, in
 * every engine, at a desk (1280×800) and a phone's width (375×667):
 *
 *   · tabbing forward through a long page, and back, never leaves what the
 *     keyboard is on under the control — on a list the framework draws
 *     (`/features`) and on a record's page a view of the app's own draws
 *     (a worker view that replaces the page, its links in its own shadow);
 *   · at Nearby, where the page is a panel that scrolls itself, the same;
 *   · the page's last link, scrolled to the page's end, stands clear of it;
 *   · the room follows the control wherever it stands: lifted (as the
 *     phone's safe area or a sheet below lifts it), the page keeps clear of
 *     where it now is;
 *   · where the control is not drawn (the routed face alone), nothing is
 *     added: the page's scroll keeps no room at its top or foot.
 *   · through a move to the Map, started by a press on the control or by
 *     the Map's key, the keyboard is never on the page's body, sampled every
 *     frame until it lands on a board (HQ feature:f-keyboard-held-through-a-
 *     level-move: the page goes inert as the move starts, and a comment's
 *     composer fell to nothing for a second and more on a slow device); a
 *     press shows no focus ring on the stop the keyboard waits on.
 *
 *   node scripts/verify-focus-clear.mjs [--engine=chromium|webkit|firefox] [--quick]
 *
 * Writes docs/focus-clear.json.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINES, launchEngine } from "./lib/engine.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { vacant } from "./lib/serve.mjs";
import { takeKeyboardOff } from "./lib/leave.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const asked = process.argv.find((arg) => arg.startsWith("--engine="))?.slice("--engine=".length);
const QUICK = process.argv.includes("--quick") || process.env["GRAVIEW_QUICK"] === "1";
const engines = asked ? [asked] : QUICK ? ["chromium"] : ENGINES;
const ROADMAP = resolve(repoRoot, "scripts/fixtures/growing/roadmap.gdd.json");
const DESK = { width: 1280, height: 800 };
const PHONE = { width: 375, height: 667 };
/** How many presses of Tab a walk takes at most, each way. */
const PRESSES = 70;

const FEATURES = Array.from({ length: 36 }, (_, i) => ({ id: `f${i + 1}`, kind: "feature", name: `Feature number ${i + 1}`, stage: ["idea", "planned", "building", "shipped"][i % 4], area: ["pages", "scene", "core", "cloud"][i % 4], summary: `What feature ${i + 1} would do.` }));
const SEED = { nodes: [...FEATURES, { id: "p1", kind: "person", name: "Ada Brennan" }], edges: [] };

/* A record's whole page, drawn by a view of the app's own: a link to every feature, and a button after every fourth. */
const PAGE_VIEW = {
  manifest: { name: "feature-page", title: "Feature page", attach: "feature", cardinality: "one", replaces: "page", bleed: "full", reads: { kinds: ["feature"] } },
  source: `graview.style("ul{margin:0;padding:0;list-style:none} li{padding:6px 0;font:15px/1.4 system-ui} a{display:block;padding:2px 4px;color:inherit}");
graview.onProps((props) => {
  const all = (props.nodes ?? []).filter((node) => node.kind === "feature");
  graview.render(graview.html\`<h2>\${props.node?.label ?? ""}</h2><ul>\${all.map((node, i) => graview.html\`<li><a href="#" data-record=\${node.id}>\${node.label}</a>\${i % 4 === 3 ? graview.html\` <button type="button">Note \${i + 1}</button>\` : ""}</li>\`)}</ul>\`);
});`,
};

const HOST_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>The roadmap</title>
<style>body{margin:0;background:#f6f6f2;color:#222}</style></head><body><div id="app"></div><script type="module" src="/entry.js"></script></body></html>`;

async function buildHost() {
  const require = createRequire(import.meta.url);
  const esbuild = require("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-focus-clear-"));
  await esbuild.build({
    stdin: {
      contents: `
        import { createElement } from "react";
        import { createRoot } from "react-dom/client";
        import { Store } from "@graview/core";
        import { compileDocumentWithoutCheck } from "@graview/core/document";
        import { createViews } from "@graview/react/provider";
        import { registerDefaultViews } from "@graview/primitives/pages";
        import { registerWorkerView } from "@graview/guest/host/views";
        import { PagesApp } from "@graview/pages";
        import roadmap from ${JSON.stringify(ROADMAP)};
        const compiled = compileDocumentWithoutCheck(roadmap, { today: () => "2026-11-12" });
        if (!compiled.ok) throw new Error(compiled.findings.map((finding) => finding.message).join("; "));
        const app = compiled.app;
        const store = new Store({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], snapshot: ${JSON.stringify(SEED)}, policy: app.policy });
        const params = new URLSearchParams(location.search);
        const seat = { kind: "human", id: "u:owner", roles: ["owner"] };
        let views = registerDefaultViews(app.schema, createViews(app.schema));
        views = registerWorkerView(views, { manifest: ${JSON.stringify(PAGE_VIEW.manifest)}, worker: () => fetch("/code/page").then((answer) => answer.text()).then((source) => ({ source })) });
        createRoot(document.getElementById("app")).render(createElement(PagesApp, { context: { store, app, principal: seat, views, sceneUnderPages: !params.has("routed") } }));`,
      resolveDir: resolve(repoRoot, "packages/pages"),
      loader: "js",
    },
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "browser",
    outdir: out,
    entryNames: "entry",
    define: { "process.env.NODE_ENV": '"production"' },
    jsx: "automatic",
    plugins: [graviewSources(repoRoot)],
    logLevel: "silent",
  });
  writeFileSync(join(out, "index.html"), HOST_PAGE);
  const host = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0]);
    if (path === "/code/page") return response.writeHead(200, { "content-type": "text/javascript" }), response.end(PAGE_VIEW.source);
    const name = path.replace(/^\/+/, "") || "index.html";
    const file = join(out, name);
    const script = name.endsWith(".js");
    if (!file.startsWith(out) || (script && !existsSync(file))) return response.writeHead(404), response.end();
    response.writeHead(200, { "content-type": script ? "text/javascript" : "text/html" });
    response.end(readFileSync(script ? file : join(out, "index.html")));
  });
  await vacant(portFor("focus-clear-host"));
  await new Promise((ready) => host.listen(portFor("focus-clear-host"), ready));
  return { stop: () => (host.close(), rmSync(out, { recursive: true, force: true })) };
}

/* ── in the page ─────────────────────────────────────────────────────── */

/**
 * Where the keyboard is, read through every shadow root, and whether the
 * control stands over any of it: its rectangle against each of the
 * control's parts that is drawn (the levels, and the timeline beside them).
 */
function instrument() {
  const deepActive = () => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el;
  };
  const partsOf = () =>
    [document.querySelector('[data-testid="altitude"] [data-graview-one-face-dock]'), ...document.querySelectorAll('[data-testid="altitude"] [data-graview-past-slot] > *')].flatMap((el) => {
      const r = el?.getBoundingClientRect();
      return r && r.width > 0 && r.height > 0 ? [{ left: r.left, right: r.right, top: r.top, bottom: r.bottom }] : [];
    });
  window.__partsOf = partsOf;
  window.__focusRead = (within) => {
    const el = deepActive();
    if (!el || el === document.body || el === document.documentElement) return { none: true };
    const host = el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : el;
    // What the control and the app's bar hold is theirs; at Nearby, only what the page holds is read.
    if (host.closest('[data-testid="altitude"], [data-graview-one-face-bar], [data-testid="one-place-boards"]')) return { theirs: true };
    if (within && !host.closest(within)) return { theirs: true };
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return { unsized: true };
    const parts = partsOf();
    // A pixel's grace: a ring that touches the control's edge is not under it.
    const under = parts.some((part) => r.left < part.right - 1 && r.right > part.left + 1 && r.top < part.bottom - 1 && r.bottom > part.top + 1);
    // And the app's bar at the window's top, which a step back up could leave the keyboard under.
    const bar = document.querySelector("[data-graview-one-face-bar]")?.getBoundingClientRect();
    const underBar = Boolean(bar && bar.height > 0 && r.top < bar.bottom - 1 && r.bottom > bar.top + 1);
    const words = (el.textContent || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 60);
    return { words, under, underBar, box: { left: Math.round(r.left), top: Math.round(r.top), bottom: Math.round(r.bottom), right: Math.round(r.right) }, parts: under ? parts.map((part) => ({ left: Math.round(part.left), top: Math.round(part.top), right: Math.round(part.right), bottom: Math.round(part.bottom) })) : undefined, innerHeight };
  };
}

const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 60)))));

async function open(browser, size, path) {
  const context = await browser.newContext({ viewport: size, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${path} ${size.width}: ${error.message}`));
  await page.addInitScript(instrument);
  await page.goto(`${at("focus-clear-host")}${path}`);
  await page.waitForSelector("#app a[href]", { timeout: 60_000, state: "attached" });
  await settle(page);
  return { page, context };
}

/** Tab forward from the top of the page, then back: each stop the keyboard makes, and those the control stood over. */
async function walk(page, { within, from } = {}) {
  if (from) await page.evaluate((selector) => document.querySelector(selector)?.focus(), from);
  else {
    await takeKeyboardOff(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.mouse.click(1, Math.round((await page.evaluate(() => innerHeight)) / 2)).catch(() => {});
  }
  const stops = [];
  const under = [];
  const underBar = [];
  for (const [key, way] of [["Tab", "forward"], ["Shift+Tab", "back"]]) {
    for (let i = 0; i < PRESSES; i++) {
      await page.keyboard.press(key);
      await settle(page);
      const read = await page.evaluate((within) => window.__focusRead(within), within ?? null);
      if (read.none || read.theirs || read.unsized) continue;
      stops.push(read.words);
      if (read.under) under.push({ way, ...read });
      if (read.underBar) underBar.push({ way, words: read.words, box: read.box });
    }
  }
  return { stops: stops.length, under, underBar };
}

/** Scrolled to its end, the page's last link stands clear of the control. */
async function lastLinkClear(page, { scroller } = {}) {
  return page.evaluate(async (scroller) => {
    const box = scroller ? document.querySelector(scroller) : document.scrollingElement;
    box.scrollTop = box.scrollHeight;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const all = [];
    const gather = (root) => {
      for (const el of root.querySelectorAll("a[href], button")) all.push(el);
      for (const el of root.querySelectorAll("*")) if (el.shadowRoot) gather(el.shadowRoot);
    };
    gather(scroller ? box : document.querySelector("[data-graview-one-place]") ?? document.body);
    const links = all.filter((el) => {
      const host = el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : el;
      const r = el.getBoundingClientRect();
      return !host.closest('[data-testid="altitude"], [data-graview-one-face-bar], [data-testid="one-place-boards"]') && r.width > 0 && r.height > 0;
    });
    const last = links.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    if (!last) return { ok: false, error: "no link" };
    const r = last.getBoundingClientRect();
    const parts = window.__partsOf();
    const under = parts.some((part) => r.left < part.right - 1 && r.right > part.left + 1 && r.top < part.bottom - 1 && r.bottom > part.top + 1);
    return { ok: !under, words: last.textContent.trim().slice(0, 60), box: { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }, parts };
  }, scroller ?? null);
}

/** Nearby, rested: the page a panel that scrolls itself. */
async function toNearby(page) {
  await takeKeyboardOff(page);
  const stop = page.locator('[data-testid="altitude-stop-1"]');
  if (await stop.count()) await stop.click();
  else await page.keyboard.press("]");
  await page.waitForSelector('[data-graview-one-place="1"][data-graview-in-panel]', { timeout: 20_000 });
  await page.waitForFunction(() => !document.querySelector('[data-testid="altitude"]')?.closest("[data-graview-moving]"), null, { timeout: 5_000 }).catch(() => {});
  await page.waitForTimeout(600);
}

/**
 * Through a move to the Map: where the keyboard is every frame, from the
 * move's start until it rests on a board, and whether the control's stop it
 * waits on is drawn with a ring. `how` is "press" (the pointer on the Map's
 * stop, the keyboard in a field of the page) or "key" (3, the keyboard on a
 * link of the page).
 */
async function throughAMove(browser, size, how) {
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`move ${how} ${size.width}: ${error.message}`));
  try {
    await page.goto(`${at("focus-clear-host")}/features`);
    await page.waitForSelector("[data-graview-one-place] main a[href]", { timeout: 60_000, state: "attached" });
    await page.waitForSelector('[data-testid="altitude-stop-2"]', { timeout: 30_000 });
    await settle(page);
    await page.evaluate((how) => {
      const main = document.querySelector("[data-graview-one-place] main");
      if (how === "press") {
        // A comment's composer, as the rooms harness had it.
        const field = document.createElement("textarea");
        field.setAttribute("aria-label", "A comment");
        main.prepend(field);
        field.focus();
      } else main.querySelector("a[href]").focus();
    }, how);
    const before = await page.evaluate(() => document.activeElement?.tagName.toLowerCase());
    // Every frame from here on, until the keyboard rests on a board (or 20 s).
    await page.evaluate(() => {
      const frames = [];
      window.__moveFrames = frames;
      window.__moveDone = new Promise((done) => {
        const began = performance.now();
        let landed = 0;
        const tick = () => {
          const el = document.activeElement;
          const onBody = !el || el === document.body || el === document.documentElement;
          const inert = Boolean(el?.closest?.("[inert]"));
          const stop = el?.closest?.('[data-testid="altitude"]') ? el : null;
          const ring = stop ? getComputedStyle(stop).outlineStyle !== "none" && parseFloat(getComputedStyle(stop).outlineWidth) > 0 : false;
          const on = onBody ? "body" : el.getAttribute("data-testid") ?? el.getAttribute("data-graview-board") ?? el.tagName.toLowerCase();
          const level = document.querySelector("[data-graview-one-place]")?.getAttribute("data-graview-one-place");
          if (frames.length === 0 || frames.at(-1).on !== on || frames.at(-1).inert !== inert || frames.at(-1).ring !== ring || frames.at(-1).level !== level) frames.push({ at: Math.round(performance.now() - began), on, inert, ring, level });
          else frames.at(-1).frames = (frames.at(-1).frames ?? 1) + 1;
          const onBoard = Boolean(el?.closest?.('[data-testid="one-place-boards"]')) && level === "2";
          landed = onBoard ? landed + 1 : 0;
          if (landed >= 10 || performance.now() - began > 20_000) return done({ landed: landed >= 10, ms: Math.round(performance.now() - began) });
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    });
    if (how === "press") await page.locator('[data-testid="altitude-stop-2"]').click();
    else await page.keyboard.press("3");
    const ended = await page.evaluate(() => window.__moveDone);
    const frames = await page.evaluate(() => window.__moveFrames);
    const lost = frames.filter((frame) => frame.on === "body" || frame.inert);
    const rings = frames.filter((frame) => frame.ring);
    return { before, ended, lost, rings, frames: frames.slice(0, 24) };
  } catch (error) {
    return { error: String(error?.message ?? error) };
  } finally {
    await context.close();
  }
}

const PAGES = {
  derived: { path: "/features", ready: "a[href*='/features/f36']" },
  view: { path: "/features/f1", ready: "[data-worker-view-place='feature-page'] [data-worker-view]" },
};

const report = { at: new Date().toISOString(), engines, checks: {} };
const errors = [];
const seen = { onAPage: [], atNearby: [], lastLink: [], followsTheControl: [], nothingWhereNoControl: [], heldThroughAMove: [], noRingAfterAPress: [] };

const host = await buildHost();
let browser;
try {
  for (const engine of engines) {
    browser = await launchEngine(engine, { headless: true });
    for (const [sizeName, size] of [["desk", DESK], ["phone", PHONE]]) {
      for (const [pageName, place] of Object.entries(PAGES)) {
        const where = { engine, size: `${sizeName} ${size.width}×${size.height}`, page: pageName };
        const { page, context } = await open(browser, size, place.path);
        try {
          await page.waitForSelector(place.ready, { timeout: 30_000, state: "attached" });
          if (pageName === "view") await page.waitForFunction(() => [...document.querySelectorAll("[data-worker-view]")].some((el) => el.shadowRoot?.querySelectorAll("a").length >= 30), null, { timeout: 30_000 });
          await settle(page);
          const read = await walk(page);
          seen.onAPage.push({ where, stops: read.stops, under: read.under, underBar: read.underBar, ok: read.stops >= 30 && read.under.length === 0 });
          const last = await lastLinkClear(page);
          seen.lastLink.push({ where: { ...where, level: "page" }, ...last });
          if (pageName === "derived") {
            // Lifted, as a phone's safe area or a sheet below lifts it: the room follows.
            await page.evaluate(() => (document.documentElement.style.setProperty("--graview-talk-sheet", "48px"), document.documentElement.setAttribute("data-graview-talk-sheet", ""), dispatchEvent(new Event("resize"))));
            await settle(page);
            await page.evaluate(() => window.scrollTo(0, 0));
            const lifted = await walk(page);
            const liftedLast = await lastLinkClear(page);
            seen.followsTheControl.push({ where, stops: lifted.stops, under: lifted.under, last: liftedLast, ok: lifted.stops >= 30 && lifted.under.length === 0 && liftedLast.ok });
            await page.evaluate(() => (document.documentElement.style.removeProperty("--graview-talk-sheet"), document.documentElement.removeAttribute("data-graview-talk-sheet"), dispatchEvent(new Event("resize"))));
            await page.evaluate(() => window.scrollTo(0, 0));
            await toNearby(page);
            const sheet = "[data-graview-one-place]";
            const first = await page.evaluate((sheet) => {
              const el = document.querySelector(`${sheet} a[href]`);
              el?.setAttribute("data-focus-clear-first", "");
              return Boolean(el);
            }, sheet);
            const nearby = first ? await walk(page, { within: sheet, from: "[data-focus-clear-first]" }) : { stops: 0, under: [] };
            const nearbyLast = await lastLinkClear(page, { scroller: sheet });
            seen.atNearby.push({ where, stops: nearby.stops, under: nearby.under, last: nearbyLast, ok: nearby.stops >= 20 && nearby.under.length === 0 && nearbyLast.ok });
          }
        } catch (error) {
          seen.onAPage.push({ where, ok: false, error: String(error?.message ?? error) });
        } finally {
          await context.close();
        }
      }
      // Through a move to the Map, by a press and by the keyboard: never on the body, and a press lights no ring.
      for (const how of ["press", "key"]) {
        const where = { engine, size: `${sizeName} ${size.width}×${size.height}`, how, slow: Number(process.env["GRAVIEW_SLOW"] ?? 0) || undefined };
        const read = await throughAMove(browser, size, how);
        seen.heldThroughAMove.push({ where, ...read, ok: Boolean(!read.error && read.before === { press: "textarea", key: "a" }[how] && read.ended?.landed && read.lost.length === 0) });
        if (how === "press") seen.noRingAfterAPress.push({ where, rings: read.rings, error: read.error, ok: Boolean(!read.error && read.frames?.some((frame) => frame.on === "altitude-stop-2") && read.rings.length === 0) });
      }
      // The routed face alone draws no control: the page's scroll keeps no room at its foot for one.
      const { page, context } = await open(browser, size, "/features?routed");
      try {
        const read = await page.evaluate(() => ({ control: Boolean(document.querySelector('[data-testid="altitude"]')), padding: getComputedStyle(document.documentElement).scrollPaddingBottom, top: getComputedStyle(document.documentElement).scrollPaddingTop, body: getComputedStyle(document.body).scrollPaddingBottom }));
        const none = (value) => value === "auto" || value === "0px";
        seen.nothingWhereNoControl.push({ where: { engine, size: `${sizeName} ${size.width}×${size.height}` }, ...read, ok: !read.control && none(read.padding) && none(read.top) && none(read.body) });
      } finally {
        await context.close();
      }
    }
    await browser.close();
    browser = undefined;
  }
  const every = (list) => list.length > 0 && list.every((one) => one.ok);
  report.checks.tabbingThroughALongPageNeverLeavesTheKeyboardUnderTheLevelControl = { held: seen.onAPage, ok: every(seen.onAPage) };
  // Going back up, the browser brings each stop to the window's top edge: the app's bar stands there.
  const barHeld = seen.onAPage.map((one) => ({ where: one.where, underBar: one.underBar, error: one.error, ok: !one.error && one.stops >= 30 && (one.underBar ?? []).length === 0 }));
  report.checks.tabbingBackUpALongPageNeverLeavesTheKeyboardUnderTheAppsBar = { held: barHeld, ok: every(barHeld) };
  report.checks.atNearbyTabbingThroughThePanelNeverLeavesTheKeyboardUnderTheLevelControl = { held: seen.atNearby, ok: every(seen.atNearby) };
  report.checks.thePagesLastLinkScrollsClearOfTheLevelControl = { held: seen.lastLink, ok: every(seen.lastLink) };
  report.checks.theRoomFollowsTheControlWhereverItStands = { held: seen.followsTheControl, ok: every(seen.followsTheControl) };
  report.checks.whereNoLevelControlIsDrawnNoRoomIsKept = { held: seen.nothingWhereNoControl, ok: every(seen.nothingWhereNoControl) };
  report.checks.throughAMoveToTheMapByAPressOrAKeyTheKeyboardIsNeverOnThePagesBody = { held: seen.heldThroughAMove, ok: every(seen.heldThroughAMove) };
  report.checks.aPressThatMovesToTheMapLightsNoFocusRingOnTheStopTheKeyboardWaitsOn = { held: seen.noRingAfterAPress, ok: every(seen.noRingAfterAPress) };
  report.checks.noPageThrew = { errors, ok: errors.length === 0 };
  report.passed = Object.values(report.checks).every((check) => check.ok);
} catch (error) {
  report.error = String(error?.stack ?? error);
  report.passed = false;
} finally {
  await browser?.close();
  host.stop();
}

writeFileSync(resolve(repoRoot, "docs/focus-clear.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const [name, check] of Object.entries(report.checks)) process.stdout.write(`${check.ok ? "ok  " : "FAIL"} ${name}\n`);
if (report.error) process.stdout.write(`${report.error}\n`);
process.stdout.write("wrote docs/focus-clear.json\n");
process.exit(report.passed ? 0 : 1);
