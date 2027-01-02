#!/usr/bin/env node
/**
 * A VIEW THAT PRESENTS, AND A VIEW SAID BY ROLE (Graview HQ
 * feature:f-places-and-views-by-role), in a real browser.
 *
 * A host page mounts the tasks the way Graview Cloud mounts an app — the
 * embed on the pages, at its own address under a base — with two worker
 * views: "The deck", three slides marked `data-slide`, whose manifest says
 * `present: true`; and "The plan", whose manifest says `roles: ["owner"]`.
 * The deck's place opens full screen over the bar and the place's chrome,
 * one slide at a time, stepped with the arrow keys and Page Up and Down —
 * from a link in a slide too, the keyboard going to the deck — and Escape
 * leaves it with the keyboard on Present, never on the body.
 * The owner is drawn the plan and offered it; a viewer is neither, and its
 * address draws them no plan.
 *
 * A KIND'S LIST SAID BY ROLE (Graview HQ feature:f-kind-list-roles): the
 * list of people is said for the owners (its list item's `roles`). The
 * owner is offered it on the bar and it opens at /people; a viewer is not
 * offered it on the bar or the home, /people lands as no such list, and
 * Ada's own page, a record the viewer's sight shows them, still opens, its
 * trail naming the list without a link to it.
 *
 * A FRAME VIEW THAT PRESENTS (Graview HQ feature:f-frame-view-present):
 * "The frame deck", three slides marked `data-slide` in a sandboxed frame's
 * own document, whose manifest says `present: true`. The host's keys step
 * it, the frame showing one slide at a time and the host's count saying the
 * same; a key pressed in the frame steps it too; Escape pressed in the frame
 * leaves, every slide drawn again; and Present opens it where it stood.
 *
 * A PRESENTED VIEW KNOWS AND SETS ITS SLIDE (Graview HQ
 * feature:f-present-mode-view-control): "The talk", four slides, the second
 * taller than the window, which hears where its deck stands on every push
 * and says so under its slides, and draws a thumbnail grid once left. A
 * thumbnail opens the deck on its slide; the tall slide scrolls in the
 * deck, never the page; the control fades until the mouse is near, and
 * shows on the keyboard and on a touch; F and the button put the page full
 * screen and back, Escape leaving full screen before the deck, and a page
 * that cannot go full screen offers no button. The frame deck's own button
 * opens it on its first slide, and it hears where it stands too.
 *
 * Claims (docs/present.json):
 *   aViewPresentsFullScreenAndStepsWithTheKeys
 *   aViewSaidForARoleIsDrawnOnlyForIt
 *   aKindsListSaidForARoleIsDrawnOnlyForItAndItsRecordsStillOpen
 *   aFrameViewPresentsAndStepsItsOwnSlides
 *   aFrameViewIsToldItsSlideAndSetsIt
 *   aPresentedViewIsToldItsSlideAndOpensOnAThumbnail
 *   aTallSlideScrollsInTheDeckNotThePage
 *   theControlFadesUntilTheMouseIsNearAndShowsOnTheKeyboardAndATouch
 *   fullScreenGoesOnAndOffByTheButtonAndF
 *   aChangeAskedInADeckStandsOverItUntilItIsAnswered
 *   aViewToldNoThreeTimesAsksAgainOnceItIsPressed
 *
 * A CHANGE ASKED IN A DECK: "The frame sheet" presents in a frame and asks
 * for a change, which the person confirms in the host's dialog. The dialog
 * is what is drawn and pressed until it is answered, in full screen and out
 * of it, the deck stays as it was meanwhile, and the page is the person's
 * after.
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINES, engineName, launchEngine } from "./lib/engine.mjs";
import { vacant } from "./lib/serve.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";
import { portFor } from "./lib/ports.mjs";
import { deadline } from "./lib/deadline.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
/* The change asked in a deck is walked in every engine, unless one was asked for or the run is quick. */
const EVERY = process.argv.some((arg) => arg.startsWith("--engine=")) || process.argv.includes("--quick") || process.env["GRAVIEW_QUICK"] === "1" || process.env["GRAVIEW_ENGINE"] ? [ENGINE] : ENGINES;
const SHOTS = process.env.GRAVIEW_PRESENT_SHOTS;
const report = { at: new Date().toISOString(), engine: ENGINE, checks: {} };
let browser;
let host;
const reach = deadline({
  verdict: resolve(repoRoot, "docs/present.json"),
  report,
  cleanup: async () => {
    await browser?.close();
    host?.stop();
  },
});

const TASKS = resolve(repoRoot, "packages/core/tests/document/fixtures/tasks.gdd.json");
const BASE = "/present";
const DECK = { name: "deck", title: "The deck", attach: "task", cardinality: "many", present: true };
const DECK_SOURCE = `graview.style(\`
  .dk-slide { box-sizing: border-box; min-height: 100vh; display: grid; place-content: center; gap: 12px; padding: 48px; text-align: center; }
  .dk-slide h2 { font-size: 3rem; margin: 0; }
\`);
graview.onProps((props) => {
  const tasks = props.nodes.filter((node) => node.kind === "task");
  graview.render(graview.html\`<div class="dk">
    <section class="dk-slide" data-slide data-key="s1"><h2>Where we are</h2><p>\${tasks.length} tasks in all.</p><p><a data-record="t1">The brief</a></p></section>
    <section class="dk-slide" data-slide data-key="s2"><h2>Doing</h2><p>\${tasks.filter((task) => task.status === "doing").map((task) => task.label).join(", ")}</p></section>
    <section class="dk-slide" data-slide data-key="s3"><h2>Next</h2><p>The brief, then the hall.</p></section>
  </div>\`);
});`;
const PLAN = { name: "plan", title: "The plan", attach: "task", cardinality: "many", roles: ["owner"] };
const PLAN_SOURCE = `graview.onProps((props) => {
  graview.render(graview.html\`<p data-plan>The team's plan for \${props.nodes.length} tasks.</p>\`);
});`;
const TALK = { name: "talk", title: "The talk", attach: "task", cardinality: "many", present: true };
/** Four slides, the second taller than the window; what it heard of its deck under them; a thumbnail grid once left, each opening the deck on its slide. */
const TALK_SOURCE = `graview.style(\`
  .tk-slide { box-sizing: border-box; min-height: 100vh; padding: 48px; }
  .tk-slide h2 { font-size: 3rem; margin: 0; }
  .tk-tall { min-height: 260vh; }
  .tk-bottom { margin-top: 200vh; }
  .tk-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; padding: 24px; }
\`);
const titles = ["Opening", "The long one", "Numbers", "Close"];
const heard = [];
graview.on("click", "[data-thumb]", (event) => graview.present(Number(event.element.getAttribute("data-thumb"))));
graview.onProps((props) => {
  const deck = props.deck;
  if (deck) {
    const said = (deck.presenting ? "on " : "off ") + (deck.slide + 1) + "/" + deck.slides;
    if (heard[heard.length - 1] !== said) heard.push(said);
  }
  const presenting = !deck || deck.presenting;
  const slides = titles.map((title, index) => graview.html\`<section class="tk-slide\${index === 1 ? " tk-tall" : ""}" data-slide data-key="s\${index}"><h2>\${title}</h2>\${index === 1 ? graview.html\`<p class="tk-bottom" data-bottom>The bottom of the long one.</p>\` : ""}\${index === 3 ? graview.html\`<label>A note <input data-note data-key="note"></label>\` : ""}</section>\`);
  const grid = graview.html\`<div class="tk-grid">\${titles.map((title, index) => graview.html\`<button type="button" data-thumb="\${index}" data-key="t\${index}">\${title}</button>\`)}</div>\`;
  graview.render(graview.html\`<div>\${presenting ? slides : grid}<p data-heard data-key="heard">\${heard.join(" | ")}</p></div>\`);
});`;
const FRAME_DECK = { name: "frame-deck", title: "The frame deck", attach: "task", cardinality: "many", present: true };
/** The frame's page: three slides in its own document, each as tall as the window, the second a flex box of the page's own. */
const FRAME_DECK_PAGE = () => `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>body{margin:0;font-family:system-ui}section{box-sizing:border-box;min-height:320px;padding:48px;text-align:center}section.flex{display:flex;flex-direction:column;align-items:center}</style></head><body>
<section data-slide><h2>One</h2><p><a href="#one">The first slide.</a></p></section>
<section data-slide class="flex"><h2>Two</h2><p><a href="#two">The second slide.</a></p></section>
<section data-slide><h2>Three</h2><p><a href="#three">The last slide.</a></p></section>
<script>${readFileSync(resolve(repoRoot, "packages/guest/client.js"), "utf8").replace(/<\/script/gi, "<\\/script")}</script><p><button type="button" id="to-first">Present from the first slide</button></p>
<p id="heard"></p>
<script>
const guest = GraviewGuest.connect();
guest.autoSize();
const heard = [];
guest.subscribe((props) => {
  const deck = props.deck;
  if (!deck) return;
  const said = (deck.presenting ? "on " : "off ") + (deck.slide + 1) + "/" + deck.slides;
  if (heard[heard.length - 1] !== said) heard.push(said);
  document.getElementById("heard").textContent = heard.join(" | ");
});
document.getElementById("to-first").addEventListener("click", () => guest.present(0));
</script></body></html>`;
const FRAME_SHEET = { name: "frame-sheet", title: "The frame sheet", attach: "task", cardinality: "many", present: true };
/** Two slides, and a key for each order of a change and full screen. */
const FRAME_SHEET_PAGE = () => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>The frame sheet</title></head><body>
<section data-slide><h2>One</h2><p><a href="#one">The first slide.</a></p></section>
<section data-slide><h2>Two</h2></section>
<script>${readFileSync(resolve(repoRoot, "packages/guest/client.js"), "utf8").replace(/<\/script/gi, "<\\/script")}</script>
<script>
const guest = GraviewGuest.connect();
guest.autoSize();
const key = (name) => document.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
const change = () => guest.act("set-status", { id: "t1", status: "done" }).then((answer) => (document.title = answer.ok ? "applied" : answer.reason));
document.addEventListener("keydown", (event) => {
  if (event.key === "c") setInterval(change, 1000);
  if (event.key === "a") { key("f"); change(); }
  if (event.key === "b") { change(); key("f"); setTimeout(() => { key("f"); guest.present(1); key("Escape"); }, 300); }
});
</script></body></html>`;
const SEED = {
  nodes: [
    { id: "t1", kind: "task", label: "Write the brief", status: "todo" },
    { id: "t2", kind: "task", label: "Book the hall", status: "doing" },
    { id: "t3", kind: "task", label: "Print the flyers", status: "doing" },
    { id: "p1", kind: "person", label: "Ada" },
    { id: "p2", kind: "person", label: "Grace" },
  ],
  edges: [
    { id: "e1", kind: "assigned-to", from: "t1", to: "p2" },
    { id: "e2", kind: "assigned-to", from: "t2", to: "p2" },
  ],
};

async function serveHost() {
  const require = createRequire(import.meta.url);
  const esbuild = require("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-present-host-"));
  await esbuild.build({
    stdin: {
      contents: `
        import { mount } from "@graview/embed";
        import { registerWorkerView } from "@graview/guest/host/views";
        import { registerFrameView } from "@graview/guest/host";
        import { compileDocumentWithoutCheck } from "@graview/core/document";
        import tasks from ${JSON.stringify(TASKS)};
        const viewer = new URLSearchParams(location.search).get("seat") === "viewer";
        const compiled = compileDocumentWithoutCheck({ ...tasks, pages: {}, views: { ...tasks.views, items: [...(tasks.views?.items ?? []), { id: "people", of: "person", draws: "list", roles: ["owner"] }] } }, { today: () => "2026-09-01" });
        if (!compiled.ok) throw new Error("the document did not compile");
        window.__handle = mount(document.getElementById("app"), {
          sceneUnderPages: false,
          app: compiled.app,
          seed: ${JSON.stringify(SEED)},
          principal: viewer ? { kind: "human", id: "p2", roles: ["viewer"] } : { kind: "human", id: "p1", roles: ["owner"] },
          face: "pages",
          views: (schema, registry) => {
            registerWorkerView(registry, { manifest: ${JSON.stringify(DECK)}, worker: { source: ${JSON.stringify(DECK_SOURCE)} } });
            registerWorkerView(registry, { manifest: ${JSON.stringify(PLAN)}, worker: { source: ${JSON.stringify(PLAN_SOURCE)} } });
            registerWorkerView(registry, { manifest: ${JSON.stringify(TALK)}, worker: { source: ${JSON.stringify(TALK_SOURCE)} } });
            registerFrameView(registry, { manifest: ${JSON.stringify(FRAME_DECK)}, url: "/frame-deck.html" });
            registerFrameView(registry, { manifest: ${JSON.stringify(FRAME_SHEET)}, url: "/frame-sheet.html" });
            return registry;
          },
          bar: true,
          label: "The tasks",
          heading: 1,
          height: "100%",
          fonts: false,
          studio: false,
          routing: "address",
          basePath: "${BASE}/",
        });
        window.__handle.drawn().then(() => { window.__ready = true; });
      `,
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
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The tasks</title><style>body{margin:0}#app{position:relative;height:100vh}</style></head><body><div id="app"></div><script type="module" src="/entry.js"></script></body></html>`;
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0]);
    const file = join(out, path.replace(/^\/+/, ""));
    if (path.endsWith(".js") && file.startsWith(out) && existsSync(file)) {
      response.writeHead(200, { "content-type": "text/javascript" });
      response.end(readFileSync(file));
      return;
    }
    if (path === "/frame-deck.html") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(FRAME_DECK_PAGE());
      return;
    }
    if (path === "/frame-sheet.html") {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(FRAME_SHEET_PAGE());
      return;
    }
    if (path === BASE || path.startsWith(`${BASE}/`)) {
      response.writeHead(200, { "content-type": "text/html" });
      response.end(page);
      return;
    }
    response.writeHead(404);
    response.end();
  });
  await vacant(portFor("present-host"));
  await new Promise((ready) => server.listen(portFor("present-host"), ready));
  return { stop: () => (server.close(), rmSync(out, { recursive: true, force: true })) };
}

const URL_OF = (path, query = "") => `http://localhost:${portFor("present-host")}${BASE}${path}${query}`;

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${ENGINE}-${name}.png`) });
}

async function ready(page, path, query = "") {
  await page.goto(URL_OF(path, query));
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
}

/** What the deck stands as now: whether it is open over the window, what is on top at the bar's corner, the slides shown, and where the keyboard is. */
const deck = (page) =>
  page.evaluate(() => {
    const dialog = document.querySelector("dialog[data-graview-present]");
    const region = dialog?.querySelector('[data-worker-view="deck"]');
    const slides = region?.shadowRoot ? [...region.shadowRoot.querySelectorAll("[data-slide]")] : [];
    const box = dialog?.getBoundingClientRect();
    const top = document.elementFromPoint(8, 8);
    const active = document.activeElement;
    const bar = document.querySelector("[data-graview-bar], header");
    return {
      open: dialog?.open === true,
      modal: dialog ? dialog.matches(":modal") : false,
      box: box ? { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) } : null,
      window: { width: window.innerWidth, height: window.innerHeight },
      onTop: top ? (dialog?.contains(top) ? "deck" : top.closest("[data-graview-bar], header, nav") ? "bar" : top.tagName.toLowerCase()) : null,
      shown: slides.map((slide) => getComputedStyle(slide).display !== "none"),
      heading: slides.find((slide) => getComputedStyle(slide).display !== "none")?.querySelector("h2")?.textContent ?? null,
      count: document.querySelector('[data-testid="present-count"]')?.textContent ?? null,
      keyboard: active === document.body ? "body" : active === dialog ? "deck" : active?.getAttribute("data-testid") ?? active?.tagName.toLowerCase() ?? null,
      bar: bar ? getComputedStyle(bar).visibility : null,
    };
  });

try {
  host = await serveHost();
  browser = await launchEngine(ENGINE, { headless: !process.argv.includes("--headed") });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  reach("aViewPresentsFullScreenAndStepsWithTheKeys");
  {
    await ready(page, "/places/the-deck");
    await page.waitForFunction(() => document.querySelector('dialog[data-graview-present] [data-worker-view="deck"]')?.shadowRoot?.querySelectorAll("[data-slide]").length === 3, null, { timeout: 30_000 });
    await page.waitForFunction(() => document.querySelector('[data-testid="present-count"]')?.textContent === "1 / 3", null, { timeout: 10_000 });
    const opened = await deck(page);
    await shot(page, "present-open");
    // The keyboard on a link in the slide, then a step away from it: it goes to the deck, never to the body.
    await page.keyboard.press("Tab");
    const tabbed = await deck(page);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(60);
    const steppedFromALink = await deck(page);
    await page.keyboard.press("Home");
    await page.waitForTimeout(60);
    const steps = [];
    for (const key of ["ArrowRight", "ArrowDown", "PageDown", "ArrowLeft", "PageUp", "ArrowUp", "End", "Home"]) {
      await page.keyboard.press(key);
      await page.waitForTimeout(60);
      const now = await deck(page);
      steps.push({ key, heading: now.heading, count: now.count, keyboard: now.keyboard, shownCount: now.shown.filter(Boolean).length });
      if (key === "ArrowRight") await shot(page, "present-second-slide");
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(100);
    const left = await deck(page);
    await shot(page, "present-left");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(100);
    const again = await deck(page);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(60);
    const expected = [
      ["ArrowRight", "Doing"],
      ["ArrowDown", "Next"],
      ["PageDown", "Next"],
      ["ArrowLeft", "Doing"],
      ["PageUp", "Where we are"],
      ["ArrowUp", "Where we are"],
      ["End", "Next"],
      ["Home", "Where we are"],
    ];
    const stepped = expected.every(([key, heading], index) => steps[index]?.key === key && steps[index]?.heading === heading && steps[index]?.shownCount === 1 && steps[index]?.keyboard !== "body");
    report.checks.aViewPresentsFullScreenAndStepsWithTheKeys = {
      opened,
      tabbed: { keyboard: tabbed.keyboard },
      steppedFromALink: { heading: steppedFromALink.heading, keyboard: steppedFromALink.keyboard },
      steps,
      left,
      again: { open: again.open, keyboard: again.keyboard, heading: again.heading },
      ok:
        opened.open &&
        opened.modal &&
        opened.box?.x === 0 &&
        opened.box?.y === 0 &&
        opened.box?.width === opened.window.width &&
        opened.box?.height === opened.window.height &&
        opened.onTop === "deck" &&
        opened.shown.join() === "true,false,false" &&
        opened.heading === "Where we are" &&
        opened.keyboard === "deck" &&
        tabbed.keyboard !== "deck" &&
        tabbed.keyboard !== "body" &&
        steppedFromALink.heading === "Doing" &&
        steppedFromALink.keyboard === "deck" &&
        stepped &&
        !left.open &&
        left.keyboard === "present-again" &&
        left.shown.every(Boolean) &&
        left.onTop !== "deck" &&
        again.open &&
        again.keyboard === "deck",
    };
  }

  reach("aViewSaidForARoleIsDrawnOnlyForIt");
  {
    const seen = async (query) => {
      const one = await context.newPage();
      one.on("pageerror", (error) => errors.push(error.message));
      await ready(one, "/", query);
      await one.waitForTimeout(300);
      const home = await one.evaluate(() => ({ text: document.body.innerText, links: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")) }));
      await one.goto(URL_OF("/places/the-plan", query));
      await one.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      if (!query) await one.waitForFunction(() => document.querySelector('[data-worker-view="plan"]')?.shadowRoot?.querySelector("[data-plan]"), null, { timeout: 30_000 }).catch(() => {});
      else await one.waitForTimeout(500);
      const place = await one.evaluate(() => ({ plan: document.querySelector('[data-worker-view="plan"]')?.shadowRoot?.querySelector("[data-plan]")?.textContent ?? null, text: document.body.innerText }));
      await shot(one, query ? "plan-as-viewer" : "plan-as-owner");
      await one.close();
      return { offered: home.text.includes("The plan") || home.links.some((href) => href?.endsWith("/places/the-plan")), plan: place.plan, named: place.text.includes("The plan") };
    };
    const owner = await seen("");
    const viewer = await seen("?seat=viewer");
    report.checks.aViewSaidForARoleIsDrawnOnlyForIt = { owner, viewer, ok: owner.offered && owner.plan !== null && !viewer.offered && viewer.plan === null && !viewer.named };
  }

  reach("aKindsListSaidForARoleIsDrawnOnlyForItAndItsRecordsStillOpen");
  {
    const seen = async (query) => {
      const one = await context.newPage();
      one.on("pageerror", (error) => errors.push(error.message));
      await ready(one, "/", query);
      await one.waitForTimeout(300);
      // Offered: a link to the list anywhere on the page, a closed More's among them.
      const offeredBy = await one.evaluate(() => [...document.querySelectorAll("a[href]")].filter((a) => /\/people$/.test(a.getAttribute("href") ?? "")).map((a) => `${a.closest("[data-testid]")?.getAttribute("data-testid") ?? "?"}: ${a.textContent?.trim()}`));
      const offered = offeredBy.length > 0;
      const at = async (path) => {
        await one.goto(URL_OF(path, query));
        await one.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
        await one.waitForTimeout(300);
        return one.evaluate(() => ({ title: document.querySelector("[data-graview-page-title]")?.textContent ?? null, text: document.body.innerText, listLinked: [...document.querySelectorAll("a[href]")].some((a) => /\/people$/.test(a.getAttribute("href") ?? "")) }));
      };
      const list = await at("/people");
      await shot(one, query ? "people-as-viewer" : "people-as-owner");
      const record = await at("/people/p1");
      await one.close();
      return { offered, offeredBy, list: { title: list.title, names: list.text.includes("Ada") && list.text.includes("Grace") }, record: { title: record.title, listLinked: record.listLinked } };
    };
    const owner = await seen("");
    const viewer = await seen("?seat=viewer");
    report.checks.aKindsListSaidForARoleIsDrawnOnlyForItAndItsRecordsStillOpen = {
      owner,
      viewer,
      ok:
        owner.offered &&
        owner.list.names &&
        owner.list.title !== "No such kind of thing here." &&
        !viewer.offered &&
        viewer.list.title === "No such kind of thing here." &&
        !viewer.list.names &&
        (viewer.record.title ?? "").includes("Ada") &&
        !viewer.record.listLinked,
    };
  }

  reach("aFrameViewPresentsAndStepsItsOwnSlides");
  {
    await ready(page, "/places/the-frame-deck");
    await page.waitForFunction(() => document.querySelector('dialog[data-graview-present] iframe[data-guest-view="frame-deck"]')?.hasAttribute("data-guest-view-drawn"), null, { timeout: 30_000 });
    await page.waitForFunction(() => document.querySelector('[data-testid="present-count"]')?.textContent === "1 / 3", null, { timeout: 10_000 });
    const inside = page.frames().find((one) => one.url().endsWith("/frame-deck.html"));
    if (!inside) throw new Error("the frame deck's document is not among the page's frames");
    /** What the deck stands as now, on the host's side and in the frame's own document. */
    const framed = async () => {
      const host = await page.evaluate(() => {
        const dialog = document.querySelector("dialog[data-graview-present]");
        const active = document.activeElement;
        return {
          open: dialog?.open === true,
          count: document.querySelector('[data-testid="present-count"]')?.textContent ?? null,
          keyboard: active === document.body ? "body" : active === dialog ? "deck" : active?.getAttribute("data-testid") ?? active?.tagName.toLowerCase() ?? null,
          keyboardInDeck: dialog?.contains(active) === true,
          frameInDeck: dialog?.querySelector('iframe[data-guest-view="frame-deck"]') !== null,
        };
      });
      const slides = await inside.evaluate(() => [...document.querySelectorAll("[data-slide]")].map((slide) => ({ heading: slide.querySelector("h2")?.textContent, shown: getComputedStyle(slide).display !== "none", display: getComputedStyle(slide).display })));
      return { ...host, shown: slides.filter((one) => one.shown).map((one) => one.heading), displays: slides.map((one) => one.display) };
    };
    const settle = async (count) => {
      await page.waitForFunction((want) => document.querySelector('[data-testid="present-count"]')?.textContent === want, count, { timeout: 5_000 }).catch(() => {});
      await page.waitForTimeout(60);
    };
    const opened = await framed();
    await shot(page, "frame-present-open");
    const hostSteps = [];
    for (const [key, count] of [["ArrowRight", "2 / 3"], ["PageDown", "3 / 3"], ["ArrowRight", "3 / 3"], ["ArrowLeft", "2 / 3"], ["Home", "1 / 3"], ["End", "3 / 3"], ["PageUp", "2 / 3"]]) {
      await page.keyboard.press(key);
      await settle(count);
      const now = await framed();
      hostSteps.push({ key, count: now.count, shown: now.shown, keyboard: now.keyboard });
    }
    // The keyboard in the frame, on a link in the slide shown: its own keys step it, and the host's count follows.
    await inside.focus("section[data-graview-slide-on] a");
    const frameSteps = [];
    for (const [key, count] of [["ArrowRight", "3 / 3"], ["Home", "1 / 3"], ["ArrowDown", "2 / 3"]]) {
      await page.keyboard.press(key);
      await settle(count);
      const now = await framed();
      frameSteps.push({ key, count: now.count, shown: now.shown, keyboard: now.keyboard });
    }
    await shot(page, "frame-present-stepped-in-the-frame");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector("dialog[data-graview-present]")?.open === false, null, { timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(150);
    const left = await framed();
    await shot(page, "frame-present-left");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("dialog[data-graview-present]")?.open === true, null, { timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(150);
    const again = await framed();
    // Presented again where it stood, the keyboard in the deck: its next key steps it.
    await page.keyboard.press("ArrowRight");
    await settle("3 / 3");
    const onAgain = await framed();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(60);
    const hostExpected = [["2 / 3", "Two"], ["3 / 3", "Three"], ["3 / 3", "Three"], ["2 / 3", "Two"], ["1 / 3", "One"], ["3 / 3", "Three"], ["2 / 3", "Two"]];
    const frameExpected = [["3 / 3", "Three"], ["1 / 3", "One"], ["2 / 3", "Two"]];
    const agrees = (steps, expected) => expected.every(([count, heading], index) => steps[index]?.count === count && steps[index]?.shown.join() === heading);
    report.checks.aFrameViewPresentsAndStepsItsOwnSlides = {
      opened,
      hostSteps,
      frameSteps,
      left,
      again,
      onAgain: { count: onAgain.count, shown: onAgain.shown },
      ok:
        opened.open &&
        opened.frameInDeck &&
        opened.keyboard === "deck" &&
        opened.count === "1 / 3" &&
        opened.shown.join() === "One" &&
        agrees(hostSteps, hostExpected) &&
        hostSteps.every((step) => step.keyboard === "deck") &&
        agrees(frameSteps, frameExpected) &&
        frameSteps.every((step) => step.keyboard === "iframe") &&
        !left.open &&
        left.keyboard === "present-again" &&
        left.shown.join() === "One,Two,Three" &&
        left.displays.join() === "block,flex,block" &&
        again.open &&
        again.keyboardInDeck &&
        again.count === "2 / 3" &&
        again.shown.join() === "Two" &&
        onAgain.count === "3 / 3" &&
        onAgain.shown.join() === "Three",
    };

    // Left on its last slide: the frame's own button opens the deck on its first, and the frame heard each.
    reach("aFrameViewIsToldItsSlideAndSetsIt");
    await page.waitForFunction(() => document.querySelector("dialog[data-graview-present]")?.open === false, null, { timeout: 5_000 }).catch(() => {});
    const heardLeft = await inside.evaluate(() => document.getElementById("heard")?.textContent ?? "");
    await inside.click("#to-first");
    await page.waitForFunction(() => document.querySelector("dialog[data-graview-present]")?.open === true, null, { timeout: 5_000 }).catch(() => {});
    await settle("1 / 3");
    await inside.waitForFunction(() => (document.getElementById("heard")?.textContent ?? "").endsWith("on 1/3"), null, { timeout: 5_000 }).catch(() => {});
    const set = await framed();
    const heardSet = await inside.evaluate(() => document.getElementById("heard")?.textContent ?? "");
    await shot(page, "frame-present-set-by-the-frame");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(60);
    report.checks.aFrameViewIsToldItsSlideAndSetsIt = {
      heardLeft,
      set: { open: set.open, count: set.count, shown: set.shown, keyboard: set.keyboard },
      heardSet,
      ok: heardLeft.endsWith("off 3/3") && heardLeft.includes("on 2/3") && set.open && set.count === "1 / 3" && set.shown.join() === "One" && set.keyboardInDeck && heardSet.endsWith("on 1/3"),
    };
  }

  /** What "The talk" stands as now: its deck, what it heard, its control, full screen and where the deck and the page are scrolled. */
  const talk = (one) =>
    one.evaluate(() => {
      const dialog = document.querySelector("dialog[data-graview-present]");
      const root = dialog?.querySelector('[data-worker-view="talk"]')?.shadowRoot;
      const slides = root ? [...root.querySelectorAll("[data-slide]")] : [];
      const active = document.activeElement;
      const controls = dialog?.querySelector("[data-graview-present-controls]");
      const full = dialog?.querySelector('[data-testid="present-full-screen"]') ?? null;
      return {
        open: dialog?.open === true,
        count: document.querySelector('[data-testid="present-count"]')?.textContent ?? null,
        heading: slides.find((slide) => getComputedStyle(slide).display !== "none")?.querySelector("h2")?.textContent ?? null,
        thumbs: root ? root.querySelectorAll("[data-thumb]").length : 0,
        heard: root?.querySelector("[data-heard]")?.textContent ?? "",
        keyboard: active === document.body ? "body" : active === dialog ? "deck" : (active?.getAttribute("data-testid") ?? active?.getAttribute("aria-label") ?? active?.tagName.toLowerCase() ?? null),
        controls: controls ? Number(getComputedStyle(controls).opacity) : null,
        fullOffered: full !== null,
        fullPressed: full?.getAttribute("aria-pressed") ?? null,
        fullScreen: Boolean(document.fullscreenElement),
        fullEnabled: document.fullscreenEnabled === true,
        scrollTop: dialog ? Math.round(dialog.scrollTop) : null,
        scrollHeight: dialog ? dialog.scrollHeight : null,
        height: window.innerHeight,
        pageScrolled: Math.round(window.scrollY + (document.scrollingElement?.scrollTop ?? 0)),
      };
    });
  const counted = (one, want) => one.waitForFunction((count) => document.querySelector('[data-testid="present-count"]')?.textContent === count, want, { timeout: 10_000 }).catch(() => {});
  const heardLast = (one, want) =>
    one.waitForFunction((said) => (document.querySelector('dialog[data-graview-present] [data-worker-view="talk"]')?.shadowRoot?.querySelector("[data-heard]")?.textContent ?? "").endsWith(said), want, { timeout: 10_000 }).catch(() => {});
  const openTalk = async (one) => {
    await ready(one, "/places/the-talk");
    await one.waitForFunction(() => document.querySelector('dialog[data-graview-present] [data-worker-view="talk"]')?.shadowRoot?.querySelectorAll("[data-slide]").length === 4, null, { timeout: 30_000 });
    await counted(one, "1 / 4");
  };

  reach("aPresentedViewIsToldItsSlideAndOpensOnAThumbnail");
  {
    await openTalk(page);
    await heardLast(page, "on 1/4");
    const opened = await talk(page);
    await page.keyboard.press("ArrowRight");
    await heardLast(page, "on 2/4");
    const stepped = await talk(page);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector('[data-worker-view="talk"]')?.shadowRoot?.querySelectorAll("[data-thumb]").length === 4, null, { timeout: 10_000 }).catch(() => {});
    const left = await talk(page);
    await shot(page, "talk-thumbnails");
    await page.locator('[data-worker-view="talk"] [data-thumb="2"]').click();
    await counted(page, "3 / 4");
    await heardLast(page, "on 3/4");
    await page.waitForTimeout(100);
    const thumbed = await talk(page);
    await shot(page, "talk-opened-on-a-thumbnail");
    report.checks.aPresentedViewIsToldItsSlideAndOpensOnAThumbnail = {
      opened,
      stepped: { count: stepped.count, heard: stepped.heard },
      left: { open: left.open, thumbs: left.thumbs, heard: left.heard, keyboard: left.keyboard },
      thumbed: { open: thumbed.open, count: thumbed.count, heading: thumbed.heading, heard: thumbed.heard, keyboard: thumbed.keyboard },
      ok:
        opened.open &&
        opened.heading === "Opening" &&
        opened.heard.endsWith("on 1/4") &&
        stepped.count === "2 / 4" &&
        stepped.heard.endsWith("on 2/4") &&
        !left.open &&
        left.thumbs === 4 &&
        left.heard.endsWith("off 2/4") &&
        left.keyboard === "present-again" &&
        thumbed.open &&
        thumbed.count === "3 / 4" &&
        thumbed.heading === "Numbers" &&
        thumbed.heard.endsWith("on 3/4") &&
        thumbed.keyboard === "deck",
    };
  }

  reach("aTallSlideScrollsInTheDeckNotThePage");
  {
    await page.keyboard.press("ArrowLeft");
    await counted(page, "2 / 4");
    const before = await talk(page);
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, 1200);
    await page.waitForTimeout(500);
    const scrolled = await talk(page);
    const bottom = await page.evaluate(() => {
      const dialog = document.querySelector("dialog[data-graview-present]");
      dialog.scrollTop = dialog.scrollHeight;
      const box = dialog.querySelector('[data-worker-view="talk"]')?.shadowRoot?.querySelector("[data-bottom]")?.getBoundingClientRect();
      return box ? { top: Math.round(box.top), bottom: Math.round(box.bottom), height: window.innerHeight } : null;
    });
    await shot(page, "talk-tall-slide-scrolled");
    await page.keyboard.press("ArrowRight");
    await counted(page, "3 / 4");
    await page.waitForTimeout(60);
    const next = await talk(page);
    report.checks.aTallSlideScrollsInTheDeckNotThePage = {
      before: { count: before.count, heading: before.heading, scrollHeight: before.scrollHeight, height: before.height },
      scrolled: { scrollTop: scrolled.scrollTop, pageScrolled: scrolled.pageScrolled },
      bottom,
      next: { count: next.count, scrollTop: next.scrollTop, pageScrolled: next.pageScrolled },
      ok:
        before.heading === "The long one" &&
        before.scrollHeight > before.height * 2 &&
        scrolled.scrollTop > 0 &&
        scrolled.pageScrolled === 0 &&
        bottom !== null &&
        bottom.top >= 0 &&
        bottom.bottom <= bottom.height &&
        next.count === "3 / 4" &&
        next.scrollTop === 0 &&
        next.pageScrolled === 0,
    };
  }

  reach("theControlFadesUntilTheMouseIsNearAndShowsOnTheKeyboardAndATouch");
  {
    const CONTROL_NAMES = ["Previous slide", "Next slide", "present-full-screen", "present-leave"];
    await page.mouse.move(200, 200);
    await page.waitForTimeout(400);
    const far = await talk(page);
    const box = await page.locator("dialog[data-graview-present] [data-graview-present-controls]").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y - 40);
    await page.waitForTimeout(400);
    const near = await talk(page);
    await page.mouse.move(200, 200);
    await page.waitForTimeout(400);
    const away = await talk(page);
    let tabbed = null;
    for (let press = 0; press < 10 && !tabbed; press += 1) {
      await page.keyboard.press("Tab");
      const now = await talk(page);
      if (CONTROL_NAMES.includes(now.keyboard)) tabbed = now;
    }
    await page.waitForTimeout(400);
    if (tabbed) tabbed = await talk(page);
    await page.evaluate(() => document.querySelector("dialog[data-graview-present]")?.focus());

    const touching = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
    const touch = await touching.newPage();
    touch.on("pageerror", (error) => errors.push(error.message));
    await openTalk(touch);
    const hoverless = await touch.evaluate(() => matchMedia("(hover: none)").matches);
    await touch.touchscreen.tap(640, 300);
    await touch.waitForTimeout(400);
    const tapped = await talk(touch);
    const next = await touch.locator("dialog[data-graview-present] [aria-label='Next slide']").boundingBox();
    await touch.touchscreen.tap(next.x + next.width / 2, next.y + next.height / 2);
    await counted(touch, "2 / 4");
    const steppedByTouch = await talk(touch);
    await shot(touch, "talk-control-on-a-touch");
    await touching.close();
    report.checks.theControlFadesUntilTheMouseIsNearAndShowsOnTheKeyboardAndATouch = {
      far: far.controls,
      near: near.controls,
      away: away.controls,
      tabbed: tabbed ? { keyboard: tabbed.keyboard, controls: tabbed.controls } : null,
      touch: { hoverless, tapped: tapped.controls, stepped: steppedByTouch.count },
      ok: far.controls === 0 && near.controls === 1 && away.controls === 0 && tabbed !== null && tabbed.controls === 1 && tapped.controls === 1 && steppedByTouch.count === "2 / 4",
    };
  }

  reach("fullScreenGoesOnAndOffByTheButtonAndF");
  {
    await openTalk(page);
    const at = await talk(page);
    /* Full screen as the browser has it, and the button saying so once the deck has heard. */
    const isFull = (want) =>
      page
        .waitForFunction(
          (full) => Boolean(document.fullscreenElement) === full && (document.querySelector('[data-testid="present-full-screen"]')?.getAttribute("aria-pressed") ?? String(full)) === String(full),
          want,
          { timeout: 5_000 },
        )
        .catch(() => {});
    if (!at.fullEnabled) {
      report.checks.fullScreenGoesOnAndOffByTheButtonAndF = { fullEnabled: false, offered: at.fullOffered, ok: !at.fullOffered };
    } else {
      // F typed in a field on a slide is a letter, not full screen.
      await page.keyboard.press("End");
      await counted(page, "4 / 4");
      const noted = await page.locator('[data-worker-view="talk"] [data-note]').click({ timeout: 5_000 }).then(() => "clicked", (error) => String(error).slice(0, 400));
      await page.keyboard.type("f");
      await page.waitForTimeout(400);
      const typed = { ...(await talk(page)), value: await page.locator('[data-worker-view="talk"] [data-note]').inputValue({ timeout: 5_000 }).catch(() => null) };
      await page.evaluate(() => document.querySelector("dialog[data-graview-present]")?.focus());
      await page.keyboard.press("Home");
      await counted(page, "1 / 4");
      await page.keyboard.press("f");
      await isFull(true);
      const byF = await talk(page);
      await shot(page, "talk-full-screen");
      await page.keyboard.press("Escape");
      await isFull(false);
      await page.waitForTimeout(700);
      const escaped = await talk(page);
      await page.locator('dialog[data-graview-present] [data-testid="present-full-screen"]').click({ timeout: 5_000 }).catch(() => {});
      await isFull(true);
      const byButton = await talk(page);
      await page.locator('dialog[data-graview-present] [data-testid="present-leave"]').click({ timeout: 5_000 }).catch(() => {});
      await isFull(false);
      await page.waitForTimeout(100);
      const left = await talk(page);
      report.checks.fullScreenGoesOnAndOffByTheButtonAndF = {
        fullEnabled: true,
        offered: at.fullOffered,
        byF: { fullScreen: byF.fullScreen, pressed: byF.fullPressed, open: byF.open },
        escaped: { fullScreen: escaped.fullScreen, open: escaped.open, pressed: escaped.fullPressed },
        byButton: { fullScreen: byButton.fullScreen, open: byButton.open },
        left: { fullScreen: left.fullScreen, open: left.open, keyboard: left.keyboard },
        typed: { noted, fullScreen: typed.fullScreen, value: typed.value, count: typed.count, open: typed.open, keyboard: typed.keyboard },
        ok:
          at.fullOffered &&
          byF.fullScreen &&
          byF.fullPressed === "true" &&
          byF.open &&
          !escaped.fullScreen &&
          escaped.open &&
          escaped.fullPressed === "false" &&
          byButton.fullScreen &&
          byButton.open &&
          !left.fullScreen &&
          !left.open &&
          left.keyboard === "present-again" &&
          !typed.fullScreen &&
          typed.value === "f",
      };
    }
  }

  reach("aChangeAskedInADeckStandsOverItUntilItIsAnswered");
  const everyEngine = {};
  const pressedAgain = {};
  const givenBack = {};
  for (const engine of EVERY) {
    await browser.close();
    browser = await launchEngine(engine, { headless: !process.argv.includes("--headed") });
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    page.on("pageerror", (error) => errors.push(`${engine}: ${error.message}`));
    const DIALOG = "dialog[data-graview-confirm-act]";
    const CONFIRM = `${DIALOG} [data-confirm]`;
    const status = () => page.evaluate(() => window.__handle.store.graph.getNode("t1").status);
    /** What is drawn where the dialog stands, as the browser says. */
    const stands = () =>
      page.evaluate((selector) => {
        const dialog = document.querySelector(selector);
        const box = dialog?.querySelector("[data-confirm]")?.getBoundingClientRect();
        const at = box && document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
        const deck = document.querySelector("dialog[data-graview-present]");
        return { asked: dialog !== null, topmost: Boolean(at && dialog.contains(at)), keyboard: Boolean(dialog?.contains(document.activeElement)), fullScreen: Boolean(document.fullscreenElement), deck: deck?.open === true, slide: document.querySelector('[data-testid="present-count"]')?.textContent ?? null };
      }, DIALOG);
    const open = async (key) => {
      await ready(page, "/places/the-frame-sheet");
      await page.waitForFunction(() => document.querySelector('dialog[data-graview-present] iframe[data-guest-view="frame-sheet"]')?.hasAttribute("data-guest-view-drawn"), null, { timeout: 30_000 });
      await page.waitForFunction(() => document.querySelector('[data-testid="present-count"]')?.textContent === "1 / 2", null, { timeout: 10_000 });
      const inside = page.frames().find((one) => one.url().endsWith("/frame-sheet.html"));
      await inside.click("a");
      await page.keyboard.press(key);
      await page.waitForSelector(`${DIALOG}[open]`, { timeout: 10_000 });
      /* Long enough for what was asked to have been heard. */
      await page.waitForTimeout(1_200);
      return inside;
    };
    const runs = {};
    for (const [name, key] of [["fullScreenThenTheChange", "a"], ["theChangeThenFullScreen", "b"]]) {
      const inside = await open(key);
      const first = await stands();
      await shot(page, `sheet-${engine}-${name}`);
      /* In full screen and out of it. */
      const moved = await page.evaluate(() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).then(() => true, () => false));
      await page.waitForTimeout(700);
      const after = await stands();
      const before = await status();
      await page.waitForSelector(`${CONFIRM}[aria-disabled=false]`, { timeout: 10_000 });
      await page.click(CONFIRM, { timeout: 10_000 });
      await page.waitForFunction((selector) => document.querySelector(selector) === null, DIALOG, { timeout: 10_000 });
      await page.waitForFunction(() => window.__handle.store.graph.getNode("t1").status === "done", null, { timeout: 10_000 }).catch(() => {});
      const applied = await status();
      const told = await inside.waitForFunction(() => document.title === "applied", null, { timeout: 5_000 }).then(() => true, () => false);
      runs[name] = { first, moved, after, before, applied, told, ok: first.asked && first.topmost && first.keyboard && first.deck && first.slide === "1 / 2" && after.asked && after.topmost && after.keyboard && after.deck && before === "todo" && applied === "done" && told };
    }
    /* The deck closed: a no, and the page is the person's. */
    const inside = await open("b");
    if (await page.evaluate(() => Boolean(document.fullscreenElement))) await page.evaluate(() => document.exitFullscreen());
    await page.evaluate(() => document.querySelector("dialog[data-graview-present]").close());
    const gone = await page.waitForFunction((selector) => document.querySelector(selector) === null, DIALOG, { timeout: 5_000 }).then(() => true, () => false);
    const declined = await inside.waitForFunction(() => document.title === "declined", null, { timeout: 5_000 }).then(() => true, () => false);
    const pressed = await page.evaluate(() => {
      const heading = document.querySelector("[data-graview-bar] a, header a, nav a");
      const box = heading?.getBoundingClientRect();
      const at = box && document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
      return { modal: document.querySelector(":modal") !== null, answers: Boolean(heading && at && (heading.contains(at) || at.contains(heading))) };
    });
    runs.theDeckClosed = { gone, declined, ...pressed, status: await status(), ok: gone && declined && !pressed.modal && pressed.answers && (await status()) === "todo" };
    /* Told no three times, a view that goes on asking is asked of again once the person presses in it. */
    const sheet = await open("c");
    await page.evaluate((selector) => {
      window.__asked = 1;
      new MutationObserver((all) => (window.__asked += all.flatMap((one) => [...one.addedNodes]).filter((one) => one.matches?.(selector)).length)).observe(document.querySelector("dialog[data-graview-present]"), { childList: true, subtree: true });
    }, DIALOG);
    await page.keyboard.press("Escape");
    for (let no = 1; no < 3; no += 1) {
      await page.waitForSelector(`${DIALOG}[open]`, { timeout: 10_000 });
      await page.keyboard.press("Escape");
    }
    /* Long enough for it to have asked again, with the page left alone. */
    await page.waitForTimeout(14_000);
    const quiet = await page.evaluate(() => window.__asked);
    /* Told no at Escape on Cancel, the keyboard is back on the view that asked, not on the page's body (Graview HQ feature:f-place-lens-cancel-keeps-keyboard). */
    const onTheView = await page.evaluate(() => ({ on: document.activeElement?.tagName.toLowerCase() ?? null, view: document.activeElement?.getAttribute("data-guest-view") ?? null }));
    givenBack[engine] = { ...onTheView, ok: onTheView.on === "iframe" && onTheView.view === "frame-sheet" };
    /*
     * THE PRESS, ONCE. The view asks again the moment the press is heard,
     * so on a quick machine its dialog opens between the press's down and
     * its up; Playwright's click then found the dialog over the link, called
     * the press intercepted and pressed again and again for thirty seconds,
     * and the step threw. The press is made once (`force`, no retry), and a
     * dialog already standing before it is a fourth ask with nothing
     * pressed, said by the claim.
     */
    const standing = await page.evaluate((selector) => document.querySelector(selector) !== null, DIALOG);
    if (!standing) await sheet.click("a", { force: true, timeout: 10_000 });
    const again = !standing && (await page.waitForSelector(`${DIALOG}[open]`, { timeout: 10_000 }).then(() => true, () => false));
    pressedAgain[engine] = { quiet, standing, again, ok: quiet === 3 && !standing && again };
    everyEngine[engine] = { ...runs, ok: Object.values(runs).every((one) => one.ok) };
  }
  report.checks.aChangeAskedInADeckStandsOverItUntilItIsAnswered = { ...everyEngine, ok: Object.values(everyEngine).every((one) => one.ok) };
  report.checks.aViewToldNoThreeTimesAsksAgainOnceItIsPressed = { ...pressedAgain, ok: Object.values(pressedAgain).every((one) => one.ok) };
  report.checks.escapeOnCancelGivesTheKeyboardBackToTheViewThatAsked = { ...givenBack, ok: Object.values(givenBack).every((one) => one.ok) };

  reach.done();
  report.pageErrors = errors;
  report.passed = Object.values(report.checks).every((check) => check.ok) && errors.length === 0;
} catch (error) {
  reach.done();
  if (!report.checks[reach.at()]) report.checks[reach.at()] = { ok: false, stopped: String(error) };
  report.stoppedAt = reach.at();
  report.error = String(error);
  report.passed = false;
} finally {
  await browser?.close();
  host?.stop();
}

writeFileSync(resolve(repoRoot, "docs/present.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report.checks, null, 1)}\n\nwrote docs/present.json\n`);
process.exit(report.passed ? 0 : 1);
