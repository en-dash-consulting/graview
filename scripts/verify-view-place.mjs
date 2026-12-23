#!/usr/bin/env node
/**
 * A WORKER VIEW KEEPS ITS OWN PLACE IN THE ADDRESS, IN A BROWSER
 * (`graview.here`, `props.here`).
 *
 * A home drawn by a worker view has two tabs, opens a feature under its
 * list and searches. It keeps all of that in one string of its own, which
 * the routed face keeps in the address. Held here with a person's own
 * presses and the browser's own Back, Forward and reload, in three engines,
 * under both ways the face keeps an address: the route in the fragment, as
 * an app shipped as one file has it (`PagesApp`'s `hash`, served as one
 * page that answers no path, on the face `PagesApp` draws when it is handed
 * views and told nothing else), and the address bar, on the routed face
 * alone.
 *
 *   · opened, the view is handed no place, and the address and the history
 *     are as they were;
 *   · a tab and an opened feature are each a new entry, and Back and
 *     Forward hand the view the place that entry stood for, in the same
 *     document and the same worker;
 *   · what is typed is written in place: no entry is added, and the field
 *     keeps its words and the keyboard;
 *   · a reload, and the address opened in a window that never saw the app,
 *     open on the same tab, feature and search;
 *   · a jump within the view (`<a href="#foot">`) scrolls, and adds no
 *     entry and leaves the address alone;
 *   · a hundred and thirty letters typed as fast as a keyboard sends them
 *     (more writes than Safari allows a page in half a minute, were each
 *     one written) are all kept, in the field, in what the view is handed
 *     and, a moment later, in the address, and trip no limit a browser puts
 *     on a page's history: nothing throws and the page is not loaded again;
 *   · left for another site a moment after typing, or by a link of the
 *     app's own, and gone Back to, the view opens on every letter: what
 *     waited its turn was written first;
 *   · three new entries asked for on one press are one entry: a new entry
 *     follows something a person did;
 *   · a string somebody typed into the address that is longer than a
 *     place may be is handed to the view as none;
 *   · where the route is in the fragment, the server is asked for the one
 *     page and its scripts, and never for a place;
 *   · on an app with no records, the home's view draws all the same, and
 *     the derived home's "Nothing here yet." is not drawn in its place: the
 *     view says its own empty state (Graview HQ
 *     feature:f-home-view-draws-on-an-empty-app).
 *
 *   node scripts/verify-view-place.mjs [--engine=chromium|webkit|firefox] [--quick]
 *
 * Writes docs/view-place.json.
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

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const asked = process.argv.find((arg) => arg.startsWith("--engine="))?.slice("--engine=".length);
const QUICK = process.argv.includes("--quick") || process.env["GRAVIEW_QUICK"] === "1";
const engines = asked ? [asked] : QUICK ? ["chromium"] : ENGINES;
const ROADMAP = resolve(repoRoot, "scripts/fixtures/growing/roadmap.gdd.json");
const SLOW = Math.max(1, Number(process.env["GRAVIEW_SLOW"] ?? 1));

const SEED = {
  nodes: ["Printable boards", "Shared drafts", "Weekly digest", "Offline pages"].map((name, i) => ({ id: `f${i + 1}`, kind: "feature", name, stage: ["idea", "planned", "building", "shipped"][i], area: ["pages", "scene", "core", "cloud"][i], summary: `What ${name} is.` })),
  edges: [],
};

/* The home: it draws from `props.here` alone, and says what it was handed in `#said`. */
const MANIFEST = { name: "front", title: "The front", attach: "home", cardinality: "many", reads: { kinds: ["feature"] } };
const SOURCE = `graview.style("#tall{height:1600px} #after{height:1200px} [role=tab]{padding:8px 12px} [role=tab][aria-selected=true]{font-weight:700} li{padding:4px 0} #q{width:30em}");
const read = (here) => {
  const [tab = "", open = "", q = ""] = (here ?? "").split("|");
  return { tab: tab === "features" ? "features" : "overview", open, q };
};
const write = (at) => {
  const said = [at.tab, at.open, at.q].join("|").replace(/\\|+$/, "");
  return said === "overview" ? null : said;
};
const at = () => read(graview.props.here);
graview.on("click", "[role=tab]", (event) => graview.here(write({ tab: event.element.id, open: "", q: "" })));
graview.on("click", "[data-open]", (event) => graview.here(write({ ...at(), open: event.element.getAttribute("data-open") })));
graview.on("input", "#q", (event) => graview.here(write({ ...at(), q: event.value ?? "" }), { replace: true }));
graview.on("click", "#thrice", () => ["f1", "f3", "f4"].forEach((open) => graview.here(write({ tab: "features", open, q: "" }))));
graview.onProps((props) => {
  const { tab, open, q } = read(props.here);
  const rows = tab === "features" ? props.nodes.filter((node) => node.kind === "feature" && node.label.toLowerCase().includes(q.toLowerCase())) : [];
  const shown = props.nodes.find((node) => node.id === open);
  graview.render(graview.html\`<h2 id="lead">Home drawn</h2>
    <p id="said">\${props.here ?? "(none)"}</p>
    <div role="tablist" aria-label="What to show">
      <button role="tab" id="overview" aria-selected="\${tab === "overview" ? "true" : "false"}">Overview</button>
      <button role="tab" id="features" aria-selected="\${tab === "features" ? "true" : "false"}">Features</button>
    </div>
    <p><a id="jump" href="#foot">To the foot</a> <a id="away" data-record="f1">Its own page</a> <button id="thrice">Three at once</button></p>
    <label>Search <input id="q" type="search" value="\${q}"></label>
    <p id="shown">\${shown ? "Open: " + shown.label : "Nothing open"}</p>
    <ul>\${rows.map((node) => graview.html\`<li data-key="\${node.id}"><button data-open="\${node.id}">\${node.label}</button></li>\`)}</ul>
    <div id="tall"></div>
    <section id="foot"><h3>The foot</h3></section>
    <div id="after"></div>\`);
});`;

const HOST_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The roadmap</title>
<style>body{margin:0;background:#f6f6f2;color:#222}</style></head><body><div id="app"></div><script type="module" src="/entry.js"></script></body></html>`;

/** The one page an app shipped as one file is: the only page the server has when the route is in the fragment. */
const ONE_FILE = "/app.html";
/** The same one file, over an app with no records yet. */
const EMPTY_FILE = "/empty.html";

async function buildHost() {
  const require = createRequire(import.meta.url);
  const esbuild = require("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-view-place-"));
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
        const empty = location.pathname === ${JSON.stringify(EMPTY_FILE)};
        const store = new Store({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], snapshot: empty ? { nodes: [], edges: [] } : ${JSON.stringify(SEED)}, policy: app.policy });
        const seat = { kind: "human", id: "u:owner", roles: ["owner"] };
        const views = registerWorkerView(registerDefaultViews(app.schema, createViews(app.schema)), { manifest: ${JSON.stringify(MANIFEST)}, worker: { source: ${JSON.stringify(SOURCE)} } });
        /* The route in the fragment where the page is the one file, on the face PagesApp draws when it is told nothing else (the one face); in the address bar elsewhere, on the routed face alone. */
        const hash = location.pathname === ${JSON.stringify(ONE_FILE)} || empty;
        createRoot(document.getElementById("app")).render(createElement(PagesApp, { context: { store, app, principal: seat, views, ...(hash ? {} : { sceneUnderPages: false }) }, ...(hash ? { hash: true } : {}) }));`,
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
  /* Every page the server was asked for, by the path it was asked at. */
  const pages = [];
  const host = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0]);
    const name = path.replace(/^\/+/, "") || "index.html";
    const file = join(out, name);
    const script = name.endsWith(".js");
    if (!file.startsWith(out) || (script && !existsSync(file))) return response.writeHead(404), response.end();
    /* The icon a browser asks for on its own (Firefox does) is no page. */
    if (!script && path !== "/favicon.ico") pages.push(request.url ?? "/");
    response.writeHead(200, { "content-type": script ? "text/javascript" : "text/html", "cache-control": "no-store" });
    response.end(script ? readFileSync(file) : HOST_PAGE);
  });
  await vacant(portFor("view-place-host"));
  await new Promise((ready) => host.listen(portFor("view-place-host"), ready));
  return { pages, stop: () => (host.close(), rmSync(out, { recursive: true, force: true })) };
}

/* ── in the page ─────────────────────────────────────────────────────── */

/* Every worker this document starts, counted: one view through all of it is one worker. */
function instrument() {
  const Real = window.Worker;
  window.__workers = 0;
  window.Worker = class extends Real {
    constructor(...given) {
      super(...given);
      window.__workers += 1;
    }
  };
  /* This document, by a mark a reload would lose. */
  window.__document = Math.random();
}

const ROUTINGS = [
  { routing: "fragment", start: ONE_FILE, here: (href) => new URLSearchParams((new URL(href).hash.split("?")[1] ?? "")).get("view.here") },
  { routing: "address bar", start: "/", here: (href) => new URL(href).searchParams.get("view.here") },
];

const report = { at: new Date().toISOString(), engines, slow: SLOW, checks: {} };
const errors = [];
const seen = {
  openedTheViewIsHandedNoPlaceAndTheAddressAndHistoryAreAsTheyWere: [],
  aTabAndAnOpenedRecordAreEachANewEntry: [],
  backAndForwardHandTheViewThePlaceEachEntryStoodFor: [],
  theViewIsOneWorkerInOneDocumentThroughAllOfIt: [],
  whatIsTypedIsWrittenInPlaceAndTheFieldKeepsItsWordsAndTheKeyboard: [],
  aReloadOpensOnTheSamePlace: [],
  theAddressOpenedInAWindowThatNeverSawTheAppOpensOnTheSamePlace: [],
  aJumpWithinTheViewScrollsAndAddsNoEntry: [],
  aHundredAndThirtyLettersTypedFastAreAllKeptAndTripNoLimitOnAPagesHistory: [],
  leftForAnotherSiteAMomentAfterTypingBackFindsEveryLetter: [],
  leftByALinkAMomentAfterTypingBackFindsEveryLetter: [],
  threeEntriesAskedForOnOnePressAreOne: [],
  aStringInTheAddressLongerThanAPlaceMayBeIsHandedAsNone: [],
  whereTheRouteIsInTheFragmentTheServerIsAskedForNoPlace: [],
  aHomeViewDrawsOnAnAppWithNoRecords: [],
};

const root = `document.querySelector('[data-worker-view]')?.shadowRoot`;
const inView = (page, body) => page.evaluate(`(() => { const root = ${root}; return (${body}); })()`);
/* What the view was last handed, as it drew it; waited for, since a push is drawn a frame or so after it is asked. */
const said = (page) => inView(page, "root?.querySelector('#said')?.textContent ?? null");
const shows = async (page, want) => {
  try {
    await page.waitForFunction(`${root}?.querySelector('#said')?.textContent === ${JSON.stringify(want)}`, undefined, { timeout: 5000 * SLOW });
  } catch {
    /* Said by the claim that reads it. */
  }
  return said(page);
};
/*
 * The one face arrives a moment after its page first draws, and the keyboard lands where it puts it: a person typing in
 * that moment loses the field (found here, reported, and not this harness's claim). So after a load, typing waits for it.
 */
const landed = (page, routing) => (routing === "fragment" ? page.waitForFunction(() => document.activeElement !== null && document.activeElement !== document.body, undefined, { timeout: 3000 * SLOW }).catch(() => {}) : undefined);
const state = (page) => page.evaluate(() => ({ href: location.href, entries: history.length, workers: window.__workers, document: window.__document }));
const opened = async (context, url) => {
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${url}: ${error.message}`));
  await page.addInitScript(instrument);
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(`${root}?.querySelector('#lead') != null`, undefined, { timeout: 20000 * SLOW });
  return page;
};

const host = await buildHost();
let browser;
try {
  for (const engine of engines) {
    browser = await launchEngine(engine, { headless: true });
    for (const { routing, start, here } of ROUTINGS) {
      const held = (name, what) => seen[name].push({ engine, routing, ...what });
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const asked = host.pages.length;
      const page = await opened(context, `${at("view-place-host")}${start}`);
      const tab = (id) => page.locator(`[data-worker-view] #${id}`).click();

      /* Opened: no place, and nothing written. */
      const first = await state(page);
      await page.waitForTimeout(300);
      const still = await state(page);
      held("openedTheViewIsHandedNoPlaceAndTheAddressAndHistoryAreAsTheyWere", { said: await said(page), href: still.href, entries: [first.entries, still.entries], ok: (await said(page)) === "(none)" && here(still.href) === null && still.href === first.href && still.entries === first.entries });

      /* A tab, then a feature opened in it: an entry each. */
      await tab("features");
      const onTab = await shows(page, "features");
      const afterTab = await state(page);
      await page.locator('[data-worker-view] [data-open="f2"]').click();
      const onOpen = await shows(page, "features|f2");
      const afterOpen = await state(page);
      held("aTabAndAnOpenedRecordAreEachANewEntry", {
        said: [onTab, onOpen],
        addresses: [here(afterTab.href), here(afterOpen.href)],
        entries: [first.entries, afterTab.entries, afterOpen.entries],
        shown: await inView(page, "root.querySelector('#shown').textContent"),
        ok: onTab === "features" && onOpen === "features|f2" && here(afterTab.href) === "features" && here(afterOpen.href) === "features|f2" && afterTab.entries === first.entries + 1 && afterOpen.entries === first.entries + 2 && (await inView(page, "root.querySelector('#shown').textContent")) === "Open: Shared drafts",
      });

      /* The browser's own Back and Forward. */
      await page.goBack();
      const back1 = [await shows(page, "features"), here((await state(page)).href), await inView(page, "root.querySelector('#features').getAttribute('aria-selected')")];
      await page.goBack();
      const back2 = [await shows(page, "(none)"), here((await state(page)).href), await inView(page, "root.querySelector('#overview').getAttribute('aria-selected')")];
      await page.goForward();
      const forward1 = [await shows(page, "features"), here((await state(page)).href)];
      await page.goForward();
      const forward2 = [await shows(page, "features|f2"), here((await state(page)).href)];
      held("backAndForwardHandTheViewThePlaceEachEntryStoodFor", {
        back: [back1, back2],
        forward: [forward1, forward2],
        ok: back1.join() === "features,features,true" && back2[0] === "(none)" && back2[1] === null && back2[2] === "true" && forward1.join() === "features,features" && forward2.join() === "features|f2,features|f2",
      });
      const through = await state(page);
      held("theViewIsOneWorkerInOneDocumentThroughAllOfIt", { workers: through.workers, sameDocument: through.document === first.document, ok: through.workers === 1 && through.document === first.document });

      /* Typed: in place. A person's keys, a few a second. */
      await page.locator("[data-worker-view] #q").click();
      const beforeTyping = await state(page);
      await page.keyboard.type("draft", { delay: 60 });
      const typedSaid = await shows(page, "features|f2|draft");
      await page.waitForFunction((want) => new URL(location.href).href.includes(want), "draft", { timeout: 5000 * SLOW }).catch(() => {});
      const afterTyping = await state(page);
      const field = await inView(page, "{ value: root.querySelector('#q').value, keyboard: root.activeElement?.id ?? null, rows: [...root.querySelectorAll('li')].map((one) => one.textContent) }");
      held("whatIsTypedIsWrittenInPlaceAndTheFieldKeepsItsWordsAndTheKeyboard", {
        said: typedSaid,
        address: here(afterTyping.href),
        entries: [beforeTyping.entries, afterTyping.entries],
        field,
        ok: typedSaid === "features|f2|draft" && here(afterTyping.href) === "features|f2|draft" && afterTyping.entries === beforeTyping.entries && field.value === "draft" && field.keyboard === "q" && field.rows.join() === "Shared drafts",
      });

      /* A reload, and the address in a window that never saw the app. */
      const copied = afterTyping.href;
      await page.reload({ waitUntil: "load" });
      await page.waitForFunction(`${root}?.querySelector('#lead') != null`, undefined, { timeout: 20000 * SLOW });
      const reloaded = await shows(page, "features|f2|draft");
      const afterReload = await state(page);
      held("aReloadOpensOnTheSamePlace", {
        said: reloaded,
        href: afterReload.href,
        newDocument: afterReload.document !== first.document,
        shown: await inView(page, "[root.querySelector('#shown').textContent, root.querySelector('#q').value, root.querySelector('#features').getAttribute('aria-selected')]"),
        ok: reloaded === "features|f2|draft" && afterReload.href === copied && afterReload.document !== first.document && (await inView(page, "[root.querySelector('#shown').textContent, root.querySelector('#q').value, root.querySelector('#features').getAttribute('aria-selected')].join()")) === "Open: Shared drafts,draft,true",
      });
      const elsewhere = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const other = await opened(elsewhere, copied);
      const arrived = await shows(other, "features|f2|draft");
      held("theAddressOpenedInAWindowThatNeverSawTheAppOpensOnTheSamePlace", { copied, said: arrived, shown: await inView(other, "root.querySelector('#shown').textContent"), ok: arrived === "features|f2|draft" && (await inView(other, "root.querySelector('#shown').textContent")) === "Open: Shared drafts" });
      await elsewhere.close();

      /* A jump within the view: scrolled to, with the address and the history as they were. */
      const beforeJump = await state(page);
      const topBefore = await inView(page, "Math.round(root.querySelector('#foot').getBoundingClientRect().top)");
      await page.locator("[data-worker-view] #jump").click();
      await page.waitForFunction(`${root}.querySelector('#foot').getBoundingClientRect().top < 400`, undefined, { timeout: 5000 * SLOW }).catch(() => {});
      await page.waitForTimeout(200);
      const afterJump = await state(page);
      const topAfter = await inView(page, "Math.round(root.querySelector('#foot').getBoundingClientRect().top)");
      held("aJumpWithinTheViewScrollsAndAddsNoEntry", { top: [topBefore, topAfter], href: [beforeJump.href, afterJump.href], entries: [beforeJump.entries, afterJump.entries], said: await said(page), ok: topBefore > 800 && topAfter < 400 && afterJump.href === beforeJump.href && afterJump.entries === beforeJump.entries && (await said(page)) === "features|f2|draft" });

      /*
       * A hundred and thirty characters as fast as a held key repeats and faster than anybody types, forty a second, each a
       * write in place: past what Safari allows a page in half a minute, were each written. Not faster: a view that speaks
       * more than its allowance in a second is stopped as one that floods, which is the host's to do and not this claim's.
       */
      const KEYS = { delay: 25 };
      /* Emptied as a person would, its words selected and deleted: by the field's own selection, since the key chord that selects all differs by engine and platform (WebKit on Linux takes neither the Mac's nor reliably the PC's). */
      const emptied = async () => {
        await page.evaluate(() => window.scrollTo(0, 0));
        const field = page.locator("[data-worker-view] #q");
        await field.click();
        await field.selectText();
        await page.keyboard.press("Backspace");
      };
      /* The address says it, read as a person would: what waited its turn is written a moment later. */
      const addressSays = (want, wait = 8000) => page.waitForFunction((tail) => decodeURIComponent((location.hash + location.search).replace(/\+/g, " ")).endsWith(tail), want.slice(-24), { timeout: wait * SLOW }).catch(() => {});
      await emptied();
      const beforeFast = await state(page);
      const errorsBefore = errors.length;
      const FAST = "the quick brown fox jumps over the lazy dog and runs far away ".repeat(3).slice(0, 130);
      await page.keyboard.type(FAST, KEYS);
      const want = `features|f2|${FAST}`;
      const saidFast = await shows(page, want);
      await addressSays(want);
      const afterFast = await state(page);
      held("aHundredAndThirtyLettersTypedFastAreAllKeptAndTripNoLimitOnAPagesHistory", {
        said: saidFast,
        address: here(afterFast.href),
        field: await inView(page, "root?.querySelector('#q')?.value ?? null"),
        entries: [beforeFast.entries, afterFast.entries],
        sameDocument: afterFast.document === afterReload.document,
        threw: errors.slice(errorsBefore),
        ok: saidFast === want && here(afterFast.href) === want && (await inView(page, "root?.querySelector('#q')?.value ?? null")) === FAST && afterFast.entries === beforeFast.entries && afterFast.document === afterReload.document && errors.length === errorsBefore,
      });

      /* Left for another site a moment after typing, and gone Back to: the page opens on every letter, the last of them written as it went. */
      await emptied();
      const QUICK_ONE = "weekly digest for everyone";
      await page.keyboard.type(QUICK_ONE, KEYS);
      const wantOne = `features|f2|${QUICK_ONE}`;
      const typedOne = await shows(page, wantOne);
      const behindOne = here((await state(page)).href) !== wantOne;
      await page.goto("about:blank");
      await page.goBack({ waitUntil: "load" });
      await page.waitForFunction(`${root}?.querySelector('#lead') != null`, undefined, { timeout: 20000 * SLOW }).catch(() => {});
      const againOne = await shows(page, wantOne);
      await landed(page, routing);
      held("leftForAnotherSiteAMomentAfterTypingBackFindsEveryLetter", {
        typed: typedOne,
        addressWasBehind: behindOne,
        said: againOne,
        address: here((await state(page)).href),
        field: await inView(page, "root?.querySelector('#q')?.value ?? null"),
        ok: typedOne === wantOne && againOne === wantOne && here((await state(page)).href) === wantOne && (await inView(page, "root?.querySelector('#q')?.value ?? null")) === QUICK_ONE,
      });

      /* Left by a link a moment after typing, and gone Back to: the entry left behind says every letter. */
      await emptied();
      const QUICK_TWO = "offline pages and shared drafts";
      await page.keyboard.type(QUICK_TWO, KEYS);
      const wantTwo = `features|f2|${QUICK_TWO}`;
      const typedTwo = await shows(page, wantTwo);
      const behindTwo = here((await state(page)).href) !== wantTwo;
      const beforeAway = await state(page);
      await page.locator("[data-worker-view] #away").click();
      await page.waitForFunction((was) => location.href !== was && !(location.hash + location.search).includes("view.here"), beforeAway.href, { timeout: 8000 * SLOW }).catch(() => {});
      const away = await state(page);
      await page.goBack();
      await page.waitForFunction(`${root}?.querySelector('#lead') != null`, undefined, { timeout: 20000 * SLOW }).catch(() => {});
      const backTwo = await shows(page, wantTwo);
      held("leftByALinkAMomentAfterTypingBackFindsEveryLetter", {
        typed: typedTwo,
        addressWasBehind: behindTwo,
        away: away.href,
        said: backTwo,
        address: here((await state(page)).href),
        field: await inView(page, "root?.querySelector('#q')?.value ?? null"),
        ok: typedTwo === wantTwo && away.href !== beforeAway.href && here(away.href) === null && backTwo === wantTwo && here((await state(page)).href) === wantTwo && (await inView(page, "root?.querySelector('#q')?.value ?? null")) === QUICK_TWO,
      });

      /* Three new entries asked for on one press, in a window just opened (nothing waiting its turn, the window at the end of its history): one entry, at the last of them. */
      const pressed = await opened(context, `${at("view-place-host")}${start}`);
      await landed(pressed, routing);
      held("threeEntriesAskedForOnOnePressAreOne", await onePress(pressed, here));
      await pressed.close();

      /* A string somebody typed into the address that is longer than a place may be: the view is handed none, and the address is left as it was typed. */
      const typedIn = await opened(context, `${at("view-place-host")}${start}`);
      held("aStringInTheAddressLongerThanAPlaceMayBeIsHandedAsNone", await tooLong(typedIn, here));
      await typedIn.close();

      if (routing === "fragment") {
        const places = host.pages.slice(asked);
        held("whereTheRouteIsInTheFragmentTheServerIsAskedForNoPlace", { asked: [...new Set(places)], ok: places.length > 0 && places.every((one) => one === ONE_FILE) });
      }
      await context.close();
    }
    /* An app with no records: the home's view draws, and the way in is not drawn in its place. */
    const bare = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const blank = await bare.newPage();
    blank.on("pageerror", (error) => errors.push(`${EMPTY_FILE}: ${error.message}`));
    await blank.goto(`${at("view-place-host")}${EMPTY_FILE}`, { waitUntil: "load" });
    const drew = await blank.waitForFunction(`${root}?.querySelector('#lead') != null`, undefined, { timeout: 20000 * SLOW }).then(() => true, () => false);
    const onTheHome = await blank.evaluate(() => ({ inBody: document.querySelector('[data-testid="home-view"] [data-worker-view]') !== null, wayIn: document.body.textContent?.includes("Nothing here yet.") ?? false }));
    seen.aHomeViewDrawsOnAnAppWithNoRecords.push({ engine, drew, ...onTheHome, lead: drew ? await inView(blank, "root.querySelector('#lead').textContent") : null, ok: drew && onTheHome.inBody && !onTheHome.wayIn });
    await bare.close();
    await browser.close();
    browser = undefined;
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
  process.stdout.write(`${report.error}\n`);
} finally {
  await browser?.close();
  host.stop();
}

/* One press on a control that asks for three new entries makes one, and Back from it is where the person was. */
async function onePress(page, here) {
  const before = await state(page);
  await page.locator("[data-worker-view] #thrice").click();
  const saidAfter = await shows(page, "features|f4");
  await page.waitForFunction(() => decodeURIComponent(location.hash + location.search).endsWith("features|f4"), undefined, { timeout: 3000 * SLOW }).catch(() => {});
  const after = await state(page);
  await page.goBack();
  const back = await shows(page, "(none)");
  const behind = await state(page);
  return { said: saidAfter, address: here(after.href), entries: [before.entries, after.entries], back, backAt: here(behind.href), ok: saidAfter === "features|f4" && here(after.href) === "features|f4" && after.entries === before.entries + 1 && back === "(none)" && here(behind.href) === null };
}

/* A string in the address longer than a place may be is handed to the view as none, and nothing is written over it. */
async function tooLong(page, here) {
  const long = "x".repeat(600);
  const url = new URL(page.url());
  /* First a place it may keep, so "none" is read after a place was drawn and not before any was. */
  const to = (value) => (url.pathname === ONE_FILE ? `${url.origin}${ONE_FILE}#/?view.here=${value}` : `${url.origin}/?view.here=${value}`);
  await page.goto(to("features"), { waitUntil: "load" });
  await page.waitForFunction(`${root}?.querySelector('#lead') != null`, undefined, { timeout: 20000 * SLOW });
  const kept = await shows(page, "features");
  /* The fragment alone changing loads no new document: the view is pushed again in the one it has. */
  await page.goto(to(long), { waitUntil: "load" });
  await page.waitForFunction(`${root}?.querySelector('#lead') != null`, undefined, { timeout: 20000 * SLOW });
  const handed = await shows(page, "(none)");
  await page.waitForTimeout(300);
  const after = here(page.url());
  return { kept, handed, addressBytes: after?.length ?? null, ok: kept === "features" && handed === "(none)" && after === long };
}

const say = (list) => ({ held: list, ok: list.length > 0 && list.every((one) => one.ok) });
const c = report.checks;
for (const [name, list] of Object.entries(seen)) c[name] = say(list);
c.noPageThrew = { errors, ok: errors.length === 0 };
report.passed = !report.error && Object.values(c).every((one) => one.ok);
writeFileSync(resolve(repoRoot, "docs/view-place.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const [name, check] of Object.entries(c)) process.stdout.write(`${check.ok ? "ok  " : "FAIL"} ${name}\n${check.ok ? "" : `     ${JSON.stringify((check.held ?? check.errors).filter((one) => one.ok !== true)).slice(0, 1500)}\n`}`);
process.stdout.write("wrote docs/view-place.json\n");
process.exit(report.passed ? 0 : 1);
