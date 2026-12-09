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
 * A FRAME VIEW THAT PRESENTS (Graview HQ feature:f-frame-view-present):
 * "The frame deck", three slides marked `data-slide` in a sandboxed frame's
 * own document, whose manifest says `present: true`. The host's keys step
 * it, the frame showing one slide at a time and the host's count saying the
 * same; a key pressed in the frame steps it too; Escape pressed in the frame
 * leaves, every slide drawn again; and Present opens it where it stood.
 *
 * Claims (docs/present.json):
 *   aViewPresentsFullScreenAndStepsWithTheKeys
 *   aViewSaidForARoleIsDrawnOnlyForIt
 *   aFrameViewPresentsAndStepsItsOwnSlides
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { vacant } from "./lib/serve.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";
import { portFor } from "./lib/ports.mjs";
import { deadline } from "./lib/deadline.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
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
const FRAME_DECK = { name: "frame-deck", title: "The frame deck", attach: "task", cardinality: "many", present: true };
/** The frame's page: three slides in its own document, each as tall as the window, the second a flex box of the page's own. */
const FRAME_DECK_PAGE = () => `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>body{margin:0;font-family:system-ui}section{box-sizing:border-box;min-height:320px;padding:48px;text-align:center}section.flex{display:flex;flex-direction:column;align-items:center}</style></head><body>
<section data-slide><h2>One</h2><p><a href="#one">The first slide.</a></p></section>
<section data-slide class="flex"><h2>Two</h2><p><a href="#two">The second slide.</a></p></section>
<section data-slide><h2>Three</h2><p><a href="#three">The last slide.</a></p></section>
<script>${readFileSync(resolve(repoRoot, "packages/guest/client.js"), "utf8").replace(/<\/script/gi, "<\\/script")}</script><script>
const guest = GraviewGuest.connect();
guest.autoSize();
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
        const compiled = compileDocumentWithoutCheck({ ...tasks, pages: {} }, { today: () => "2026-09-01" });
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
            registerFrameView(registry, { manifest: ${JSON.stringify(FRAME_DECK)}, url: "/frame-deck.html" });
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
  }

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
