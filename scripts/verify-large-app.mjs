#!/usr/bin/env node
/**
 * A LARGE APP STAYS QUICK: OPENING, MOVING, SCROLLING AND A CHANGE FROM
 * ANOTHER SESSION, TIMED ON A BUSY FACTORY'S HEADQUARTERS.
 *
 * Graview HQ feature:f-hq-feels-laggy. A software factory's headquarters
 * on Graview Cloud — about a thousand features, three hundred briefs,
 * requests, releases and runs, nearly four hundred leases its workers renew
 * every few minutes, and worker views of its own on the home and on a
 * Roadmap place — "feels pretty laggy": slowest opening pages, and
 * scrolling, most on the Roadmap and the home.
 *
 * The app is `scripts/fixtures/large-app/`: its declaration (that
 * headquarters' kinds, computed values, rules, acts, lists and places), a
 * seed made the same every run at its counts (2,758 records, about 4,500
 * links, its long text as long; every word made up), and three worker
 * views shaped like its own: a home that reads eight kinds and draws a
 * floor of the work, a Roadmap of every feature in three columns, and a
 * changelog of every release. It is served as `graview preview` serves an
 * app — the store over the wire, the page opened on the state it is handed
 * — on a page bundled as Cloud bundles its shell, with the three views
 * registered as Cloud registers an app's views. A desk (1440 × 900) and a
 * phone (390 × 844, the CPU four times slower) each ask:
 *
 *   opening the home cold, it is drawn and settled within its budget;
 *   moving from the home to the Roadmap, and back, each is drawn within
 *   its budget;
 *   scrolling the home and the Roadmap from top to bottom and back, no
 *   frame takes longer than its budget;
 *   a lease renewed by another session while the Roadmap is open, which
 *   reads no lease, hands its view nothing and costs the page next to no
 *   main-thread time; and while the home is open, which does read leases,
 *   it hands the home's view what changed and costs the page less than its
 *   budget, however many records the view reads;
 *   and the home put away, as a phone puts a page away, and three hundred
 *   changes made by another session meanwhile, then shown again (Graview
 *   HQ feature:f-view-stopped-after-phone-wakes): its view is drawn, not
 *   stopped and the plain page drawn in its place, and it is handed those
 *   changes in a few pushes, not one a change.
 *
 * Chromium only: the CPU throttle is DevTools'. The watch is not attached;
 * its observers would run inside what is timed. Each number is the median
 * of `--runs` (3; 1 with `--quick`, which measures the desk alone).
 *
 *   node scripts/verify-large-app.mjs [--runs=3] [--quick] [--probe] [--trace=<dir>] [--unminified]
 *
 * `--probe` prints every number and holds no budget; `--trace` writes a
 * Chrome trace of each step into <dir>, and `--unminified` bundles the page
 * with its names for that trace to read. Writes docs/large-app.json.
 */
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createMemoryAdapter } from "../packages/core/dist/index.js";
import { servePreview } from "../packages/ship/dist/index.js";
import { englishOnly, noStudio, workspaceSources } from "./lib/hosted-page.mjs";
import { portFor } from "./lib/ports.mjs";
import { vacant } from "./lib/serve.mjs";
import { LIVE_LEASES, largeAppSeed } from "./fixtures/large-app/seed.mjs";
import { VIEWS } from "./fixtures/large-app/views.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const QUICK = process.argv.includes("--quick") || process.env["GRAVIEW_QUICK"] === "1";
const PROBE = process.argv.includes("--probe");
const RUNS = Number(process.argv.find((arg) => arg.startsWith("--runs="))?.slice("--runs=".length) ?? (QUICK ? 1 : 3));
const TRACE = process.argv.find((arg) => arg.startsWith("--trace="))?.slice("--trace=".length);
/** `--unminified`: the page bundled with its names, for a profile to read. */
const UNMINIFIED = process.argv.includes("--unminified");
const OUT = process.argv.find((arg) => arg.startsWith("--out="))?.slice("--out=".length) ?? "docs/large-app.json";

const PROFILES = [
  { name: "desk", viewport: { width: 1440, height: 900 }, cpu: 1 },
  { name: "phone", viewport: { width: 390, height: 844 }, cpu: 4 },
];

/** Another session: a worker renewing its lease while a person reads. */
const WORKER = { kind: "human", id: "u:worker", roles: ["editor"] };

/* ── the page, bundled as Cloud bundles its shell, with the app's own views ── */

const ENTRY = `
import { appFromOrCompile, sayFindings } from "@graview/core/compiled";
import { mount, preload } from "@graview/embed";
import { registerWorkerView } from "@graview/guest/host/views";
import { openRemote, remoteViews } from "@graview/ship/browser";
const VIEWS = __VIEWS__;
const root = document.getElementById("graview-app");
window.__failures = [];
const facing = preload("pages");
const handed = await (await fetch("/graview/document")).json();
const compiled = await appFromOrCompile(handed);
if (!compiled.ok) throw new Error(sayFindings(compiled.findings));
const app = compiled.app;
const principal = handed.principal;
const remote = await openRemote({ app, url: location.origin, principal, live: true, subprotocol: true, pollMs: 1200, ...(handed.state ? { state: handed.state, openTimeoutMs: 0 } : { openTimeoutMs: 3000 }) });
const keptViews = remoteViews({ url: location.origin, principal, ...(handed.views ? { state: handed.views } : {}) });
await Promise.all([facing, keptViews.ready]);
const handle = mount(root, {
  app,
  views: (_schema, registry) => VIEWS.reduce((views, { manifest, source }) => registerWorkerView(views, { manifest, worker: { source }, onFailure: (reason, said, facts) => window.__failures.push({ view: manifest.name, reason, said, facts }) }), registry),
  remote,
  principal,
  studio: false,
  face: "pages",
  routing: "address",
  bar: true,
  height: "100dvh",
  label: app.name,
  heading: 1,
  keptViews,
  sceneUnderPages: false,
});
window.__graview = handle;
void handle.drawn().then(() => (window.__graviewReady = true));
`;

async function buildPage() {
  const esbuild = createRequire(join(repoRoot, "packages/embed/package.json"))("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-large-app-"));
  await esbuild.build({
    stdin: { contents: ENTRY.replace("__VIEWS__", JSON.stringify(VIEWS)), resolveDir: resolve(repoRoot, "packages/embed"), loader: "js" },
    bundle: true,
    format: "esm",
    splitting: true,
    platform: "browser",
    target: "es2022",
    minify: !UNMINIFIED,
    outdir: out,
    entryNames: "page",
    chunkNames: "chunk.[hash]",
    define: { "process.env.NODE_ENV": '"production"' },
    jsx: "automatic",
    plugins: [englishOnly, noStudio, workspaceSources(repoRoot)],
    logLevel: "warning",
  });
  writeFileSync(
    join(out, "index.html"),
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>A large app</title><style>html,body{margin:0;height:100%}#graview-app{min-height:100dvh}</style></head><body><div id="graview-app"></div><script type="module" src="/page.js"></script></body></html>`,
  );
  return out;
}

/* ── what is timed in the page ────────────────────────────────────────── */

function timers() {
  const w = window;
  w.__long = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) w.__long.push({ start: entry.startTime, end: entry.startTime + entry.duration });
  }).observe({ type: "longtask", buffered: true });
  // Each push of a worker view's props, by view: when, and how many records it carried.
  w.__pushes = [];
  const hook = (proto) => {
    const post = proto.postMessage;
    proto.postMessage = function (message, ...rest) {
      if (message && typeof message === "object" && message.type === "props" && message.props) w.__pushes.push({ at: performance.now(), view: message.props.view, nodes: (message.props.nodes ?? []).length + (message.props.node ? 1 : 0), changed: Array.isArray(message.props.changed) ? message.props.changed.length : undefined });
      return post.call(this, message, ...rest);
    };
  };
  hook(Worker.prototype);
  hook(MessagePort.prototype);
  // The moment a place says it has drawn and settled (`data-graview-drawn`), every time it does.
  w.__drawn = [];
  new MutationObserver((records) => {
    for (const record of records) if (record.type === "attributes" ? record.target.hasAttribute("data-graview-drawn") : false) w.__drawn.push(performance.now());
    if (document.querySelector("[data-graview-drawn]") && w.__drawn.length === 0) w.__drawn.push(performance.now());
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-graview-drawn"] });
  let ready = false;
  Object.defineProperty(w, "__graviewReady", {
    configurable: true,
    get: () => ready,
    set: (value) => {
      ready = value;
      if (value === true && w.__useful === undefined) requestAnimationFrame(() => setTimeout(() => (w.__useful ??= performance.now()), 0));
    },
  });
  // The page put away and shown again, as a phone does it: said by `visibilityState` and `visibilitychange`, no `freeze`.
  let shownAs = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => shownAs });
  Object.defineProperty(document, "hidden", { configurable: true, get: () => shownAs === "hidden" });
  w.__shown = (shown) => {
    shownAs = shown ? "visible" : "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
  };
  // Frames, while asked: each frame's start, for the longest gap between two.
  w.__frames = null;
  const tick = (at) => {
    if (w.__frames) w.__frames.push(at);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const median = (values) => {
  const sorted = [...values].filter((value) => typeof value === "number").sort((a, b) => a - b);
  return sorted.length === 0 ? null : Math.round(sorted[Math.floor(sorted.length / 2)]);
};

/** What the main thread spent since `from`, by DevTools' own count. */
async function metrics(cdp) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  const of = (name) => (metrics.find((one) => one.name === name)?.value ?? 0) * 1000;
  return { task: of("TaskDuration"), script: of("ScriptDuration"), layout: of("LayoutDuration"), style: of("RecalcStyleDuration") };
}
const spent = (before, after) => Object.fromEntries(Object.keys(after).map((key) => [key, Math.round(after[key] - before[key])]));

/*
 * THE MACHINE, MEASURED IN THE SAME PAGE. GitHub's runners differ:
 * on one machine 0.4.11, 0.4.12 and main agree within 2%, while across
 * runner CPUs (AMD EPYC 9V74, EPYC 7763, Intel Xeon 8370C) the same code
 * takes 15–20% longer, and Nightly lands on slower machines still. So before
 * each timed step the page times a fixed piece of script work — objects
 * made, kept in a map and read back, like a fold — its best of three, and
 * each time is held to its budget as `measured / factor`, factor
 * `max(1, observed / REFERENCE_MS)` and at most FACTOR_MOST (below). The
 * work is timed with the phone's throttle lifted, and the throttle put
 * back before the step: the throttle is a fixed multiple of the machine,
 * and under it the work's time strayed by the runner (an AMD EPYC 9V45
 * read 1.35–1.65 times the fastest's on the phone and 1.0 at a desk, and
 * took the phone's steps in the fastest's time). The reference is the low
 * end of the work's time on the fastest runner seen, an Intel Xeon
 * 6975P-C, 25–29 ms (an AMD EPYC 7763 took 34–42, a third longer, as it
 * took the steps a third to two thirds longer), so there the budgets are
 * the ones set, within the work's own noise of a tenth, and a slower
 * machine is given room in step with how much slower it is, with no cliff.
 * A step slowed by the code and not by the machine still fails: the work
 * timed is the same on every build. It runs beside the app's heap, so the
 * heap's size is kept with each time (`heap`), and a collection before and
 * after it leaves the step that follows a heap with none of its garbage —
 * which main's steps never had, a little room the budgets did not count.
 * The open's machine is timed on a page of its own, throttled alike, so
 * the open's own counts carry none of it.
 */
const REFERENCE_MS = 25;

/** The fixed work's best of three, in milliseconds, timed in the page. */
const referenceWork = (page) =>
  page.evaluate(() => {
    let best = Infinity;
    for (let turn = 0; turn < 3; turn++) {
      const began = performance.now();
      const kept = new Map();
      for (let i = 0; i < 200_000; i++) kept.set(`k${i % 50_000}`, { id: `k${i}`, n: i });
      let sum = 0;
      for (const value of kept.values()) sum += value.n;
      if (sum < 0) throw new Error("unreachable");
      best = Math.min(best, performance.now() - began);
    }
    return Math.round(best * 10) / 10;
  });

/** The machine timed, its throttle lifted and put back, collected before and after so no collection of the page's or the work's lands in the work or in the step that follows: the work's time, and the page's heap in MB. */
async function timeTheMachine(page, cdp, profile) {
  await cdp.send("HeapProfiler.collectGarbage");
  if (profile.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  let reference;
  try {
    reference = await referenceWork(page);
  } finally {
    if (profile.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
  }
  await cdp.send("HeapProfiler.collectGarbage");
  const { usedSize } = await cdp.send("Runtime.getHeapUsage");
  return { reference, heap: Math.round(usedSize / 1e5) / 10 };
}

/** A step, its machine timed just before it in the same page: the step's result, with the work's time (`reference`) and the heap beside it on it. */
async function besideTheMachine(page, cdp, profile, step) {
  const machine = await timeTheMachine(page, cdp, profile);
  return { ...(await step()), ...machine };
}

/** The machine before the open, timed on a page of its own in the same context, then closed. */
async function machineBeforeTheOpen(context) {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  try {
    return await timeTheMachine(page, cdp, { cpu: 1 });
  } finally {
    await page.close();
  }
}

/** Wait until the main thread has been quiet `quiet` ms since `from`, and say when its last long task ended. */
async function settledAfter(page, from, { quiet = 1_500, limit = 30_000 } = {}) {
  return page.evaluate(
    ({ from, quiet, limit }) =>
      new Promise((done) => {
        const started = performance.now();
        const tick = () => {
          const now = performance.now();
          const last = window.__long.filter((task) => task.end > from).reduce((latest, task) => Math.max(latest, task.end), from);
          if (now - last >= quiet || now - started > limit) done(last);
          else setTimeout(tick, 100);
        };
        tick();
      }),
    { from, quiet, limit },
  );
}

const longSince = (page, from, until = Infinity) =>
  page.evaluate(({ from, until }) => {
    const tasks = window.__long.filter((task) => task.start >= from && task.start < until);
    return { total: Math.round(tasks.reduce((sum, task) => sum + task.end - task.start, 0)), longest: Math.round(tasks.reduce((most, task) => Math.max(most, task.end - task.start), 0)) };
  }, { from, until });

async function contextFor(browser, profile) {
  const context = await browser.newContext({ viewport: profile.viewport, deviceScaleFactor: 1, colorScheme: "light" });
  const page = await context.newPage();
  await page.addInitScript(timers);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  if (profile.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
  return { context, page, cdp };
}

async function traced(cdp, name, step) {
  if (!TRACE) return step();
  mkdirSync(TRACE, { recursive: true });
  const chunks = [];
  cdp.on("Tracing.dataCollected", ({ value }) => chunks.push(...value));
  await cdp.send("Tracing.start", { categories: "devtools.timeline,v8.execute,disabled-by-default-devtools.timeline,disabled-by-default-v8.cpu_profiler,blink.user_timing", transferMode: "ReportEvents" });
  const result = await step();
  const done = new Promise((resolve) => cdp.once("Tracing.tracingComplete", resolve));
  await cdp.send("Tracing.end");
  await done;
  writeFileSync(join(TRACE, `${name}.json`), JSON.stringify({ traceEvents: chunks }));
  return result;
}

/** The place a link names, pressed as a person presses it: on the bar, or in the app's menu where the bar has no room. */
async function go(page, cdp, place) {
  const before = await metrics(cdp);
  const timing = await page.evaluate(
    (place) =>
      new Promise((done, fail) => {
        const links = [...document.querySelectorAll(`a[href]`)].filter((one) => new URL(one.href).pathname.replace(/\/$/, "") === place.replace(/\/$/, ""));
        const link = links.find((one) => one.getClientRects().length > 0) ?? links[0];
        if (!link) return fail(new Error(`no link to ${place}`));
        const drawnBefore = window.__drawn.length;
        const start = performance.now();
        const wait = () => {
          if (window.__drawn.length > drawnBefore && location.pathname.replace(/\/$/, "") === place.replace(/\/$/, "")) return requestAnimationFrame(() => setTimeout(() => done({ start, painted: performance.now() }), 0));
          if (performance.now() - start > 60_000) return fail(new Error(`${place} not drawn within 60 s`));
          setTimeout(wait, 10);
        };
        link.click();
        wait();
      }),
    place,
  );
  const settled = await settledAfter(page, timing.painted);
  const long = await longSince(page, timing.start);
  return { painted: Math.round(timing.painted - timing.start), settled: Math.round(Math.max(settled, timing.painted) - timing.start), longTasks: long.total, longest: long.longest, main: spent(before, await metrics(cdp)) };
}

/** Scrolled from top to bottom and back with the wheel, a notch at a time: the frames it took. */
async function scrolled(page, cdp) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(page.viewportSize().width / 2, page.viewportSize().height / 2);
  const height = await page.evaluate(() => Math.max(document.scrollingElement.scrollHeight, ...[...document.querySelectorAll("*")].filter((one) => one.scrollHeight > one.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(one).overflowY)).map((one) => one.scrollHeight)));
  const before = await metrics(cdp);
  await page.evaluate(() => (window.__frames = []));
  const from = await page.evaluate(() => performance.now());
  const notches = Math.min(80, Math.ceil(height / 100));
  for (let at = 0; at < notches; at++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(16);
  }
  for (let at = 0; at < notches; at++) {
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(300);
  const frames = await page.evaluate(() => {
    const at = window.__frames;
    window.__frames = null;
    const gaps = at.slice(1).map((one, index) => one - at[index]);
    const sorted = [...gaps].sort((a, b) => a - b);
    return { count: gaps.length, longest: Math.round(sorted.at(-1) ?? 0), p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] ?? 0), over50: gaps.filter((gap) => gap > 50).length };
  });
  const long = await longSince(page, from);
  return { height, ...frames, longTasks: long.total, main: spent(before, await metrics(cdp)) };
}

/** A lease renewed by another session while the page is open, `times` times: what each cost the page, and what its views were handed. */
async function renewed(page, cdp, served, times = 3) {
  const each = [];
  for (let at = 0; at < times; at++) {
    const live = LIVE_LEASES[at % LIVE_LEASES.length];
    await settledAfter(page, await page.evaluate(() => performance.now()), { quiet: 800 });
    const before = await metrics(cdp);
    const from = await page.evaluate(() => performance.now());
    const pushedBefore = await page.evaluate(() => window.__pushes.length);
    served.store.apply({ name: "renew-lease", args: { id: live.id, by: live.holder, until: new Date(Date.now() + 5 * 3_600_000).toISOString(), doing: `step ${at + 2}` } }, { author: WORKER });
    await page.waitForTimeout(1_200);
    await settledAfter(page, from, { quiet: 800 });
    const long = await longSince(page, from);
    const pushes = await page.evaluate((from) => window.__pushes.slice(from), pushedBefore);
    each.push({ longTasks: long.total, longest: long.longest, main: spent(before, await metrics(cdp)), pushes });
  }
  return {
    longTasks: median(each.map((one) => one.longTasks)),
    longest: median(each.map((one) => one.longest)),
    task: median(each.map((one) => one.main.task)),
    script: median(each.map((one) => one.main.script)),
    layout: median(each.map((one) => one.main.layout)),
    style: median(each.map((one) => one.main.style)),
    pushes: each.map((one) => one.pushes.map((push) => ({ view: push.view, nodes: push.nodes, ...(push.changed !== undefined ? { changed: push.changed } : {}) }))),
  };
}

/*
 * PUT AWAY WITH CHANGES WAITING (Graview HQ feature:f-view-stopped-after-phone-wakes).
 * The page is hidden, then held still as a phone holds a page in the
 * background (the debugger paused: nothing of it runs, and no `freeze` is
 * said), while another session renews a lease three hundred times; then it
 * runs again, takes in what came meanwhile, and is shown. What its home's
 * view was handed from then, whether it was stopped, and whether it is drawn.
 */
const WAITING = 300;
async function woken(page, cdp, served) {
  await settledAfter(page, await page.evaluate(() => performance.now()), { quiet: 800 });
  const pushedBefore = await page.evaluate(() => window.__pushes.length);
  await page.evaluate(() => window.__shown(false));
  await page.waitForTimeout(300);
  await cdp.send("Debugger.enable");
  await cdp.send("Debugger.pause");
  const heldAt = Date.now();
  for (let at = 0; at < WAITING; at++) {
    const live = LIVE_LEASES[at % LIVE_LEASES.length];
    served.store.apply({ name: "renew-lease", args: { id: live.id, by: live.holder, until: new Date(Date.now() + 5 * 3_600_000).toISOString(), doing: `woken ${at + 1}` } }, { author: WORKER });
  }
  const want = served.store.servedSeq;
  await page.waitForTimeout(Math.max(0, 5_000 - (Date.now() - heldAt)));
  await cdp.send("Debugger.resume");
  await cdp.send("Debugger.disable");
  await page.evaluate(() => window.__shown(true));
  const shownAt = await page.evaluate(() => performance.now());
  // Caught up, and its home drawn what stands now (or stopped).
  await page.waitForFunction((want) => (window.__graview.store.servedSeq >= want && document.querySelector('[data-worker-view="factory-floor"][data-worker-view-drawn]')) || window.__failures.length > 0, want, { timeout: 90_000, polling: 100 }).catch(() => undefined);
  await settledAfter(page, shownAt, { quiet: 1_500, limit: 60_000 });
  return page.evaluate(
    ({ pushedBefore, want, shownAt }) => ({
      caughtUp: window.__graview.store.servedSeq >= want,
      drawn: document.querySelector('[data-worker-view="factory-floor"][data-worker-view-drawn]') !== null,
      failures: window.__failures.map((one) => ({ ...one })),
      pushes: window.__pushes.slice(pushedBefore).filter((push) => push.view === "factory-floor").length,
      settledMs: Math.round(performance.now() - shownAt),
    }),
    { pushedBefore, want, shownAt },
  );
}

async function measure(browser, base, served, profile) {
  const runs = [];
  for (let run = 0; run < RUNS; run++) {
    const { context, page, cdp } = await contextFor(browser, profile);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const result = { errors };
    // The machine, on a page of its own, before the home is opened.
    const openMachine = await machineBeforeTheOpen(context);
    // Cold: the home, from nothing.
    await traced(cdp, `${profile.name}-${run}-open`, async () => {
      // The routed face, whose first draw and renewals its budgets were measured on: the preview draws the one face unless told (`?graview-one-face=0`, HQ feature:f-preview-draws-the-one-face).
      await page.goto(`${base}/?graview-one-face=0`, { waitUntil: "commit" });
      await page.waitForFunction(() => window.__useful !== undefined, null, { timeout: 120_000, polling: 50 });
      await page.waitForFunction(() => window.__drawn.length > 0, null, { timeout: 60_000, polling: 50 });
      const { useful, drawn } = await page.evaluate(() => ({ useful: window.__useful, drawn: window.__drawn[0] }));
      const settled = await settledAfter(page, useful);
      const long = await longSince(page, 0);
      result.open = { useful: Math.round(useful), drawn: Math.round(drawn), settled: Math.round(Math.max(settled, drawn)), longTasks: long.total, longest: long.longest, main: spent({ task: 0, script: 0, layout: 0, style: 0 }, await metrics(cdp)), ...openMachine };
    });
    const roadmap = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((one) => new URL(one.href).pathname).find((path) => /roadmap$/.test(path)));
    if (!roadmap) throw new Error("the home links to no Roadmap");
    result.homeScroll = await besideTheMachine(page, cdp, profile, () => traced(cdp, `${profile.name}-${run}-home-scroll`, () => scrolled(page, cdp)));
    result.homeRenewed = await besideTheMachine(page, cdp, profile, () => traced(cdp, `${profile.name}-${run}-home-renewed`, () => renewed(page, cdp, served)));
    result.toRoadmap = await besideTheMachine(page, cdp, profile, () => traced(cdp, `${profile.name}-${run}-to-roadmap`, () => go(page, cdp, roadmap)));
    result.roadmapScroll = await besideTheMachine(page, cdp, profile, () => traced(cdp, `${profile.name}-${run}-roadmap-scroll`, () => scrolled(page, cdp)));
    result.roadmapRenewed = await besideTheMachine(page, cdp, profile, () => traced(cdp, `${profile.name}-${run}-roadmap-renewed`, () => renewed(page, cdp, served)));
    result.toHome = await besideTheMachine(page, cdp, profile, () => traced(cdp, `${profile.name}-${run}-to-home`, () => go(page, cdp, "/")));
    // Put away with changes waiting, once a profile: last, since its changes stay in the served app.
    if (run === 0) result.woken = await woken(page, cdp, served);
    runs.push(result);
    await context.close();
  }
  const of = (step, key) => median(runs.map((one) => (key.includes(".") ? key.split(".").reduce((at, part) => at?.[part], one[step]) : one[step]?.[key])));
  return {
    open: { useful: of("open", "useful"), drawn: of("open", "drawn"), settled: of("open", "settled"), longTasks: of("open", "longTasks"), longest: of("open", "longest"), task: of("open", "main.task"), script: of("open", "main.script"), layout: of("open", "main.layout"), style: of("open", "main.style") },
    toRoadmap: { painted: of("toRoadmap", "painted"), settled: of("toRoadmap", "settled"), longTasks: of("toRoadmap", "longTasks"), task: of("toRoadmap", "main.task") },
    toHome: { painted: of("toHome", "painted"), settled: of("toHome", "settled"), longTasks: of("toHome", "longTasks"), task: of("toHome", "main.task") },
    homeScroll: { longest: of("homeScroll", "longest"), p95: of("homeScroll", "p95"), over50: of("homeScroll", "over50"), longTasks: of("homeScroll", "longTasks"), height: of("homeScroll", "height") },
    roadmapScroll: { longest: of("roadmapScroll", "longest"), p95: of("roadmapScroll", "p95"), over50: of("roadmapScroll", "over50"), longTasks: of("roadmapScroll", "longTasks"), height: of("roadmapScroll", "height") },
    homeRenewed: { longTasks: of("homeRenewed", "longTasks"), longest: of("homeRenewed", "longest"), task: of("homeRenewed", "task"), script: of("homeRenewed", "script"), pushes: runs.flatMap((one) => one.homeRenewed.pushes) },
    roadmapRenewed: { longTasks: of("roadmapRenewed", "longTasks"), longest: of("roadmapRenewed", "longest"), task: of("roadmapRenewed", "task"), script: of("roadmapRenewed", "script"), pushes: runs.flatMap((one) => one.roadmapRenewed.pushes) },
    woken: runs[0]?.woken,
    errors: runs.flatMap((one) => one.errors),
    // The fixed work's time before each step, by run: what each step's factor is worked out from.
    reference: Object.fromEntries(["open", "homeScroll", "homeRenewed", "toRoadmap", "roadmapScroll", "roadmapRenewed", "toHome"].map((step) => [step, runs.map((one) => one[step]?.reference)])),
    // The page's heap in MB beside each of those, so a build whose heap grew, and whose reference slowed with it, shows.
    heap: Object.fromEntries(["open", "homeScroll", "homeRenewed", "toRoadmap", "roadmapScroll", "roadmapRenewed", "toHome"].map((step) => [step, runs.map((one) => one[step]?.heap)])),
    runs,
  };
}

/* ── what is held ──────────────────────────────────────────────────────── */

/*
 * BUDGETS, FROM WHAT WAS MEASURED, WITH ROOM. On a laptop (Chromium, the
 * median of three), before this harness's change, a lease renewed with the
 * Roadmap open cost a phone a 267 ms task and handed its view its thousand
 * features twice; with the home open, 342 ms and the home's 2,652 records
 * twice. After: the Roadmap nothing and 60 ms, the home once and 157 ms.
 * GitHub's runner takes about twice a laptop's time on the phone: 112 ms
 * and 326–355 ms there, opening in 3.6–3.7 s and moving in 0.93–0.96 s; at
 * a desk 1.5 s, 0.43–0.53 s, and 0 and 81 ms. Each budget is the runner's
 * number and a third again, below what the runner would take before.
 */
const BUDGETS = {
  desk: { drawn: 2_500, moved: 900, frame: 120, roadmapRenewed: 60, homeRenewed: 150 },
  phone: { drawn: 5_000, moved: 1_400, frame: 120, roadmapRenewed: 180, homeRenewed: 480 },
};

/*
 * At most twice the reference: the slowest runner seen took the steps about
 * 1.8 times the fastest's time, and a reference slowed past that by a
 * moment's noise (or by the page it runs in) would hand a step more room
 * than any machine needs.
 */
const FACTOR_MOST = 2;

/** A step's factor in one run: how much slower than the reference this machine did the fixed work just before it, never under 1 nor over FACTOR_MOST. */
const factorOf = (reference) => Math.min(FACTOR_MOST, Math.max(1, reference / REFERENCE_MS));

/**
 * A time held to its budget beside the machine: in each run the reference
 * is timed just before the step, so a runner slow for a while slows both
 * alike (a moment busy during the step alone is not matched; the median
 * is for that), and each run's pair (the step's time, the factor measured just
 * before it) gives a scaled time. The claim holds the median of them, as
 * the harness held the median of the times before: the least would favor
 * the run whose reference noise slowed most, and let one run in three
 * carry a regression the other two show. The pair it names is that run's.
 */
function scaledOf(runs, step, key) {
  const pairs = [];
  for (const run of runs) {
    const measured = run[step]?.[key];
    const reference = run[step]?.reference;
    if (typeof measured !== "number" || typeof reference !== "number") continue;
    const factor = factorOf(reference);
    pairs.push({ measured, reference, factor, scaled: measured / factor });
  }
  if (pairs.length === 0) return { measured: null, factor: null, scaled: null };
  const held = pairs.sort((a, b) => a.scaled - b.scaled)[Math.floor(pairs.length / 2)];
  return { measured: held.measured, reference: held.reference, factor: Math.round(held.factor * 100) / 100, scaled: Math.round(held.scaled) };
}

/** The named claims one profile's numbers hold, or fail by name. */
function claimsOf(profile, measured) {
  const budget = BUDGETS[profile];
  const claim = (ok, measured, budget) => ({ ok, measured, ...(budget !== undefined ? { budget } : {}) });
  /** A time claim: its scaled time within its budget, with what was measured, the factor and the scaled time on it. */
  const timed = (step, key, budget) => {
    const held = scaledOf(measured.runs, step, key);
    return { ok: held.scaled !== null && held.scaled <= budget, ...held, budget };
  };
  const pushesOf = (step) => measured[step].pushes;
  const roadmapPushes = pushesOf("roadmapRenewed").flat().filter((push) => push.view === "roadmap").length;
  const homePushes = pushesOf("homeRenewed").map((each) => each.filter((push) => push.view === "factory-floor").length);
  return {
    [`${profile}: the home opens cold and is drawn within its budget`]: timed("open", "drawn", budget.drawn),
    [`${profile}: the Roadmap, gone to from the home, is drawn within its budget`]: timed("toRoadmap", "painted", budget.moved),
    [`${profile}: the home, gone back to, is drawn within its budget`]: timed("toHome", "painted", budget.moved),
    [`${profile}: no frame scrolling the home takes longer than its budget`]: timed("homeScroll", "longest", budget.frame),
    [`${profile}: no frame scrolling the Roadmap takes longer than its budget`]: timed("roadmapScroll", "longest", budget.frame),
    [`${profile}: a lease renewed elsewhere hands the Roadmap's view nothing, which reads no lease`]: claim(roadmapPushes === 0, roadmapPushes),
    [`${profile}: a lease renewed elsewhere costs the page under the Roadmap no task past its budget`]: timed("roadmapRenewed", "longest", budget.roadmapRenewed),
    [`${profile}: a lease renewed elsewhere hands the home's view, which reads leases, what changed once`]: claim(homePushes.every((count) => count === 1), homePushes.join(",")),
    [`${profile}: a lease renewed elsewhere costs the page under the home no task past its budget`]: timed("homeRenewed", "longest", budget.homeRenewed),
    [`${profile}: the home, put away with ${WAITING} changes waiting and shown again, is drawn, not stopped`]: claim(measured.woken?.caughtUp === true && measured.woken.drawn && measured.woken.failures.length === 0, measured.woken ? (measured.woken.failures[0] ? `stopped: ${JSON.stringify(measured.woken.failures[0])}` : `drawn ${measured.woken.drawn}, caught up ${measured.woken.caughtUp}`) : "not measured"),
    [`${profile}: the home's view is handed those ${WAITING} changes in a few pushes, not one a change`]: claim(measured.woken !== undefined && measured.woken.pushes >= 1 && measured.woken.pushes <= 10, measured.woken?.pushes ?? "not measured"),
    [`${profile}: no page error`]: claim(measured.errors.length === 0, measured.errors.length),
  };
}

/* ── the run ──────────────────────────────────────────────────────────── */

const report = { at: new Date().toISOString(), engine: "chromium", runner: { cpu: cpus()[0]?.model?.trim() ?? "unknown", cores: cpus().length }, reference: REFERENCE_MS, runs: RUNS, profiles: PROFILES.map(({ name, viewport, cpu }) => ({ name, viewport, cpu })), measured: {}, checks: {} };
let browser;
let preview;
let page;
try {
  const document = JSON.parse(readFileSync(resolve(repoRoot, "scripts/fixtures/large-app/large-app.gdd.json"), "utf8"));
  const seed = largeAppSeed(new Date());
  report.app = { records: seed.nodes.length, links: seed.edges.length, seedBytes: JSON.stringify(seed).length };
  page = await buildPage();
  await vacant(portFor("large-app"));
  preview = await servePreview({ document, seed, page, port: portFor("large-app"), adapter: createMemoryAdapter() });
  const base = `http://localhost:${portFor("large-app")}`;
  const state = await (await fetch(`${base}/graview/document`)).text();
  report.app.documentAndStateBytes = state.length;
  browser = await chromium.launch({ headless: true });
  for (const profile of QUICK ? PROFILES.slice(0, 1) : PROFILES) {
    const measured = await measure(browser, base, preview.served, profile);
    report.measured[profile.name] = measured;
    const { runs: _runs, ...said } = measured;
    process.stdout.write(`${profile.name}: ${JSON.stringify(said, null, 1)}\n`);
  }
  process.stdout.write(`runner: ${report.runner.cpu}, ${report.runner.cores} cores\n`);
  for (const [profile, measured] of Object.entries(report.measured)) Object.assign(report.checks, claimsOf(profile, measured));
  report.passed = Object.values(report.checks).every((check) => check.ok);
} catch (error) {
  report.error = String(error?.stack ?? error);
  report.passed = false;
} finally {
  await browser?.close();
  await preview?.close();
  if (page) rmSync(page, { recursive: true, force: true });
}

writeFileSync(resolve(repoRoot, OUT), `${JSON.stringify(report, null, 2)}\n`);
for (const [name, check] of Object.entries(report.checks)) process.stdout.write(`${check.ok ? "ok  " : "FAIL"} ${name}${check.measured !== undefined ? ` (${check.measured}${check.factor != null ? ` at ${check.factor}x = ${check.scaled} of ${check.budget}` : ""})` : ""}\n`);
if (report.error) process.stdout.write(`${report.error}\n`);
process.exit(report.passed || PROBE ? 0 : 1);
