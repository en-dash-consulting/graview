#!/usr/bin/env node
/**
 * THE WHOLE BRAND, FROM THE DOCUMENT, ON BOTH FACES (FR-124, FR-125).
 *
 * Nick's test, from a fresh chat on a new Graview Cloud app: "brand this
 * as En Dash using the logo at <url>, serif headings, and add a custom
 * front page". The document that chat ends with is
 * `packages/core/tests/document/fixtures/en-dash.gdd.json` — a logo written
 * inline, a page icon kept at `/graview/assets/<sha256>.svg`, serif
 * headings, a shape, a hue per kind, a preference for dark, a description
 * and a front page of its own — mounted the way Cloud mounts an app: the
 * embed over the document compiled in the page, on a host's page that has
 * an icon of its own. In each engine, on the Graview face and the Pages
 * face, with the host's page stamped light and stamped dark:
 *
 *   the logo is drawn byte for byte as the document gives it, wherever
 *   the app's name is;
 *   the app's name and the home's headings are set in the display face,
 *   which resolves to the `system-serif` stack;
 *   the description is drawn under the name;
 *   the brand's shape reaches the page (`--graview-radius` is 6px);
 *   the scheme the page is stamped with is the one drawn.
 *
 * And once per engine: with the page unstamped and the system light, the
 * app's preference for dark is the scheme drawn; mounted with `favicon:
 * true` (the host's page IS the app) the page wears the brand's icon, and
 * mounted without it the host's own icon is left alone.
 *
 * And with the document's logo given one for each scheme, in each scheme on
 * each face: the scheme's own is the one drawn; and with a light one alone
 * the brand asked to invert (a picture on white), it is inverted and
 * screened in the dark and left as given in the light.
 *
 * And with the document's brand given a ground of its own, a light one
 * alone (Roadmap f-brand-ground), in each scheme on each face: the page
 * stands on it — the light one as given, and in the dark the darker shade
 * of its hue the brand derives, never Graview's paper or navy; the scene
 * on the deeper shade drawn from each — and a card is drawn apart from it.
 *
 * And served under a base, as Graview Cloud serves each app (Roadmap
 * f-brand-marks-under-app-base), with its own images only there: a fresh
 * visitor's page draws the logo and wears the page's icon from under the
 * base, each loaded, on each face.
 *
 * And with an accent near the warning's hue — pumpkin #b4532a, which was
 * refused for it (Roadmap f-better-bare-app-defaults) — and a rule a
 * workshop breaks, on the routed face's home, a list, a calendar and a
 * coverage, a timeline and a plan: no warning is told by hue alone — a tint
 * of it, a ring of it, a fill and an edge of it counted with its own color. Every element painted in the
 * warning color stands in something that carries the warning's mark (or a
 * pattern) and says it in words.
 *
 *   node scripts/verify-brand.mjs [--engine=chromium|webkit|firefox] [--quick]
 */
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
const SCHEMES = ["light", "dark"];
const FACES = ["graview", "pages"];
const DOCUMENT = resolve(repoRoot, "packages/core/tests/document/fixtures/en-dash.gdd.json");
const document_ = JSON.parse(readFileSync(DOCUMENT, "utf8"));
const LOGO = document_.brand.logo.src;
const ICON = document_.brand.favicon;
const ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="#0f6e5c"/></svg>';
const DESK = { width: 1280, height: 800 };
/** A logo for each scheme, told apart by their fill; and a picture on white kept at a path, for the inverted fallback. */
const PAIR = {
  light: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><rect width="24" height="24" fill="#123456"/></svg>',
  dark: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><rect width="24" height="24" fill="#fedcba"/></svg>',
};
const ON_WHITE = "/graview/assets/on-white.svg";
// An app served under a base, as Graview Cloud serves each one (Roadmap f-brand-marks-under-app-base): its own images are there, and nowhere on the host's root.
const APP_BASE = "/a/en-dash";
const UNDER_BASE = "/graview/assets/under-base.svg";
const UNDER_BASE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 24" width="48" height="24"><rect width="48" height="24" fill="#0f6e5c"/></svg>';
/** A page background of the app's own: a light one alone, so the dark scheme's is derived. */
const GROUND = "#eef3f8";
const ON_WHITE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 24" width="48" height="24"><rect width="48" height="24" fill="#fff"/><circle cx="24" cy="12" r="8" fill="#0b2545"/></svg>';
/** The `system-serif` stack, as a browser says a computed font-family: compared without quotes or spaces. */
const { SYSTEM_STACKS, groundSchemes, colorsIn } = await import(resolve(repoRoot, "packages/core/dist/index.js"));
/** A color as a browser says a computed one: `rgb(r, g, b)`. */
const rgbOf = (hex) => {
  const { r, g, b } = colorsIn(hex)[0];
  return `rgb(${r}, ${g}, ${b})`;
};
/** What each face stands on, from the brand's ground: the routed face on the ground, the scene on its deeper shade. */
const drawnFrom = groundSchemes(GROUND);
const GROUNDS = Object.fromEntries(["light", "dark"].map((scheme) => [scheme, { pages: rgbOf(drawnFrom[scheme].ground), graview: rgbOf(drawnFrom[scheme].groundDeep) }]));
const flat = (family) => family.replace(/["'\s]/g, "").toLowerCase();
const SERIF = flat(SYSTEM_STACKS["system-serif"]);

const HOST_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>A host's page</title>
<link rel="icon" href="/host-icon.svg">
<style>body{margin:0;font:16px/1.4 Helvetica,sans-serif;background:#fff;color:#222}#app{position:relative;height:100vh}</style></head>
<body><main><div id="app"></div></main><script type="module" src="/entry.js"></script></body></html>`;

async function buildHost() {
  const require = createRequire(import.meta.url);
  const esbuild = require("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-brand-host-"));
  await esbuild.build({
    stdin: {
      contents: `
        import { mount } from "@graview/embed";
        import { compileDocumentWithoutCheck } from "@graview/core/document";
        import enDash from ${JSON.stringify(DOCUMENT)};
        const asked = new URLSearchParams(location.search);
        const theme = asked.get("theme");
        if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
        // A logo for each scheme, or a light one the brand asked to invert in the dark (TrueNorth's picture on white).
        const logos = ${JSON.stringify({ pair: { light: PAIR.light, dark: PAIR.dark }, invert: { light: ON_WHITE, darkFallback: "invert" } })};
        const logo = asked.get("base") === "1" ? ${JSON.stringify(UNDER_BASE)} : logos[asked.get("logo")];
        // A page background of the app's own (Roadmap f-brand-ground).
        const ground = asked.get("ground");
        // An accent near the warning's hue, a rule a workshop breaks, a line in the warning tone, a calendar and a coverage that draw it.
        const warned = asked.get("warn") === "1";
        const brand = { ...enDash.brand, ...(logo ? { logo } : {}), ...(ground ? { ground } : {}), ...(warned ? { accent: ${JSON.stringify(PUMPKIN)} } : {}) };
        const warnings = warned
          ? {
              kinds: {
                ...enDash.kinds,
                shift: { noun: "shift", plural: "shifts", fields: { label: { type: "string", required: true }, day: { type: "enum", options: ["mon", "tue"], default: "mon", required: true }, from: { type: "integer" }, until: { type: "integer" } } },
                room: { noun: "room", plural: "rooms", fields: { label: { type: "string", required: true }, outline: { type: "list", of: "number" } } },
              },
              rules: {
                "every-workshop-held": { title: "Every workshop is held", over: "workshop", require: "status == 'held'", says: "{title} is not held yet" },
                "shifts-end-by-noon": { title: "Every shift ends by noon", over: "shift", require: "until <= 720", says: "{label} runs past noon" },
                "no-room-is-a-store": { title: "No room is a store", over: "room", require: "label != 'Store'", says: "{label} is only a store" },
              },
              views: {
                ...enDash.views,
                home: [...enDash.views.home, { text: "A workshop still needs a date", tone: "warn" }, { list: "all('workshop')", as: "row" }],
                items: [
                  { id: "when", title: "When", of: "workshop", draws: "calendar", bindings: { workshop: { start: "held" } }, options: { range: "month", today: "2026-10-01" } },
                  { id: "who-came", title: "Who came", of: "workshop", draws: "coverage", bindings: { rows: { kind: "workshop" }, columns: { kind: "person" }, link: { edge: "attendedBy" } } },
                  { id: "the-week", title: "The week", of: "shift", draws: "timeline", bindings: { shift: { start: "from", end: "until", column: "day" } } },
                  { id: "the-building", title: "The building", of: "room", draws: "plan", bindings: { regions: { kind: "room" }, outline: { field: "outline", on: "regions" } } },
                ],
              },
            }
          : {};
        const compiled = compileDocumentWithoutCheck({ ...enDash, ...warnings, brand }, { today: () => "2026-10-07" });
        if (!compiled.ok) throw new Error("the document did not compile");
        window.__handle = mount(document.getElementById("app"), {
          // The routed face and its scene, which this harness holds: an embed draws the one face unless told otherwise.
          sceneUnderPages: false,
          app: compiled.app,
          seed: { nodes: [
            { id: "w1", kind: "workshop", title: "Farm Bureau POM workshop", status: "held", held: "2026-09-30" },
            { id: "w2", kind: "workshop", title: "Mapping the work", status: "planned", ...(warned ? { held: "2026-10-20" } : {}) },
            { id: "p1", kind: "person", name: "Ada" },
            ...(warned
              ? [
                  { id: "s1", kind: "shift", label: "Morning desk", day: "mon", from: 540, until: 660 },
                  { id: "s2", kind: "shift", label: "Long desk", day: "tue", from: 600, until: 900 },
                  { id: "r1", kind: "room", label: "Hall", outline: [{ x: 0.05, y: 0.05 }, { x: 0.55, y: 0.05 }, { x: 0.55, y: 0.6 }, { x: 0.05, y: 0.6 }] },
                  { id: "r2", kind: "room", label: "Store", outline: [{ x: 0.6, y: 0.05 }, { x: 0.95, y: 0.05 }, { x: 0.95, y: 0.6 }, { x: 0.6, y: 0.6 }] },
                ]
              : []),
          ], edges: [{ id: "e1", kind: "attendedBy", from: "w1", to: "p1" }] },
          face: asked.get("face") ?? "graview",
          ...(asked.get("path") ? { at: { face: asked.get("face") ?? "pages", path: asked.get("path"), stop: "" } } : {}),
          principal: { kind: "human", id: "u:owner", roles: ["owner"] },
          label: compiled.app.name,
          heading: false,
          height: "100%",
          fonts: false,
          studio: false,
          bar: true,
          ...(asked.get("favicon") === "1" ? { favicon: true } : {}),
          // Where the host serves the app's own images: under the app's base.
          ...(asked.get("base") === "1" ? { assetsAt: (path) => ${JSON.stringify(APP_BASE)} + path } : {}),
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
    define: { "process.env.NODE_ENV": '"development"' },
    plugins: [graviewSources(repoRoot)],
    logLevel: "silent",
  });
  writeFileSync(join(out, "index.html"), HOST_PAGE);
  const icons = { "/host-icon.svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" fill="#999"/></svg>', [ICON]: ICON_SVG, [ON_WHITE]: ON_WHITE_SVG };
  const host = createServer((request, response) => {
    let path = decodeURIComponent((request.url ?? "/").split("?")[0]);
    // Under the app's base: its page, and its own images — the logo kept for it only there.
    if (path === `${APP_BASE}/`) path = "/";
    else if (path.startsWith(`${APP_BASE}/graview/assets/`)) {
      const own = path.slice(APP_BASE.length);
      const body = own === UNDER_BASE ? UNDER_BASE_SVG : icons[own];
      response.writeHead(body ? 200 : 404, body ? { "content-type": "image/svg+xml" } : {});
      response.end(body ?? "");
      return;
    }
    if (icons[path]) {
      response.writeHead(200, { "content-type": "image/svg+xml" });
      response.end(icons[path]);
      return;
    }
    const file = join(out, path.replace(/^\/+/, "") || "index.html");
    if (!file.startsWith(out) || !existsSync(file)) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, { "content-type": file.endsWith(".js") ? "text/javascript" : "text/html" });
    response.end(readFileSync(file));
  });
  await vacant(portFor("brand-host"));
  await new Promise((ready) => host.listen(portFor("brand-host"), ready));
  return { stop: () => (host.close(), rmSync(out, { recursive: true, force: true })) };
}

const PUMPKIN = "#b4532a";
/** Where a warning is drawn: the home, a list, a calendar, a coverage, a timeline and a plan. */
const WARNED_PATHS = ["/", "/workshops", "/places/when", "/places/who-came", "/places/the-week", "/places/the-building"];

/**
 * EVERY WARNING TOLD BY MORE THAN HUE, read in the page: each element whose
 * own words, fill or edge are in the warning color, and whether the thing
 * it stands in carries the warning's mark (⚠, or a pattern drawn for it)
 * and says it in words — on screen, in its label, its title or to a
 * screen reader.
 */
function warningsTold() {
  const root = document.querySelector('[class^="graview-embed-"], [class*=" graview-embed-"]');
  if (!root) return { painted: 0, bare: ["no embed"] };
  const probe = document.createElement("div");
  probe.style.color = "var(--graview-warn)";
  root.appendChild(probe);
  const warn = getComputedStyle(probe).color;
  probe.remove();
  // A tint of the warning — mixed into the panel (`color-mix`), or the warning at a share of its alpha — is still the warning: a color on the line from the panel to it.
  probe.style.color = "var(--graview-panel)";
  root.appendChild(probe);
  const panel = getComputedStyle(probe).color;
  probe.remove();
  const rgb = (color) => (color.match(/[\d.]+/g) ?? []).slice(0, 4).map(Number);
  const [wr, wg, wb] = rgb(warn);
  const [pr, pg, pb] = rgb(panel);
  const warnish = (color) => {
    if (!color || color === "none" || /transparent/.test(color)) return false;
    // A shadow or a gradient names its colors in its value: each is judged.
    const colors = color.match(/rgba?\([^)]*\)/g) ?? [];
    return colors.some((one) => {
      const [r, g, b, alpha = 1] = rgb(one);
      if (alpha < 0.1) return false;
      if (r === wr && g === wg && b === wb) return true;
      const span = [wr - pr, wg - pg, wb - pb];
      const longest = span.reduce((at, v, i) => (Math.abs(v) > Math.abs(span[at]) ? i : at), 0);
      if (Math.abs(span[longest]) < 20) return false;
      const t = ([r, g, b][longest] - [pr, pg, pb][longest]) / span[longest];
      return t >= 0.15 && t <= 1.05 && [r, g, b].every((v, i) => Math.abs(v - ([pr, pg, pb][i] + t * span[i])) <= 10);
    });
  };
  const WORDS = /problem|rule|warning|not covered|broken|not all/i;
  const painted = [];
  for (const one of root.querySelectorAll("*")) {
    const box = one.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    const style = getComputedStyle(one);
    const ownText = [...one.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim() !== "");
    const paints =
      (ownText && warnish(style.color)) ||
      warnish(style.backgroundColor) ||
      (parseFloat(style.borderLeftWidth) > 0 && warnish(style.borderLeftColor)) ||
      // A ring of it: a box-shadow or an outline.
      (style.boxShadow !== "none" && warnish(style.boxShadow)) ||
      (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0 && warnish(style.outlineColor)) ||
      (one instanceof SVGElement && (warnish(style.fill) || warnish(style.stroke)));
    if (paints) painted.push(one);
  }
  const bare = [];
  for (const one of painted) {
    const holder = one.closest('[data-graview-flagged], [data-calendar-entry], [data-graview-pick], li, p, a, button, h3, [role="img"]') ?? one;
    const words = `${holder.textContent} ${holder.getAttribute("aria-label") ?? ""} ${holder.getAttribute("title") ?? ""} ${[...holder.querySelectorAll("[aria-label],[title]")].map((el) => `${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("title") ?? ""}`).join(" ")}`;
    const style = getComputedStyle(one);
    const patterned = /repeating-linear-gradient|url\(/.test(style.backgroundImage + style.fill) || (one instanceof SVGElement && style.strokeDasharray !== "none");
    const marked = holder.textContent.includes("⚠") || holder.matches("[data-graview-warning-mark]") || holder.querySelector("[data-graview-warning-mark], [data-graview-standing-mark]") !== null || patterned;
    if (!(marked && WORDS.test(words))) bare.push(`${one.tagName.toLowerCase()} "${(holder.textContent ?? "").trim().slice(0, 50)}"`);
  }
  return { painted: painted.length, bare: [...new Set(bare)], flagged: root.querySelectorAll("[data-graview-flagged], [data-graview-emphasis=flagged]").length };
}

/** What the page draws of the brand, read in the page. */
function read() {
  const root = document.querySelector('[class^="graview-embed-"], [class*=" graview-embed-"]');
  const marks = [...document.querySelectorAll('[data-testid="app-mark"]')];
  const names = [...document.querySelectorAll('[data-testid="app-name"]')].filter((one) => one.getBoundingClientRect().width > 0);
  const headings = [...document.querySelectorAll("h1, h2")].filter((one) => one.getBoundingClientRect().width > 0 && one.textContent.trim() !== "");
  return {
    marks: marks.map((one) => one.innerHTML),
    nameFaces: names.map((one) => getComputedStyle(one).fontFamily),
    headingFaces: headings.map((one) => ({ text: one.textContent.trim().slice(0, 40), face: getComputedStyle(one).fontFamily })),
    subtitles: [...document.querySelectorAll('[data-testid="app-subtitle"]')].filter((one) => one.getBoundingClientRect().width > 0).map((one) => one.textContent.trim()),
    // The bar says the app's name alone (FR-131); the line under it is the name's hover.
    nameTitles: [...document.querySelectorAll('[data-testid="app-home"]')].map((one) => one.getAttribute("title") ?? ""),
    radius: root ? getComputedStyle(root).getPropertyValue("--graview-radius").trim() : null,
    drawn: root ? getComputedStyle(root).colorScheme : null,
    icons: [...document.querySelectorAll('link[rel~="icon"]')].map((one) => one.getAttribute("href")),
    // Each mark drawn as a picture by its address: where it was asked for, and whether it loaded.
    pictures: [...document.querySelectorAll('[data-testid="app-mark"] img, img[data-testid="app-mark"]')].map((one) => ({ src: one.getAttribute("src"), loaded: one.complete && one.naturalWidth > 0 })),
    // Each mark's faces for a scheme, and which of them is drawn; and a light logo marked to invert, as it is styled.
    faces: marks.map((one) => [...one.querySelectorAll("[data-graview-scheme-only]")].map((face) => ({ scheme: face.getAttribute("data-graview-scheme-only"), drawn: getComputedStyle(face).display !== "none" && face.getBoundingClientRect().width > 0, fill: face.querySelector("rect")?.getAttribute("fill") ?? null }))),
    fallbacks: marks.filter((one) => one.hasAttribute("data-graview-logo-fallback")).map((one) => ({ filter: getComputedStyle(one).filter, blend: getComputedStyle(one).mixBlendMode })),
    // What the face stands on, as drawn: the routed face's content, or the scene's ground; and a card's fill beside it.
    ground: (() => {
      let surface = [...document.querySelectorAll("[data-embed-content], .graview-ground")].find((one) => one.getBoundingClientRect().width > 0);
      // What paints it: the nearest that is not see-through, itself or a parent.
      while (surface && /^rgba\(.*, 0\)$|^transparent$/.test(getComputedStyle(surface).backgroundColor)) surface = surface.parentElement;
      const probe = document.createElement("div");
      probe.style.background = "var(--graview-panel)";
      root?.appendChild(probe);
      const panel = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { drawn: surface ? getComputedStyle(surface).backgroundColor : null, token: root ? getComputedStyle(root).getPropertyValue("--graview-ground").trim() : null, panel };
    })(),
  };
}

const host = await buildHost();
const errors = [];
const seen = [];
const preferred = [];
const icons = [];
const logos = [];
const grounds = [];
const underBase = [];
const warnings = [];
let browser;
try {
  for (const engine of engines) {
    browser = await launchEngine(engine, { headless: !process.argv.includes("--headed") });
    const open = async (query, colorScheme = "light", at_ = "/") => {
      const context = await browser.newContext({ viewport: DESK, colorScheme });
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(`${engine} ${query}: ${error.message}`));
      await page.goto(`${at("brand-host")}${at_}?${query}`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await page.waitForTimeout(800);
      const drawn = await page.evaluate(read);
      await context.close();
      return drawn;
    };
    for (const scheme of SCHEMES) for (const face of FACES) seen.push({ engine, scheme, face, ...(await open(`face=${face}&theme=${scheme}`)) });
    for (const scheme of SCHEMES) for (const face of FACES) for (const logo of ["pair", "invert"]) logos.push({ engine, scheme, face, logo, ...(await open(`face=${face}&theme=${scheme}&logo=${logo}`)) });
    for (const scheme of SCHEMES) for (const face of FACES) grounds.push({ engine, scheme, face, ...(await open(`face=${face}&theme=${scheme}&ground=${encodeURIComponent(GROUND)}`)).ground });
    for (const face of FACES) preferred.push({ engine, face, system: "light", stamped: "none", drawn: (await open(`face=${face}`, "light")).drawn });
    icons.push({ engine, owned: (await open("face=pages&favicon=1")).icons, embedded: (await open("face=pages")).icons });
    // A visitor, fresh, opening the app at its base: the logo and the page's icon load from there.
    for (const face of FACES) {
      const drawn = await open(`face=${face}&favicon=1&base=1`, "light", `${APP_BASE}/`);
      const icon = drawn.icons[0];
      const answered = icon ? await fetch(new URL(icon, at("brand-host"))).then((response) => response.status) : null;
      underBase.push({ engine, face, pictures: drawn.pictures, icons: drawn.icons, iconAnswered: answered });
    }
    // An accent near the warning's hue, where a rule is broken: on the routed face's home, a list, a calendar and a coverage.
    for (const scheme of SCHEMES)
      for (const path of WARNED_PATHS) {
        const context = await browser.newContext({ viewport: DESK, colorScheme: scheme });
        const page = await context.newPage();
        page.on("pageerror", (error) => errors.push(`${engine} warn ${path}: ${error.message}`));
        await page.goto(`${at("brand-host")}/?face=pages&theme=${scheme}&warn=1&path=${encodeURIComponent(path)}`, { waitUntil: "load" });
        await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
        await page.waitForTimeout(800);
        warnings.push({ engine, scheme, path, ...(await page.evaluate(warningsTold)) });
        await context.close();
      }
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  host.stop();
}

const checks = {
  theLogoIsDrawnByteForByteWhereverTheNameIs: { seen: seen.map(({ engine, scheme, face, marks }) => ({ engine, scheme, face, marks: marks.length, same: marks.every((one) => one === LOGO) })), ok: seen.length > 0 && seen.every((one) => one.marks.length > 0 && one.marks.every((mark) => mark === LOGO)) },
  theNameAndTheHeadingsAreSetInTheDisplayFace: {
    expected: SYSTEM_STACKS["system-serif"],
    seen: seen.map(({ engine, scheme, face, nameFaces, headingFaces }) => ({ engine, scheme, face, nameFaces, headingFaces })),
    ok: seen.every((one) => one.nameFaces.length > 0 && one.nameFaces.every((face) => flat(face) === SERIF) && (one.face !== "pages" || (one.headingFaces.some((h) => h.text === "Workshops by En Dash") && one.headingFaces.every((h) => flat(h.face) === SERIF)))),
  },
  theDescriptionIsTheHomesLineAndTheNamesHover: {
    seen: seen.map(({ engine, scheme, face, subtitles, nameTitles }) => ({ engine, scheme, face, subtitles, nameTitles })),
    ok: seen.every((one) => one.nameTitles.some((title) => title.includes(document_.description)) && (one.face !== "pages" || one.subtitles.includes(document_.description))),
  },
  theBrandsShapeReachesThePage: { seen: seen.map(({ engine, scheme, face, radius }) => ({ engine, scheme, face, radius })), ok: seen.every((one) => one.radius === "6px") },
  theSchemeTheHostStampedIsDrawn: { seen: seen.map(({ engine, scheme, face, drawn }) => ({ engine, face, stamped: scheme, drawn })), ok: seen.every((one) => one.drawn === one.scheme) },
  theAppsPreferredSchemeIsDrawnWhenNobodyChose: { preferred: document_.brand.scheme, seen: preferred, ok: preferred.length === engines.length * FACES.length && preferred.every((one) => one.drawn === "dark") },
  thePageWearsTheBrandsIconOnlyWhenTheHostOwnsIt: { seen: icons, ok: icons.length === engines.length && icons.every((one) => one.owned.length > 0 && one.owned.every((href) => href === ICON) && one.embedded.length === 1 && one.embedded[0] === "/host-icon.svg") },
  theLogoForTheSchemeIsTheOneDrawn: {
    seen: logos.filter((one) => one.logo === "pair").map(({ engine, scheme, face, faces }) => ({ engine, scheme, face, faces })),
    ok: logos.some((one) => one.logo === "pair") && logos.filter((one) => one.logo === "pair").every((one) => one.faces.length > 0 && one.faces.every((mark) => { const drawn = mark.filter((face) => face.drawn); return mark.length === 2 && drawn.length === 1 && drawn[0].scheme === one.scheme && drawn[0].fill === (one.scheme === "dark" ? "#fedcba" : "#123456"); })),
  },
  aLightLogoIsInvertedInTheDarkOnlyWhereTheBrandAsked: {
    seen: logos.filter((one) => one.logo === "invert").map(({ engine, scheme, face, fallbacks }) => ({ engine, scheme, face, fallbacks })),
    ok: logos.some((one) => one.logo === "invert") && logos.filter((one) => one.logo === "invert").every((one) => one.fallbacks.length > 0 && one.fallbacks.every((mark) => (one.scheme === "dark" ? /invert\(1\)/.test(mark.filter) && /hue-rotate\(180deg\)/.test(mark.filter) && mark.blend === "screen" : mark.filter === "none" && mark.blend === "normal"))),
  },
  theAppsOwnGroundIsDrawnInBothSchemes: {
    expected: GROUNDS,
    seen: grounds,
    ok: grounds.length === engines.length * SCHEMES.length * FACES.length && grounds.every((one) => one.token === (one.scheme === "light" ? GROUND : drawnFrom.dark.ground) && one.drawn === GROUNDS[one.scheme][one.face] && one.panel !== one.drawn) && drawnFrom.dark.ground !== GROUND,
  },
  aLogoUnderAnAppBaseLoadsForAVisitor: {
    base: APP_BASE,
    seen: underBase,
    ok:
      underBase.length === engines.length * FACES.length &&
      underBase.every((one) => one.pictures.length > 0 && one.pictures.every((picture) => picture.loaded && picture.src === `${APP_BASE}${UNDER_BASE}`) && one.icons.length > 0 && one.icons.every((href) => href === `${APP_BASE}${ICON}`) && one.iconAnswered === 200),
  },
  noWarningIsToldByHueAlone: {
    accent: PUMPKIN,
    seen: warnings,
    // Something is painted in the warning color on the home at least — a rule is broken there — and nothing so painted goes without the mark and the words.
    ok: warnings.length === engines.length * SCHEMES.length * WARNED_PATHS.length && warnings.every((one) => one.painted > 0) && warnings.every((one) => one.bare.length === 0),
  },
  noPageThrew: { errors, ok: errors.length === 0 },
};
const report = { at: new Date().toISOString(), engines, document: "packages/core/tests/document/fixtures/en-dash.gdd.json", checks, passed: Object.values(checks).every((check) => check.ok) };
writeFileSync(resolve(repoRoot, "docs/brand.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const [name, check] of Object.entries(checks)) process.stdout.write(`${check.ok ? "ok  " : "FAIL"} ${name}\n`);
process.exit(report.passed ? 0 : 1);
