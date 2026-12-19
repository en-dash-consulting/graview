#!/usr/bin/env node
/**
 * AN APP FILLS THE PHONE AFTER IT TURNS (FR-165).
 *
 * On a phone turned to landscape and back, the app was drawn in the top
 * half of the screen and stayed so, on both faces: the embed took the
 * height it was mounted with once, the Shell was `100vh`, and the scene
 * passed over a box reported as nothing.
 * This mounts the embed on a page that is the app, the way Cloud's shell
 * does, on a phone, with each height a host may say — `"viewport"`,
 * `100dvh`, a `var()` whose fallback is one — on the scene and the pages;
 * then serves the todo example's whole-page Shell; turns each phone to
 * landscape and back, and asks, after each turn:
 *
 *   the embed's box is the screen's height, its content reaches the
 *   screen's foot, and the scene laid itself out for the box it has;
 *   the Shell is the screen's height and its scene follows its box;
 *   a scene whose box went to nothing while the phone turned lays itself
 *   out for the box it has once it comes back.
 *
 * AND AN IPAD IN SAFARI (WebKit, as iOS draws every browser): at each
 * iPad's width, upright and turned, the app bar fits — no page wider than
 * the screen, nothing on the bar past its edge, the places that do not fit
 * folded into More — on the todo example's Shell and on an app of ten
 * kinds; a tap on a district of the scene from altitude moves the city
 * once, the one way, and a district already in sight is chosen with
 * nothing moving; and the window growing by Safari's toolbar, its width
 * the same, moves nothing on the scene.
 *
 * AND A FIELD UNDER A FINGER IS NEVER UNDER 16PX (HQ f-inputs-16px-on-ios):
 * iOS Safari zooms the page in on a field whose text is smaller as it takes
 * the keyboard, and leaves it zoomed. On an iPhone in WebKit (touch, a
 * coarse pointer) every field the framework draws on the routed face —
 * a list's filter, Find, Talk's composer, an act's form, a record's page,
 * the search page, and an embed's — computes 16px or more; and at a desk,
 * under a mouse, each computes what it did before, the floor taken away.
 *
 *   node scripts/verify-viewport.mjs [--engine=chromium|webkit]   (both by default)
 *
 * Writes docs/viewport.json.
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { devices } from "playwright";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { arriveWithoutWebfonts, launchEngine } from "./lib/engine.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";
import { deadline } from "./lib/deadline.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { serving, vacant } from "./lib/serve.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const asked = process.argv.find((arg) => arg.startsWith("--engine="))?.slice("--engine=".length);
// A phone's engines: Chromium for Android, WebKit for every browser on iOS.
const engines = asked ? [asked] : ["chromium", "webkit"];
const TASKS = resolve(repoRoot, "packages/core/tests/document/fixtures/tasks.gdd.json");
/** An app the shape of a household's or a firm's: ten kinds, every one with records, so the bar has more places than an iPad's row holds. */
const RECON = resolve(repoRoot, "packages/core/tests/document/fixtures/recon.gdd.json");
const RECON_SEED = resolve(repoRoot, "packages/core/tests/document/fixtures/recon.seed.json");
/** The iPads, upright and turned: Playwright's own, touch and all. The Mini turned is 1024 wide, where the bar ran past the screen. */
const IPADS = ["iPad Pro 11", "iPad (gen 7)", "iPad Mini"].flatMap((name) => [name, `${name} landscape`]);
/**
 * Playwright's WebKit on Linux crashes the page, any page that draws, when
 * a window emulated as mobile is made shorter after it was made taller;
 * without that emulation it does not, and on a Mac neither does.
 */
const BACK_CRASHES = process.platform === "linux";
/** What Safari's toolbar gives back when it folds away. */
const TOOLBAR = 70;
const SEED = {
  nodes: [
    { id: "t1", kind: "task", label: "Write the brief", status: "todo" },
    { id: "t2", kind: "task", label: "Book the hall", status: "doing" },
    { id: "p1", kind: "person", label: "Ada" },
  ],
  edges: [],
};
const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };
/** The heights a host may say for a page that is the app. */
const HEIGHTS = ["viewport", "100dvh", "var(--host-viewport, 100dvh)"];
const FACES = ["scene", "pages"];
/** A turn is followed as it happens and a beat after; this waits past the beat. */
const SETTLE = 900;

const HOST_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>A host's page</title>
<style>body{margin:0;background:#faf8f2}</style></head>
<body><div id="app"></div><script type="module" src="/entry.js"></script></body></html>`;

async function buildHost() {
  const require = createRequire(import.meta.url);
  const esbuild = require("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-viewport-host-"));
  await esbuild.build({
    stdin: {
      contents: `
        import { mount } from "@graview/embed";
        import { compileDocumentWithoutCheck } from "@graview/core/document";
        import tasks from ${JSON.stringify(TASKS)};
        import recon from ${JSON.stringify(RECON)};
        import reconSeed from ${JSON.stringify(RECON_SEED)};
        const asked = new URLSearchParams(location.search);
        const many = asked.get("doc") === "recon";
        const compiled = compileDocumentWithoutCheck(many ? recon : tasks, { today: () => "2026-09-01" });
        if (!compiled.ok) throw new Error("the document did not compile");
        window.__handle = mount(document.getElementById("app"), {
          // The routed face and its scene, which this harness holds: an embed draws the one face unless told otherwise.
          sceneUnderPages: false,
          app: compiled.app,
          seed: many ? reconSeed : ${JSON.stringify(SEED)},
          principal: { kind: "human", id: many ? "person-0" : "p1", roles: ["owner"] },
          face: asked.get("face"),
          bar: true,
          label: "The tasks",
          heading: 1,
          height: asked.get("height"),
          fonts: false,
          studio: false,
        });
        window.__handle.drawn().then(() => { window.__ready = true; });`,
      resolveDir: resolve(repoRoot, "packages/embed"),
      loader: "js",
    },
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "browser",
    outdir: out,
    entryNames: "entry",
    chunkNames: "[name]-[hash]",
    define: { "process.env.NODE_ENV": '"development"' },
    plugins: [graviewSources(repoRoot)],
    logLevel: "silent",
  });
  writeFileSync(join(out, "index.html"), HOST_PAGE);
  const host = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0]).replace(/^\/+/, "") || "index.html";
    const file = join(out, path);
    if (!file.startsWith(out) || !existsSync(file)) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, { "content-type": path.endsWith(".js") ? "text/javascript" : "text/html", "cache-control": "no-store" });
    response.end(readFileSync(file));
  });
  await vacant(portFor("viewport-host"));
  await new Promise((ready) => host.listen(portFor("viewport-host"), ready));
  return { stop: () => (host.close(), rmSync(out, { recursive: true, force: true })) };
}

/** What fills the screen, read the one way: the box's height, its foot, the content's foot and the box the scene laid itself out for. */
function measure(page, root) {
  return page.evaluate((root) => {
    const box = root === "shell" ? document.querySelector("[data-graview-app-bar]")?.parentElement : document.querySelector("[data-graview-embed]");
    if (!box) return null;
    const rect = box.getBoundingClientRect();
    const ground = box.querySelector("[data-graview-box]");
    // The embed's content box; the Shell's is its scene.
    const content = box.querySelector("[data-embed-content]") ?? ground;
    const groundRect = ground?.getBoundingClientRect();
    return {
      screen: innerHeight,
      height: Math.round(rect.height),
      top: Math.round(rect.top),
      contentFoot: content ? Math.round(content.getBoundingClientRect().bottom) : null,
      scene: ground ? { laidOutFor: ground.getAttribute("data-graview-box"), has: `${Math.round(groundRect.width)}x${Math.round(groundRect.height)}` } : null,
    };
  }, root);
}

/** Within a pixel and a half: a box rounds, a screen does not. */
const near = (a, b) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= 1.5;
/** The scene laid itself out for the box it has, to the pixel each way. */
const sceneFollows = (scene) => {
  if (!scene) return true;
  const [w1, h1] = scene.laidOutFor?.split("x").map(Number) ?? [];
  const [w2, h2] = scene.has.split("x").map(Number);
  return near(w1, w2) && near(h1, h2);
};
const fills = (m) => m !== null && m.top === 0 && near(m.height, m.screen) && near(m.contentFoot, m.screen) && sceneFollows(m.scene);

async function turnAndMeasure(page, root) {
  const said = {};
  said.portrait = await measure(page, root);
  await page.setViewportSize(LANDSCAPE);
  await page.waitForTimeout(SETTLE);
  said.landscape = await measure(page, root);
  await page.setViewportSize(PORTRAIT);
  await page.waitForTimeout(SETTLE);
  said.back = await measure(page, root);
  return said;
}

/**
 * AN IPAD IN SAFARI. The bar at every iPad's width, both ways up, on the
 * todo example's Shell (the scene and the pages) and on an app of ten
 * kinds in the embed; then, on that app's scene from altitude, a run of
 * taps on its districts, followed frame by frame; then the window grown by
 * Safari's toolbar, its width the same.
 */
/** The fields a person types into, as the floor names them (TYPED_FIELDS, @graview/primitives' theme). */
const TYPED = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="file"], [type="button"], [type="submit"], [type="reset"], [type="image"], [type="hidden"]), select, textarea';
/**
 * Every field in sight, in the page and in every shadow root, with the size
 * its text computes — and, with `bare`, the size it computes once the
 * floor (a rule that sets max(16px, 1em), under `(pointer: coarse)` or
 * leaked past it) is taken out of every sheet, which is the size it had
 * before there was one.
 */
function fieldSizes(page, where) {
  return page.evaluate(({ typed, where }) => {
    const roots = [document];
    for (let at = 0; at < roots.length; at++) for (const el of roots[at].querySelectorAll("*")) if (el.shadowRoot) roots.push(el.shadowRoot);
    const fields = roots.flatMap((root) => [...root.querySelectorAll(typed)]).filter((el) => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return box.width > 0 && box.height > 0 && style.visibility !== "hidden" && box.bottom > 0 && box.top < innerHeight;
    });
    const sizes = () => fields.map((el) => parseFloat(getComputedStyle(el).fontSize));
    const name = (el) => el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("data-testid") || el.getAttribute("name") || el.tagName.toLowerCase();
    const sized = sizes();
    // The floor taken out, to say what each field was without it: every rule under a coarse pointer that sets 16px.
    const taken = [];
    const sheets = roots.flatMap((root) => [...(root.styleSheets ?? []), ...(root.adoptedStyleSheets ?? [])]);
    const strip = (list) => {
      for (let at = list.cssRules.length - 1; at >= 0; at--) {
        const rule = list.cssRules[at];
        // The floor wherever it stands, under a coarse pointer or not: one that leaked past its media query would move a desk's field.
        if (/max\(16px/.test(rule.cssText) && (rule.media ? /pointer:\s*coarse/.test(rule.media.mediaText) : !rule.cssRules)) {
          taken.push({ list, at, text: rule.cssText });
          list.deleteRule(at);
        } else if (rule.cssRules) strip(rule);
      }
    };
    for (const sheet of sheets) {
      try {
        strip(sheet);
      } catch {
        // Another origin's sheet (a web font's) is not read; it sets no field's size.
      }
    }
    const bare = sizes();
    for (const one of taken.reverse()) one.list.insertRule(one.text, one.at);
    return fields.map((el, at) => ({ where, field: `${el.tagName.toLowerCase()} ${name(el)}`.slice(0, 80), px: sized[at], bare: bare[at] }));
  }, { typed: TYPED, where });
}

/** Opens what a person opens on the routed face, measuring the fields in sight at each: the list, Find, Talk, an act's form, a record, the search page. */
async function walkTheFields(page, base, embed) {
  const seen = [];
  const pressFirst = async (selector) => {
    const one = page.locator(selector).locator("visible=true").first();
    if ((await one.count()) === 0) return false;
    await one.click({ timeout: 5_000 }).catch(() => {});
    await page.waitForTimeout(500);
    return true;
  };
  const away = async () => {
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(300);
  };
  if (embed) {
    await arriveWithoutWebfonts(page, `${at("viewport-host")}/?face=pages&height=viewport`);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
  } else {
    await arriveWithoutWebfonts(page, `${base}/tasks?today=2026-09-01&fresh=1`);
    await page.waitForSelector('[data-graview-record="t-deposit"]', { timeout: 60_000 });
  }
  await page.waitForTimeout(SETTLE);
  const tag = embed ? "embed" : "todo";
  seen.push(...(await fieldSizes(page, `${tag} list`)));
  // Find, where the bar's box is folded, is an item of the one menu, opened from the mark at the bar's top right (Graview HQ feature:f-one-menu-as-drawn).
  const inTheMenu = async (selector) => (await pressFirst('[data-testid="app-menu-open"]')) && (await pressFirst(`[data-testid="app-menu"] ${selector}`));
  if ((await pressFirst('input[data-testid="nav-find"]')) || (await inTheMenu('[data-testid="app-menu-search-open"]'))) seen.push(...(await fieldSizes(page, `${tag} find`)));
  await away();
  if (await pressFirst('[data-testid="app-bar-end"] [data-testid="talk-open"]')) seen.push(...(await fieldSizes(page, `${tag} talk`)));
  else await away();
  await away();
  if (embed) return seen;
  if (await pressFirst('[data-testid^="act-open-"]')) seen.push(...(await fieldSizes(page, `${tag} act form`)));
  await away();
  await arriveWithoutWebfonts(page, `${base}/tasks/t-deposit?today=2026-09-01&fresh=1`);
  await page.waitForTimeout(SETTLE * 2);
  seen.push(...(await fieldSizes(page, `${tag} record`)));
  await arriveWithoutWebfonts(page, `${base}/search?q=the&today=2026-09-01&fresh=1`);
  await page.waitForTimeout(SETTLE * 2);
  seen.push(...(await fieldSizes(page, `${tag} search`)));
  return seen;
}

/** On an iPhone, every field computes 16px or more; at a desk, every field computes what it did without the floor. */
async function fieldsUnderAFinger(browser) {
  for (const [hand, options] of [
    ["finger", { ...devices["iPhone 13"] }],
    ["mouse", { viewport: { width: 1280, height: 800 } }],
  ]) {
    reach(hand === "finger" ? "aFieldUnderAFingerIsNeverUnder16px" : "aFieldUnderAMouseKeepsItsSize");
    for (const embed of [false, true]) {
      const context = await browser.newContext(options);
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(`webkit fields ${hand}: ${error.message}`));
      const fields = await walkTheFields(page, at("todo"), embed);
      const coarse = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
      for (const field of fields) seen.fields.push({ hand, coarse, ...field, ok: hand === "finger" ? coarse && field.px >= 16 : !coarse && field.px === field.bare });
      await context.close();
    }
  }
}

async function onAnIpad(browser, engine) {
  const open = async (device, url, ready, emulated = {}) => {
    const context = await browser.newContext({ ...devices[device], ...emulated });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(`${engine} ${device} ${url}: ${error.message}`));
    await arriveWithoutWebfonts(page, url);
    await page.waitForFunction(ready, null, { timeout: 120_000 });
    await page.waitForTimeout(SETTLE);
    return { context, page };
  };
  const todoReady = () => "__todoReady" in window;
  const embedReady = () => window.__ready === true;
  for (const device of IPADS) {
    reach("theBarFitsAnIpadInBothOrientations");
    for (const [app, url, ready] of [
      ["todo, the scene", `${at("todo")}/scene/?today=2026-09-01`, todoReady],
      ["todo, the pages", `${at("todo")}/?today=2026-09-01`, todoReady],
      ["ten kinds, the pages", `${at("viewport-host")}/?doc=recon&face=pages&height=viewport`, embedReady],
      ["ten kinds, the scene", `${at("viewport-host")}/?doc=recon&face=scene&height=viewport`, embedReady],
    ]) {
      const { context, page } = await open(device, url, ready);
      const bar = await barFits(page);
      seen.bar.push({ device, app, ...bar, ok: fitsTheScreen(bar) });
      await context.close();
    }
  }
  /*
   * THE TAPS: on the scene of ten kinds from altitude, upright and turned,
   * each district in its turn — the first opens the panel beside the map
   * and the city fits what is left; each after it is followed for as long
   * as a glide takes and twice that.
   */
  for (const device of ["iPad Pro 11", "iPad Pro 11 landscape"]) {
    reach("aTapOnTheSceneMovesTheCameraOnce");
    const { context, page } = await open(device, `${at("viewport-host")}/?doc=recon&face=scene&height=viewport`, embedReady);
    const tapped = new Set();
    for (let tap = 0; tap < 6; tap++) {
      const { sight, edge } = await inSight(page);
      /*
       * The second tap is the district at the panel's edge, whose name runs
       * under it: the city brings it in, once. Every tap after is one
       * wholly in sight: chosen, nothing moves — where the city went back
       * to its middle each time, sliding under the finger.
       */
      const atTheEdge = tap === 1 && edge !== null && !tapped.has(edge.id);
      const next = atTheEdge ? edge : sight.find((one) => !tapped.has(one.id));
      if (!next) break;
      tapped.add(next.id);
      const move = oneMove(await followTheCity(page, 1600, () => page.touchscreen.tap(next.x, next.y)));
      // The first tap opens the panel and the city fits what is left: one move.
      const still = tap > 0 && !atTheEdge;
      seen.taps.push({ device, tapped: next.id, ...move, inSight: still, ok: move.districts > 0 && move.turns === 0 && (!still || move.moved <= 1) });
    }
    // Safari's toolbar folds away: the window grows by it, the width the same.
    reach("theSceneHoldsStillWhenSafarisToolbarCollapses");
    await toolbarFolds(page, device, "ten kinds, the scene", true);
    await context.close();
  }
  // And the todo example's Shell, on the ground: the window grows by the toolbar and back.
  const { context, page } = await open("iPad Pro 11", `${at("todo")}/scene/?today=2026-09-01`, todoReady);
  await toolbarFolds(page, "iPad Pro 11", "todo, the scene", true);
  await context.close();
  if (!BACK_CRASHES) return;
  /*
   * AND BACK, where the mobile emulation cannot be turned back: the same
   * iPads, touch and size and density, the emulated viewport alone off, the
   * panel opened by the same first tap.
   */
  for (const [device, app, url, ready] of [
    ["iPad Pro 11", "ten kinds, the scene", `${at("viewport-host")}/?doc=recon&face=scene&height=viewport`, embedReady],
    ["iPad Pro 11 landscape", "ten kinds, the scene", `${at("viewport-host")}/?doc=recon&face=scene&height=viewport`, embedReady],
    ["iPad Pro 11", "todo, the scene", `${at("todo")}/scene/?today=2026-09-01`, todoReady],
  ]) {
    reach("theSceneHoldsStillWhenSafarisToolbarCollapses");
    const { context, page } = await open(device, url, ready, { isMobile: false });
    if (app.startsWith("ten kinds")) {
      const { sight } = await inSight(page);
      await followTheCity(page, 1600, () => page.touchscreen.tap(sight[0].x, sight[0].y));
    }
    await toolbarFolds(page, device, app, false);
    await context.close();
  }
}

/**
 * Safari's toolbar folds away and comes back: the window grows by it and
 * gives it back, the width the same, and nothing on the scene moves.
 */
async function toolbarFolds(page, device, app, mobile) {
  const size = page.viewportSize();
  const laidOut = () => page.evaluate(() => document.querySelector("[data-graview-box]")?.getAttribute("data-graview-box"));
  for (const height of mobile && BACK_CRASHES ? [size.height + TOOLBAR] : [size.height + TOOLBAR, size.height]) {
    const box = await laidOut();
    const move = oneMove(await followTheCity(page, 1600, () => page.setViewportSize({ width: size.width, height })));
    const after = await laidOut();
    seen.toolbar.push({ device, app, mobile, to: height, box, after, ...move, ok: move.districts > 0 && move.moved <= 1 && (app.startsWith("todo") || box === after) });
  }
}

/** The bar as an iPad draws it: the page's width against the screen's, and whatever on the bar stands past either edge. */
function barFits(page) {
  return page.evaluate(() => {
    const bar = document.querySelector("[data-graview-app-bar]");
    if (!bar) return null;
    const past = [];
    for (const one of bar.querySelectorAll(".graview-bar-row *")) {
      if (one.closest(".graview-bar-ruler, .graview-bar-said")) continue;
      const box = one.getBoundingClientRect();
      if (box.width > 0 && (box.right > innerWidth + 0.5 || box.left < -0.5)) past.push(`${one.getAttribute("data-testid") ?? one.className ?? one.tagName} ${Math.round(box.left)}–${Math.round(box.right)}`);
    }
    return {
      screen: innerWidth,
      page: document.scrollingElement.scrollWidth,
      standing: bar.querySelectorAll(".graview-bar-places .graview-bar-at").length,
      past,
    };
  });
}
const fitsTheScreen = (m) => m !== null && m.page <= m.screen && m.past.length === 0;

/**
 * Every district's box, a frame at a time, while `act` is done and until
 * `ms` have passed: where the city is on the way. The two are awaited
 * together, so an act that fails is the failure said, and the frames never
 * reject with nobody listening once the browser is closed after it.
 */
async function followTheCity(page, ms, act) {
  const following = page.evaluate(
    (ms) =>
      new Promise((done) => {
        const frames = [];
        const start = performance.now();
        const look = () => {
          const at = {};
          for (const card of document.querySelectorAll("[data-graview-view]")) {
            const box = card.getBoundingClientRect();
            at[card.getAttribute("data-graview-view")] = [box.left, box.top, box.width];
          }
          frames.push(at);
          if (performance.now() - start < ms) requestAnimationFrame(look);
          else done(frames);
        };
        requestAnimationFrame(look);
      }),
    ms,
  );
  const [frames] = await Promise.all([following, act()]);
  return frames;
}

/**
 * ONE MOVE, THE ONE WAY: each district present throughout goes one way on
 * each axis, never back (a pixel's rounding allowed), and how far the whole
 * city went. A city that went somewhere and came back, or set out again,
 * turns on an axis.
 */
function oneMove(frames) {
  const ids = Object.keys(frames[0] ?? {}).filter((id) => frames.every((frame) => frame[id]));
  let turns = 0;
  let moved = 0;
  for (const id of ids) {
    for (const axis of [0, 1, 2]) {
      let way = 0;
      for (let i = 1; i < frames.length; i++) {
        const step = frames[i][id][axis] - frames[i - 1][id][axis];
        if (Math.abs(step) < 1) continue;
        const now = Math.sign(step);
        if (way !== 0 && now !== way) turns++;
        way = now;
      }
      moved = Math.max(moved, Math.abs(frames.at(-1)[id][axis] - frames[0][id][axis]));
    }
  }
  return { districts: ids.length, turns, moved: Math.round(moved) };
}

/** The districts wholly inside the part of the scene a panel beside it leaves, with what they are. */
function inSight(page) {
  return page.evaluate(() => {
    const scene = document.querySelector("[data-graview-box]")?.getBoundingClientRect();
    // The panel beside the map docks at the right (or stands as a sheet at the foot): what it covers is not in sight.
    const panel = [...document.querySelectorAll("[data-graview-map-panel]")].map((one) => one.getBoundingClientRect()).filter((box) => box.width > 0);
    const right = Math.min(scene?.right ?? innerWidth, ...panel.filter((box) => box.left > innerWidth / 3).map((box) => box.left));
    const foot = Math.min(scene?.bottom ?? innerHeight, ...panel.filter((box) => box.left < innerWidth / 3).map((box) => box.top));
    const cards = [...document.querySelectorAll("[data-graview-view]")].map((card) => [card, card.getBoundingClientRect()]);
    // The one at the panel's edge: pressable, its name running under the panel.
    const edge = cards
      .filter(([, box]) => box.left + box.width / 2 < right - 16 && box.left + box.width / 2 > 16 && box.right + 60 > right && box.top > (scene?.top ?? 0) && box.bottom < foot)
      .sort(([, a], [, b]) => b.right - a.right)[0];
    const sight = cards.flatMap(([card, box]) => {
      // Its name in sight too, opened: the plate under a chosen district is up to 184 px wide and two lines tall.
      const x = box.left + box.width / 2;
      const inside = x - Math.max(box.width / 2, 100) >= 8 && x + Math.max(box.width / 2, 100) <= right - 8 && box.top >= (scene?.top ?? 0) + 24 && box.bottom + 60 <= foot - 8;
      return inside ? [{ id: card.getAttribute("data-graview-view"), x: box.left + box.width / 2, y: box.top + box.height / 2 }] : [];
    });
    return { sight, edge: edge ? { id: edge[0].getAttribute("data-graview-view"), x: edge[1].left + edge[1].width / 2, y: edge[1].top + edge[1].height / 2 } : null };
  });
}

const report = { at: new Date().toISOString(), engines, portrait: PORTRAIT, landscape: LANDSCAPE, checks: {} };
const errors = [];
const seen = { embed: [], shell: [], zero: [], bar: [], taps: [], toolbar: [], fields: [] };
let browser;
let host;
let todo;
/** Puts the browser and the servers away; a browser that crashed may say so, or never close. */
const cleanup = async () => {
  await Promise.race([browser?.close().catch(() => {}), new Promise((done) => setTimeout(done, 10_000))]);
  host?.stop();
  todo?.stop();
};
/** The claim being measured: what a run that stops, or hangs, is said to have failed. */
const reach = deadline({ verdict: resolve(repoRoot, "docs/viewport.json"), report, cleanup });
reach("theEmbedFillsThePhoneAfterEachTurnOnBothFaces");
try {
  host = await buildHost();
  todo = await serving("todo", portFor("todo"), repoRoot);
  for (const engine of engines) {
    reach("theEmbedFillsThePhoneAfterEachTurnOnBothFaces");
    browser = await launchEngine(engine);
    for (const face of FACES) {
      for (const height of HEIGHTS) {
        const context = await browser.newContext({ viewport: PORTRAIT, hasTouch: true });
        const page = await context.newPage();
        page.on("pageerror", (error) => errors.push(`${engine} ${face} ${height}: ${error.message}`));
        await arriveWithoutWebfonts(page, `${at("viewport-host")}/?face=${face}&height=${encodeURIComponent(height)}`);
        await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
        await page.waitForTimeout(SETTLE);
        const said = await turnAndMeasure(page, "embed");
        seen.embed.push({ engine, face, height, ...said, ok: Object.values(said).every(fills) });
        /*
         * A BOX THAT WENT TO NOTHING: the host hides the app, the phone turns,
         * the app comes back. The scene passed over the zero and must lay
         * itself out for the box it has now, not the one before.
         */
        if (face === "scene" && height === "viewport") {
          reach("aSceneWhoseBoxWentToNothingFollowsItBack");
          await page.evaluate(() => (document.getElementById("app").style.display = "none"));
          await page.setViewportSize(LANDSCAPE);
          await page.waitForTimeout(SETTLE);
          await page.evaluate(() => (document.getElementById("app").style.display = ""));
          await page.waitForTimeout(SETTLE);
          const back = await measure(page, "embed");
          seen.zero.push({ engine, back, ok: fills(back) });
          reach("theEmbedFillsThePhoneAfterEachTurnOnBothFaces");
        }
        await context.close();
      }
    }
    reach("theShellFillsThePhoneAfterEachTurn");
    // The whole-page Shell: the todo example, as its own window.
    const context = await browser.newContext({ viewport: PORTRAIT, hasTouch: true });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(`${engine} shell: ${error.message}`));
    await arriveWithoutWebfonts(page, `${at("todo")}/scene/?today=2026-09-01`);
    await page.waitForFunction(() => "__todoReady" in window, null, { timeout: 120_000 });
    await page.waitForTimeout(SETTLE);
    const said = await turnAndMeasure(page, "shell");
    seen.shell.push({ engine, ...said, ok: Object.values(said).every(fills) });
    await context.close();
    if (engine === "webkit") await fieldsUnderAFinger(browser);
    if (engine === "webkit") await onAnIpad(browser, engine);
    await browser.close();
    browser = undefined;
  }
} catch (error) {
  report.error = String(error?.stack ?? error);
} finally {
  reach.done();
  await cleanup();
}

const every = (list) => list.length > 0 && list.every((one) => one.ok);
report.checks.theEmbedFillsThePhoneAfterEachTurnOnBothFaces = { held: seen.embed, ok: every(seen.embed) };
report.checks.theShellFillsThePhoneAfterEachTurn = { held: seen.shell, ok: every(seen.shell) };
report.checks.aSceneWhoseBoxWentToNothingFollowsItBack = { held: seen.zero, ok: every(seen.zero) };
if (engines.includes("webkit")) {
  report.checks.theBarFitsAnIpadInBothOrientations = { held: seen.bar, ok: every(seen.bar) };
  // Every tap one move the one way; a district already in sight chosen with nothing moving.
  report.checks.aTapOnTheSceneMovesTheCameraOnce = { held: seen.taps, ok: every(seen.taps) && seen.taps.some((tap) => tap.inSight) };
  report.checks.theSceneHoldsStillWhenSafarisToolbarCollapses = { held: seen.toolbar, ok: every(seen.toolbar) };
  // Find, Talk's composer and an act's form among them, or the walk measured too little to say.
  const finger = seen.fields.filter((one) => one.hand === "finger");
  const reached = (where) => finger.some((one) => one.where.endsWith(where));
  report.checks.aFieldUnderAFingerIsNeverUnder16px = { held: finger, reached: { find: reached("find"), talk: reached("talk"), form: reached("act form") }, ok: every(finger) && reached("find") && reached("talk") && reached("act form") };
  const mouse = seen.fields.filter((one) => one.hand === "mouse");
  report.checks.aFieldUnderAMouseKeepsItsSize = { held: mouse, ok: every(mouse) && mouse.some((one) => one.where.endsWith("find")) };
}
// A run that stopped part way failed the claim it was measuring, by name, and says what stopped it. Of the others, one measured false is false; the rest were not measured to their end, so they are not said to hold.
if (report.error) {
  for (const [name, check] of Object.entries(report.checks)) {
    if (name === reach.at()) report.checks[name] = { ...check, stopped: report.error, ok: false };
    else if (check.held.every((one) => one.ok)) report.checks[name] = { held: check.held, unfinished: true };
  }
}
report.checks.noPageThrew = { errors, ok: errors.length === 0 };
report.passed = !report.error && Object.values(report.checks).every((check) => check.ok);

mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
writeFileSync(resolve(repoRoot, "docs/viewport.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const [name, check] of Object.entries(report.checks)) process.stdout.write(`${check.unfinished ? "--  " : check.ok ? "ok  " : "FAIL"} ${name}\n`);
if (report.error) process.stdout.write(`${report.error}\n`);
process.stdout.write("wrote docs/viewport.json\n");
process.exit(report.passed ? 0 : 1);
