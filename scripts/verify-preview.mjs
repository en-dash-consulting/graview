#!/usr/bin/env node
/**
 * A DOCUMENT AND A SEED, LOOKED AT WITH NO PRODUCT (`graview preview`,
 * `graview shots`).
 *
 * `graview serve` was the store and drew nothing, so n-dx built a product
 * only to see its projection, and proved every change with hand-written
 * Playwright screenshots. This runs the built command line the way a
 * stranger runs it — `graview preview <document> --seed <snapshot>` over
 * Graview Cloud's org document, no product, no vite — and asks a browser:
 *
 *   the one face draws the home, its bar in the one face's slot and no
 *   switch to a scene, says the seed's records, and lists a kind's records
 *   at its own address; the overview's address opens its Map over the
 *   home (HQ feature:f-preview-draws-the-one-face);
 *   asked for the routed face (`?graview-one-face=0`), the scene draws the
 *   graph's districts at the overview's address, and opened again there it
 *   stays;
 *   a change another seat makes on the served store reaches the open page,
 *   live, and the command's store holds it;
 *   `graview shots` writes a PNG for each named place, and refuses a place
 *   the app has not got, naming the ones it has;
 *   and a full-page picture of a place taller than the window is the whole
 *   place, its last row in it, though the place scrolls inside the embed;
 *   and pictures an app declared in code, a draft view's place named by its
 *   title;
 *   and pictures a declared lens's place with the lens drawn in it, not its
 *   page's head over nothing;
 *   and a visitor opens a form at /forms/rsvp (Roadmap f-public-forms),
 *   fills it and submits at 390 and 1440: the guest lands on the store as
 *   "a visitor via the RSVP form", a visitor minted per page, and nothing
 *   of the records already there is drawn or sent to the page;
 *   and the same RSVP declared on-publish: a visitor's answer lands, and a
 *   table the hosts add reaches a reader only once they publish, and a
 *   reader's open page (signed out, and on the link as no member) draws it
 *   then, without a reload, and never one still a draft;
 *   and the org given an opening screen (`brand.splash`, Roadmap
 *   f-splash-in-document) opens on it — in the first HTML, on the page
 *   before the app's code ran, gone once the place has drawn; and the
 *   screen alone is a status axe finds nothing on, its light-through-water
 *   shader drawing, moving, and still for a reader who asks for less motion;
 *   and the org declared dark, opened on a device that prefers light, opens
 *   through a dark screen and is drawn dark (Roadmap
 *   f-splash-follows-declared-scheme), its head offering the icon typed by
 *   what it is, a manifest whose every icon is answered as what it says, and
 *   the app's one color for the browser's chrome (f-app-icons-home-screen).
 *
 *   node scripts/verify-preview.mjs [--engine=chromium|webkit|firefox]
 *
 *   And a kind its host keeps (Graview HQ feature:f-host-backed-kinds): a
 *   preview handed a host in code reads that kind as the seat on an open
 *   page, a change at the host arrives with no reload, a press of the
 *   host's act is asked of it once and keeps no record, and a host that does
 *   not answer is said in a line while the rest of the page stays.
 *
 *   And a finished frame view of 450 KB put on the app's home by `graview
 *   view push` (HQ feature:f-frame-view-delivered-whole): refused and nothing
 *   sent where its manifest will not do, then drawn on the home from edge to
 *   edge of a desk and a phone, handed the app's records, and at its own
 *   address an opaque origin that reaches nothing of the store.
 *
 * Writes docs/preview.json.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
// The previews this starts answer only with the run's key: sent from here, and traded for each browser's cookie.
import { admit, keyed, keyedFetch as fetch, scrub } from "./lib/serve-key.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { vacant } from "./lib/serve.mjs";
import { faceShown } from "./lib/bar.mjs";
import { A_FEW_RECORDS, ADDED, BUILT_IN_STUDIO, composedStudio, NOTHING_SAID, PAST_A_FEW, readHome, ZERO_COUNT } from "./lib/first-home.mjs";
import { seatHeaders } from "../packages/ship/dist/index.js";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
const CLI = resolve(repoRoot, "packages/graview/dist/cli.js");
const DOCUMENT = "packages/core/tests/document/fixtures/org.gdd.json";
const SEED = "packages/core/tests/document/fixtures/org.seed.json";
const FORM_DOCUMENT = "packages/core/tests/document/fixtures/rsvp.gdd.json";
const FORM_SEED = "packages/core/tests/document/fixtures/rsvp.seed.json";
const LENS_DOCUMENT = "packages/core/tests/document/fixtures/threat-watch.gdd.json";
const LENS_SEED = "packages/core/tests/document/fixtures/threat-watch.seed.json";
const seed = JSON.parse(readFileSync(resolve(repoRoot, SEED), "utf8"));
const person = seed.nodes.find((node) => node.kind === "person");
const report = { at: new Date().toISOString(), engine: ENGINE, document: DOCUMENT, seed: SEED, checks: {} };

if (!existsSync(resolve(repoRoot, "packages/graview/dist/preview/index.html"))) {
  process.stderr.write("verify-preview: packages/graview/dist/preview is not built. Run pnpm build first.\n");
  process.exit(1);
}

await vacant(portFor("preview"), portFor("preview-shots"), portFor("preview-form"), portFor("preview-publishing"), portFor("preview-splash"));
const server = spawn(process.execPath, [CLI, "preview", DOCUMENT, "--seed", SEED, "--port", String(portFor("preview"))], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
let said = "";
server.stdout.on("data", (chunk) => (said += chunk));
server.stderr.on("data", (chunk) => (said += chunk));
const base = at("preview");
const started = Date.now();
for (;;) {
  try {
    if ((await fetch(`${base}/graview/health`)).ok) break;
  } catch {
    // not listening yet
  }
  if (Date.now() - started > 30_000 || server.exitCode !== null) {
    process.stderr.write(`verify-preview: graview preview did not start:\n${said}\n`);
    server.kill();
    process.exit(1);
  }
  await new Promise((ready) => setTimeout(ready, 200));
}
await admit(base);
report.said = scrub(said).trim().split("\n");

let browser;
const errors = [];
const shotsDir = mkdtempSync(join(tmpdir(), "graview-shots-"));
try {
  browser = await launchEngine(ENGINE);
  const open = async (path, viewport = { width: 1280, height: 900 }) => {
    const page = await browser.newPage({ viewport, colorScheme: "light" });
    page.on("pageerror", (error) => errors.push(`${path}: ${error.message}`));
    await page.goto(`${base}${path}`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });
    await page.waitForTimeout(800);
    return page;
  };

  /* ---- the one face, the preview's own (HQ feature:f-preview-draws-the-one-face): the home, and a kind's list at its own address */
  {
    const page = await open("/");
    const home = await page.evaluate(() => ({
      failed: window.__graviewFailed ?? null,
      title: document.title,
      oneFace: document.querySelector("[data-graview-one-place]") !== null,
      // The one app bar, in the one face's slot, with no switch to a scene in its menu.
      bar: document.querySelector("[data-graview-one-face-bar] [data-graview-app-bar]") !== null,
      switchToAScene: document.querySelector('[data-testid="app-menu-open"]')?.hasAttribute("data-scene") === true,
      text: document.body.innerText,
    }));
    await page.close();
    report.checks.theOneFaceDrawsTheHome = { failed: home.failed, title: home.title, oneFace: home.oneFace, bar: home.bar, switchToAScene: home.switchToAScene, ok: !home.failed && home.title === "En Dash Org" && home.oneFace && home.bar && !home.switchToAScene && home.text.includes(person.name) };
    const list = await open("/people");
    const listed = await list.evaluate(() => ({ heading: document.querySelector("[data-graview-page-title]")?.textContent?.trim() ?? null, text: document.body.innerText }));
    await list.close();
    report.checks.aKindsRecordsAreListedAtItsAddress = { heading: listed.heading, ok: listed.heading === "People" && listed.text.includes(person.name) };
  }

  /* ---- the one face's Map: the overview's address is the city over the home, the address the home's */
  {
    const page = await open("/places/overview");
    const map = await page.evaluate(() => ({
      level: document.querySelector('[data-testid="altitude"]')?.getAttribute("data-graview-one-face-level") ?? null,
      districts: document.querySelectorAll(".graview-ground *").length,
      path: location.pathname,
    }));
    await page.close();
    // Level 2 is the Map (`CITY`, one-place-geometry.ts).
    report.checks.theOverviewsAddressOpensTheOneFacesMap = { ...map, ok: map.level === "2" && map.districts > 10 && map.path === "/" };
  }

  /* ---- the routed face, asked for with ?graview-one-face=0: the overview's address draws the districts, and opened again it stays */
  {
    const page = await open("/places/overview?graview-one-face=0");
    const drawn = async () => ({
      // Scene is the app menu's row drawn checked.
      sceneOn: (await faceShown(page)) === "scene",
      ...(await page.evaluate(() => ({
        districts: document.querySelectorAll(".graview-ground *").length,
        path: location.pathname,
      }))),
    });
    const first = await drawn();
    // Opened again at the same address: the word is taken off the address once read, so a reload alone draws the one face.
    await page.goto(`${base}/places/overview?graview-one-face=0`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__graviewReady === true, null, { timeout: 60_000 });
    await page.waitForTimeout(800);
    const again = await drawn();
    await page.close();
    report.checks.theRoutedFacesSceneDrawsTheGraphAtTheOverviewsAddress = { first, again, ok: first.sceneOn && first.districts > 10 && again.sceneOn && again.path === "/places/overview" };
  }

  /* ---- the store is the served one: a change another seat makes on the served store reaches the open page, live */
  {
    const page = await open("/people");
    const { principal } = await (await fetch(`${base}/graview/document`)).json();
    const sent = await fetch(`${base}/graview/ops`, {
      method: "POST",
      headers: { "content-type": "application/json", ...seatHeaders({ ...principal, id: "someone-else" }) },
      body: JSON.stringify({ calls: [{ name: "add-person", args: { name: "Grace Hopper", role: "Visiting" } }] }),
    });
    const arrived = await page
      .waitForFunction(() => document.body.innerText.includes("Grace Hopper"), null, { timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
    await page.close();
    const state = await (await fetch(`${base}/graview/state`, { headers: seatHeaders(principal) })).json();
    report.checks.aChangeOnTheServedStoreReachesThePage = { status: sent.status, arrived, nodes: state.snapshot?.nodes?.length, ok: sent.ok && arrived && state.snapshot?.nodes?.length === seed.nodes.length + 1 };
  }

  /* ---- graview shots: a PNG a place, and a place it has not got refused by name */
  {
    const run = (places) =>
      spawnSync(process.execPath, [CLI, "shots", DOCUMENT, "--seed", SEED, "--places", places, "--out", shotsDir, "--port", String(portFor("preview-shots"))], { cwd: repoRoot, encoding: "utf8", timeout: 180_000 });
    const taken = run("home,overview,people");
    const files = ["home", "overview", "people"].map((name) => join(shotsDir, `${name}-light-1280.png`));
    const pngs = files.map((file) => existsSync(file) && statSync(file).size > 10_000 && readFileSync(file).subarray(1, 4).toString() === "PNG");
    report.checks.shotsWritesAPngForEachNamedPlace = { status: taken.status, said: taken.stdout.trim().split("\n").at(-1), pngs, ok: taken.status === 0 && pngs.every(Boolean) };
    const refused = run("nowhere");
    report.checks.shotsRefusesAPlaceTheAppHasNot = { status: refused.status, said: refused.stderr.trim(), ok: refused.status === 2 && refused.stderr.includes('no place called "nowhere"') && refused.stderr.includes("people") };
  }

  /*
   * ---- graview shots of a place taller than the window: the whole place,
   * not the window's worth. On the one face the window scrolls the page,
   * and shots grows the window to it so the level control stands at the
   * picture's foot; Threat Watch's By type (fourteen threats in four
   * groups) is about 1,400 pixels on a desk.
   */
  {
    const out = join(shotsDir, "long");
    const taken = spawnSync(
      process.execPath,
      [CLI, "shots", "packages/core/tests/document/fixtures/threat-watch.gdd.json", "--seed", "packages/core/tests/document/fixtures/threat-watch.seed.json", "--places", "By type", "--scheme", "light", "--width", "1280", "--out", out, "--port", String(portFor("preview-shots"))],
      { cwd: repoRoot, encoding: "utf8", timeout: 180_000 },
    );
    const file = join(out, "by-type-light-1280.png");
    let picture = null;
    if (existsSync(file)) {
      // The picture read back in the browser: its size, and the lowest row of pixels that is not the page's ground.
      const page = await browser.newPage();
      picture = await page.evaluate(async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0);
        const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
        const ground = data.slice((200 * width + 8) * 4, (200 * width + 8) * 4 + 3);
        let lowestInk = -1;
        // Right of the one face's level control (Page, Nearby, Map), which stands at the window's foot, and so at the picture's.
        for (let y = height - 1; y >= 0 && lowestInk < 0; y--) {
          for (let x = 320; x < width - 40; x++) {
            const i = (y * width + x) * 4;
            if (Math.abs(data[i] - ground[0]) + Math.abs(data[i + 1] - ground[1]) + Math.abs(data[i + 2] - ground[2]) > 60) {
              lowestInk = y;
              break;
            }
          }
        }
        return { width, height, lowestInk };
      }, `data:image/png;base64,${readFileSync(file).toString("base64")}`);
      await page.close();
    }
    /*
     * Taller than the window (900 on a desk), and its last row drawn in it:
     * ink below the window's foot, with no more than the page's own bottom
     * margin under it — a picture cut at the window has ink to its edge.
     */
    report.checks.aFullPagePictureOfALongPlaceShowsTheWholePlace = {
      status: taken.status,
      said: (taken.stdout.trim().split("\n").at(-1) ?? "") + taken.stderr.trim(),
      picture,
      ok: taken.status === 0 && picture !== null && picture.height > 900 && picture.lowestInk > 900 && picture.height - picture.lowestInk > 24 && picture.height - picture.lowestInk < 240,
    };
  }

  /* ---- graview shots of an app declared in code (W-245), its draft view's place named by its title (W-243) */
  {
    const fixture = (name) => `packages/guest/tests/fixtures/survey/${name}`;
    const out = join(shotsDir, "in-code");
    const taken = spawnSync(
      process.execPath,
      [CLI, "shots", fixture("app.mjs"), "--seed", fixture("seed.json"), "--view", fixture("glance.js"), "--manifest", fixture("glance.manifest.json"), "--places", "Stations at a glance,Stations", "--out", out, "--port", String(portFor("preview-shots"))],
      { cwd: repoRoot, encoding: "utf8", timeout: 180_000 },
    );
    const files = ["stations-at-a-glance", "stations"].map((name) => join(out, `${name}-light-1280.png`));
    const pngs = files.map((file) => existsSync(file) && statSync(file).size > 10_000 && readFileSync(file).subarray(1, 4).toString() === "PNG");
    report.checks.shotsPicturesAnAppInCodeAndItsDraftByTitle = { status: taken.status, said: (taken.stdout.trim().split("\n").at(-1) ?? "") + taken.stderr.trim(), pngs, ok: taken.status === 0 && pngs.every(Boolean) };
  }

  /*
   * ---- graview shots of a declared lens's place: the picture shows the lens, not its page's head over nothing.
   * The page said data-graview-drawn while a blocks lens was still to be drawn (its module here, its reveal held
   * back by React a moment), and "What to do" was photographed as a title and a line. Read from the PNG itself:
   * how many rows of pixels under the head differ from the page's ground.
   */
  {
    const out = join(shotsDir, "lens");
    const taken = spawnSync(
      process.execPath,
      [CLI, "shots", LENS_DOCUMENT, "--seed", LENS_SEED, "--places", "What to do,Active now", "--out", out, "--port", String(portFor("preview-shots"))],
      { cwd: repoRoot, encoding: "utf8", timeout: 180_000 },
    );
    const pictures = {};
    const reader = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    for (const name of ["what-to-do", "active-now"]) {
      const file = join(out, `${name}-light-1280.png`);
      if (!existsSync(file)) {
        pictures[name] = { written: false, ok: false };
        continue;
      }
      const inked = await reader.evaluate(async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, image.width, image.height);
        const at = (x, y) => (y * image.width + x) * 4;
        const ground = at(image.width - 4, image.height - 4);
        let rows = 0;
        // Under the page's title, its line and "All … as a list": where the lens draws.
        for (let y = 220; y < image.height; y += 1) {
          for (let x = 0; x < image.width; x += 2) {
            const i = at(x, y);
            if (Math.abs(data[i] - data[ground]) + Math.abs(data[i + 1] - data[ground + 1]) + Math.abs(data[i + 2] - data[ground + 2]) > 60) {
              rows += 1;
              break;
            }
          }
        }
        return rows;
      }, `data:image/png;base64,${readFileSync(file).toString("base64")}`);
      pictures[name] = { written: true, inkedRowsUnderTheHead: inked, ok: inked >= 100 };
    }
    await reader.close();
    report.checks.aLensPlacesPictureShowsTheLensContent = { status: taken.status, said: (taken.stdout.trim().split("\n").at(-1) ?? "") + taken.stderr.trim(), pictures, ok: taken.status === 0 && Object.values(pictures).every((one) => one.ok) };
  }

  /* ---- a form for a visitor (Roadmap f-public-forms): /forms/rsvp drawn alone, answered, and nothing of the app shown or sent */
  {
    const formServer = spawn(process.execPath, [CLI, "preview", FORM_DOCUMENT, "--seed", FORM_SEED, "--port", String(portFor("preview-form"))], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
    let formSaid = "";
    formServer.stdout.on("data", (chunk) => (formSaid += chunk));
    formServer.stderr.on("data", (chunk) => (formSaid += chunk));
    const formBase = at("preview-form");
    try {
      const began = Date.now();
      for (;;) {
        try {
          if ((await fetch(`${formBase}/graview/health`)).ok) break;
        } catch {
          // not listening yet
        }
        if (Date.now() - began > 30_000 || formServer.exitCode !== null) throw new Error(`graview preview of the RSVP did not start:\n${formSaid}`);
        await new Promise((ready) => setTimeout(ready, 200));
      }
      await admit(formBase);
      // What the visitor must never be shown or sent: every record already there, by what it says.
      const others = ["Grace Hopper", "grace@example.com", "Arriving late", "Rose table", "guest-grace", "table-rose"];
      const { principal: host } = await (await fetch(`${formBase}/graview/document`)).json();
      const widths = {};
      for (const width of [390, 1440]) {
        const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: "light" });
        page.on("pageerror", (error) => errors.push(`/forms/rsvp at ${width}: ${error.message}`));
        // Every answer the page is sent from the server, read for a record it must not hold.
        const sent = [];
        page.on("response", (response) => {
          if (new URL(response.url()).pathname.startsWith("/graview/")) sent.push(response.text().catch(() => ""));
        });
        await page.goto(`${formBase}/forms/rsvp`, { waitUntil: "load" });
        await page.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });
        const drawn = await page.evaluate(() => ({
          failed: window.__graviewFailed ?? null,
          title: document.querySelector("h1")?.textContent ?? null,
          fields: [...document.querySelectorAll("form [name]")].map((el) => el.getAttribute("name")),
          bar: document.querySelectorAll('nav, [data-testid^="app-face"], [data-testid^="app-place"]').length,
          links: document.querySelectorAll("a[href]").length,
          sideways: document.documentElement.scrollWidth > window.innerWidth,
          text: document.body.innerText,
        }));
        const name = `Ada Lovelace ${width}`;
        await page.fill('input[name="name"]', name);
        await page.selectOption('select[name="coming"]', "maybe");
        await page.click('button[type="submit"]');
        const received = await page
          .waitForFunction(() => document.querySelector('[role="status"]')?.textContent?.includes("Received"), null, { timeout: 15_000 })
          .then(() => true)
          .catch(() => false);
        const after = await page.evaluate(() => ({ status: document.querySelector('[role="status"]')?.textContent ?? null, focused: document.activeElement?.getAttribute("role") ?? document.activeElement?.tagName ?? null, text: document.body.innerText }));
        await page.waitForTimeout(300);
        const bodies = (await Promise.all(sent)).join("\n");
        await page.close();
        const state = await (await fetch(`${formBase}/graview/state`, { headers: seatHeaders(host) })).json();
        const landed = (state.snapshot?.nodes ?? []).find((node) => node.name === name);
        const shown = others.filter((said) => drawn.text.includes(said) || after.text.includes(said));
        const leaked = others.filter((said) => bodies.includes(said));
        widths[width] = {
          failed: drawn.failed,
          title: drawn.title,
          fields: drawn.fields,
          bar: drawn.bar,
          links: drawn.links,
          sideways: drawn.sideways,
          received,
          status: after.status,
          focused: after.focused,
          landed: landed ? { kind: landed.kind, coming: landed.coming } : null,
          shown,
          leaked,
          ok:
            !drawn.failed &&
            drawn.title === "RSVP" &&
            drawn.fields.join() === "name,email,coming,note" &&
            drawn.bar === 0 &&
            drawn.links === 0 &&
            !drawn.sideways &&
            received &&
            after.status?.includes("the hosts will write to you") === true &&
            after.focused === "status" &&
            landed?.kind === "guest" &&
            landed?.coming === "maybe" &&
            shown.length === 0 &&
            leaked.length === 0,
        };
      }
      const log = await (await fetch(`${formBase}/graview/state`, { headers: seatHeaders(host) })).json();
      const authors = (log.log ?? log.ops ?? []).filter((op) => String(op.intent ?? "").includes("Ada Lovelace")).map((op) => op.author);
      const named = authors.length === 2 && authors.every((author) => author?.name === "a visitor via the RSVP form" && /^form:/.test(author.id ?? "") && author.roles?.join() === "visitor") && authors[0].id !== authors[1].id;
      report.checks.aVisitorAnswersAFormAndSeesNoOtherRecord = { widths, authors, ok: Object.values(widths).every((one) => one.ok) && named };
    } catch (error) {
      report.checks.aVisitorAnswersAFormAndSeesNoOtherRecord = { error: String(error?.stack ?? error), ok: false };
    } finally {
      formServer.kill();
    }
  }

  /*
   * ---- an app that publishes (Roadmap f-publishing-lifecycle): the RSVP declared `on-publish`, the hosts working on it and
   * everyone reading its tables. A visitor's form answer lands on the store; a table the hosts add is not served to a reader
   * until they publish, and then is, with `servedThrough` a new cursor (opaque: a client neither reads nor compares one).
   */
  {
    const dir = mkdtempSync(join(tmpdir(), "graview-publishing-"));
    const declared = JSON.parse(readFileSync(resolve(repoRoot, FORM_DOCUMENT), "utf8"));
    declared.publishing = { mode: "on-publish", working: ["host"] };
    declared.policy.sees = [...declared.policy.sees, { roles: "*", kinds: ["table"] }];
    const file = join(dir, "rsvp-published.gdd.json");
    writeFileSync(file, JSON.stringify(declared));
    const publishingServer = spawn(process.execPath, [CLI, "preview", file, "--seed", FORM_SEED, "--port", String(portFor("preview-publishing"))], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
    let publishingSaid = "";
    publishingServer.stdout.on("data", (chunk) => (publishingSaid += chunk));
    publishingServer.stderr.on("data", (chunk) => (publishingSaid += chunk));
    const publishingBase = at("preview-publishing");
    try {
      const began = Date.now();
      for (;;) {
        try {
          if ((await fetch(`${publishingBase}/graview/health`)).ok) break;
        } catch {
          // not listening yet
        }
        if (Date.now() - began > 30_000 || publishingServer.exitCode !== null) throw new Error(`graview preview of the RSVP that publishes did not start:\n${publishingSaid}`);
        await new Promise((ready) => setTimeout(ready, 200));
      }
      await admit(publishingBase);
      const { principal: host } = await (await fetch(`${publishingBase}/graview/document`)).json();
      const reader = { kind: "human", id: "reader", name: "A reader", roles: [] };
      const stateOf = async (seat) => (await fetch(`${publishingBase}/graview/state`, { headers: seatHeaders(seat) })).json();
      const post = async (body) => (await fetch(`${publishingBase}/graview/ops`, { method: "POST", headers: { ...seatHeaders(host), "content-type": "application/json" }, body: JSON.stringify(body) })).json();
      const tables = (state) => (state.snapshot?.nodes ?? []).filter((node) => node.kind === "table").map((node) => node.name);
      // A visitor answers the form on the page, and it lands on the store.
      const page = await browser.newPage({ viewport: { width: 390, height: 900 }, colorScheme: "light" });
      page.on("pageerror", (error) => errors.push(`/forms/rsvp that publishes: ${error.message}`));
      await page.goto(`${publishingBase}/forms/rsvp`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });
      await page.fill('input[name="name"]', "Mary Somerville");
      await page.selectOption('select[name="coming"]', "yes");
      await page.click('button[type="submit"]');
      const received = await page
        .waitForFunction(() => document.querySelector('[role="status"]')?.textContent?.includes("Received"), null, { timeout: 15_000 })
        .then(() => true)
        .catch(() => false);
      await page.close();
      const answered = (await stateOf(host)).snapshot?.nodes?.some((node) => node.name === "Mary Somerville") === true;
      // The hosts add a table: their own state holds it, a reader's does not.
      await post({ calls: [{ name: "add-table", args: { name: "Unpublished table" } }] });
      const before = { host: tables(await stateOf(host)), reader: await stateOf(reader) };
      await post({ calls: [{ name: "publish", args: {} }] });
      const after = await stateOf(reader);
      const unpublishedHidden = before.host.includes("Unpublished table") && !tables(before.reader).includes("Unpublished table");
      const publishedShown = tables(after).includes("Unpublished table");
      report.checks.aReaderIsServedWhatWasPublished = {
        received,
        answered,
        hostTables: before.host,
        readerTablesBefore: tables(before.reader),
        readerTablesAfter: tables(after),
        servedThrough: { before: before.reader.servedThrough ?? null, after: after.servedThrough ?? null },
        ok: received && answered && unpublishedHidden && publishedShown && typeof after.servedThrough === "string" && after.servedThrough !== before.reader.servedThrough,
      };
    } catch (error) {
      report.checks.aReaderIsServedWhatWasPublished = { error: String(error?.stack ?? error), ok: false };
    }
    /*
     * ---- A reader's open page draws a publish live: the page sits as a reader — signed out, and signed in on the link
     * and no member — the document's seat said so, and the state and views it carried for the preview's own seat left
     * for the page to ask as the reader, its socket open. A table the hosts add is not drawn; once they publish it is,
     * without a reload; one they add after is not.
     */
    try {
      const { principal: host } = await (await fetch(`${publishingBase}/graview/document`)).json();
      const post = async (body) => (await fetch(`${publishingBase}/graview/ops`, { method: "POST", headers: { ...seatHeaders(host), "content-type": "application/json" }, body: JSON.stringify(body) })).json();
      const readers = {
        signedOut: { kind: "human", id: "anonymous", name: "A reader", roles: [], shared: true },
        linkVisitor: { kind: "human", id: "acct-link-visitor", name: "A link visitor", roles: [], linkVisitor: true },
      };
      const seats = {};
      for (const [who, readerSeat] of Object.entries(readers)) {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
        page.on("pageerror", (error) => errors.push(`the ${who} reader's page that publishes: ${error.message}`));
        // What the server sent the page, frame by frame, and the seat the page asked its state as: the server's judgment, not only the page's.
        const frames = [];
        page.on("websocket", (socket) => socket.on("framereceived", ({ payload }) => frames.push(String(payload))));
        const stateSeats = [];
        page.on("request", (request) => {
          if (/\/graview\/state(\?|$)/.test(new URL(request.url()).pathname + new URL(request.url()).search)) stateSeats.push(request.headers()["x-graview-seat"] ?? null);
        });
        await page.route(/\/graview\/document(\?|$)/, async (route) => {
          const response = await route.fetch();
          const { state: _state, views: _views, ...rest } = await response.json();
          await route.fulfill({ response, json: { ...rest, principal: readerSeat } });
        });
        await page.goto(`${publishingBase}/`, { waitUntil: "load" });
        await page.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });
        const drawn = (name) => page.evaluate((name) => document.body.innerText.includes(name), name);
        await page.waitForFunction(() => document.body.innerText.includes("Rose table"), null, { timeout: 15_000 });
        await page.evaluate(() => (window.__notReloaded = true));
        const published = `Table published live for the ${who} reader`;
        const draft = `Table still a draft for the ${who} reader`;
        await post({ calls: [{ name: "add-table", args: { name: published } }] });
        await page.waitForTimeout(600);
        const draftNotDrawn = !(await drawn(published));
        await post({ calls: [{ name: "publish", args: {} }] });
        const began = Date.now();
        const publishedDrawn = await page
          .waitForFunction((name) => document.body.innerText.includes(name), published, { timeout: 5_000 })
          .then(() => true)
          .catch(() => false);
        const drawnInMs = Date.now() - began;
        await post({ calls: [{ name: "add-table", args: { name: draft } }] });
        await page.waitForTimeout(600);
        const laterDraftNotDrawn = !(await drawn(draft));
        const notReloaded = await page.evaluate(() => window.__notReloaded === true);
        await page.close();
        const opsSent = frames.flatMap((text) => {
          try {
            const message = JSON.parse(text);
            return Array.isArray(message.ops) ? message.ops : [];
          } catch {
            return [];
          }
        });
        const servedAsAReader = opsSent.some((op) => op.withheld === true && typeof op.publishedThrough === "number");
        const draftNeverSent = frames.length > 0 && !frames.some((text) => text.includes(draft));
        const stateAskedAsTheReader = stateSeats.length > 0 && stateSeats.every((seat) => seat === readerSeat.id);
        const drawnWithinASecond = publishedDrawn && drawnInMs <= 1_000;
        seats[who] = {
          draftNotDrawn,
          publishedDrawn,
          drawnInMs,
          drawnWithinASecond,
          laterDraftNotDrawn,
          notReloaded,
          servedAsAReader,
          draftNeverSent,
          stateSeats,
          frames: frames.length,
          ok: draftNotDrawn && drawnWithinASecond && laterDraftNotDrawn && notReloaded && servedAsAReader && draftNeverSent && stateAskedAsTheReader,
        };
      }
      report.checks.aReadersOpenPageDrawsAPublishWithoutAReload = { ...seats, ok: Object.values(seats).every((one) => one.ok) };
    } catch (error) {
      report.checks.aReadersOpenPageDrawsAPublishWithoutAReload = { error: String(error?.stack ?? error), ok: false };
    } finally {
      publishingServer.kill();
      rmSync(dir, { recursive: true, force: true });
    }
  }

  /*
   * ---- an app's opening screen (Roadmap f-splash-in-document): the org document given `brand.splash`, served by the
   * same command. The page's first HTML carries the screen before the app's root, it is on the page when the document
   * has parsed (before any of the app's code ran), and it is gone once the place says data-graview-drawn — for the
   * shader screen (its WebGL canvas, or the editorial look where the browser has none) and the ascii one alike.
   */
  {
    const dir = mkdtempSync(join(tmpdir(), "graview-splash-"));
    const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#0f6e5c"/><circle cx="12" cy="3" r="2" fill="#f7f7f2"/></svg>';
    const styles = {};
    for (const style of ["shader", "ascii"]) {
      const declared = JSON.parse(readFileSync(resolve(repoRoot, DOCUMENT), "utf8"));
      declared.brand = { ...(declared.brand ?? {}), splash: { style, image: SVG, kicker: "Who does what" } };
      const file = join(dir, `org-${style}.gdd.json`);
      writeFileSync(file, JSON.stringify(declared));
      await vacant(portFor("preview-splash"));
      const splashServer = spawn(process.execPath, [CLI, "preview", file, "--seed", SEED, "--port", String(portFor("preview-splash"))], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
      let splashSaid = "";
      splashServer.stdout.on("data", (chunk) => (splashSaid += chunk));
      splashServer.stderr.on("data", (chunk) => (splashSaid += chunk));
      const splashBase = at("preview-splash");
      const stopped = new Promise((done) => splashServer.on("exit", done));
      try {
        const began = Date.now();
        for (;;) {
          try {
            if ((await fetch(`${splashBase}/graview/health`)).ok) break;
          } catch {
            // not listening yet
          }
          if (Date.now() - began > 30_000 || splashServer.exitCode !== null) throw new Error(`graview preview of the org with a ${style} screen did not start:\n${splashSaid}`);
          await new Promise((ready) => setTimeout(ready, 200));
        }
        await admit(splashBase);
        const served = await (await fetch(`${splashBase}/`)).text();
        const inFirstHtml = served.indexOf('id="graview-splash"') > -1 && served.indexOf('id="graview-splash"') < served.indexOf('id="graview-app"') && served.includes(`data-style="${style}"`);
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
        page.on("pageerror", (error) => errors.push(`/ with a ${style} screen: ${error.message}`));
        // Whether the screen stood on the page the moment the document had parsed, before the app's module ran.
        await page.addInitScript(() => {
          document.addEventListener("DOMContentLoaded", () => {
            const screen = document.getElementById("graview-splash");
            window.__splashAtStart = screen !== null && getComputedStyle(screen).display !== "none" && screen.matches(":popover-open");
          });
        });
        await page.goto(`${splashBase}/`, { waitUntil: "load" });
        await page.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });
        await page.waitForSelector("[data-graview-drawn]", { state: "attached", timeout: 60_000 });
        const gone = await page
          .waitForFunction(() => document.getElementById("graview-splash") === null, null, { timeout: 5_000 })
          .then(() => true)
          .catch(() => false);
        const seen = await page.evaluate(() => ({ atStart: window.__splashAtStart === true, failed: window.__graviewFailed ?? null, title: document.title }));
        await page.close();
        styles[style] = { inFirstHtml, ...seen, gone, ok: inFirstHtml && seen.atStart && gone && !seen.failed };
      } catch (error) {
        styles[style] = { error: String(error?.stack ?? error), ok: false };
      } finally {
        splashServer.kill();
        await stopped;
      }
    }
    rmSync(dir, { recursive: true, force: true });
    report.checks.anOpeningScreenCoversThePageUntilItsPlaceHasDrawn = { styles, ok: Object.values(styles).every((one) => one.ok) };
  }

  /*
   * ---- the opening screen photographed (Roadmap f-framework-small-fixes-0-1-66): `graview shots --opening-screen`
   * pictures the screen alone, held, light and dark, once it has settled and under reduced motion — the first second a
   * reader sees, which every picture of a place is taken after. An app with no screen is refused by name.
   */
  {
    const dir = mkdtempSync(join(tmpdir(), "graview-opening-"));
    const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#0f6e5c"/><circle cx="12" cy="3" r="2" fill="#f7f7f2"/></svg>';
    const declared = JSON.parse(readFileSync(resolve(repoRoot, DOCUMENT), "utf8"));
    declared.brand = { ...(declared.brand ?? {}), splash: { style: "ascii", image: SVG, kicker: "Who does what" } };
    const file = join(dir, "org-opening.gdd.json");
    writeFileSync(file, JSON.stringify(declared));
    const out = join(dir, "shots");
    const taken = spawnSync(process.execPath, [CLI, "shots", file, "--seed", SEED, "--opening-screen", "--scheme", "both", "--out", out, "--port", String(portFor("preview-shots"))], { cwd: repoRoot, encoding: "utf8", timeout: 180_000 });
    const names = ["opening-screen-light-1280", "opening-screen-dark-1280", "opening-screen-reduced-motion-light-1280", "opening-screen-reduced-motion-dark-1280"];
    const pngs = Object.fromEntries(names.map((name) => [name, existsSync(join(out, `${name}.png`)) && readFileSync(join(out, `${name}.png`)).subarray(1, 4).toString() === "PNG"]));
    const bytes = (name) => (existsSync(join(out, `${name}.png`)) ? readFileSync(join(out, `${name}.png`)) : Buffer.alloc(0));
    // Light and dark are two pictures, and nothing of a place was taken alongside.
    const differ = !bytes(names[0]).equals(bytes(names[1]));
    const onlyTheScreen = existsSync(out) && readdirSync(out).every((one) => one.startsWith("opening-screen-"));
    const refused = spawnSync(process.execPath, [CLI, "shots", DOCUMENT, "--seed", SEED, "--opening-screen", "--out", out, "--port", String(portFor("preview-shots"))], { cwd: repoRoot, encoding: "utf8", timeout: 180_000 });
    report.checks.shotsPicturesTheOpeningScreenSettledLightAndDark = {
      status: taken.status,
      said: (taken.stdout.trim().split("\n").at(-1) ?? "") + taken.stderr.trim(),
      pngs,
      differ,
      onlyTheScreen,
      refused: { status: refused.status, said: refused.stderr.trim() },
      ok: taken.status === 0 && Object.values(pngs).every(Boolean) && differ && onlyTheScreen && refused.status === 2 && refused.stderr.includes("no opening screen"),
    };
    rmSync(dir, { recursive: true, force: true });
  }

  /*
   * ---- a dark app on a light device, kept on a home screen (Roadmap f-splash-follows-declared-scheme,
   * f-app-icons-home-screen): the org declared dark, its page icon an emoji, its opening screen editorial. Opened on a
   * device that prefers light, the screen is dark — its ground and its words — before any of the app's code ran, and
   * the app then opens dark; the page's head offers the icon typed by what it is, a manifest that names the app and
   * whose every icon the server answers as what it says it is, and the app's one color for the browser's chrome.
   */
  {
    const dir = mkdtempSync(join(tmpdir(), "graview-dark-app-"));
    const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#d7192f"/></svg>';
    const declared = JSON.parse(readFileSync(resolve(repoRoot, DOCUMENT), "utf8"));
    declared.brand = { ...(declared.brand ?? {}), scheme: "dark", favicon: { emoji: "🎤" }, splash: { style: "editorial", image: SVG, kicker: "Who does what" } };
    const file = join(dir, "org-dark.gdd.json");
    writeFileSync(file, JSON.stringify(declared));
    await vacant(portFor("preview-splash"));
    const darkServer = spawn(process.execPath, [CLI, "preview", file, "--seed", SEED, "--port", String(portFor("preview-splash"))], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
    let darkSaid = "";
    darkServer.stdout.on("data", (chunk) => (darkSaid += chunk));
    darkServer.stderr.on("data", (chunk) => (darkSaid += chunk));
    const darkBase = at("preview-splash");
    const stopped = new Promise((done) => darkServer.on("exit", done));
    try {
      const began = Date.now();
      for (;;) {
        try {
          if ((await fetch(`${darkBase}/graview/health`)).ok) break;
        } catch {
          // not listening yet
        }
        if (Date.now() - began > 30_000 || darkServer.exitCode !== null) throw new Error(`graview preview of the dark org did not start:\n${darkSaid}`);
        await new Promise((ready) => setTimeout(ready, 200));
      }
      await admit(darkBase);
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
      page.on("pageerror", (error) => errors.push(`/ of a dark app: ${error.message}`));
      // The screen as it stood the moment the document had parsed, before the app's module ran.
      await page.addInitScript(() => {
        document.addEventListener("DOMContentLoaded", () => {
          const screen = document.getElementById("graview-splash");
          const title = screen?.querySelector(".graview-splash-title");
          window.__splashSeen = screen ? { scheme: screen.getAttribute("data-scheme"), ground: getComputedStyle(screen).backgroundColor, ink: title ? getComputedStyle(title).color : null } : null;
          // The head as served, before the face drew (it points the page's icon at the brand's own while it is drawn).
          window.__headIcons = [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map((link) => ({ rel: link.rel, type: link.getAttribute("type"), href: link.getAttribute("href") }));
        });
      });
      await page.goto(`${darkBase}/`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });
      await page.waitForSelector("[data-graview-drawn]", { state: "attached", timeout: 60_000 });
      await page.waitForTimeout(600);
      const seen = await page.evaluate(async () => {
        const lightness = (color) => {
          const [r, g, b] = (color ?? "").match(/[\d.]+/g)?.map(Number) ?? [NaN, NaN, NaN];
          return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        };
        const root = document.querySelector('[class^="graview-embed-"], [class*=" graview-embed-"]');
        const icons = window.__headIcons ?? [];
        const manifestHref = document.querySelector('link[rel="manifest"]')?.getAttribute("href") ?? null;
        const answered = async (href) => {
          const response = await fetch(href);
          return { href, status: response.status, type: (response.headers.get("content-type") ?? "").split(";")[0] };
        };
        const manifestResponse = manifestHref ? await fetch(manifestHref) : null;
        const manifest = manifestResponse?.ok ? await manifestResponse.json() : null;
        return {
          splash: window.__splashSeen ?? null,
          splashGroundLightness: lightness(window.__splashSeen?.ground),
          splashInkLightness: lightness(window.__splashSeen?.ink),
          app: root ? getComputedStyle(root).colorScheme : null,
          icons,
          iconsAnswered: await Promise.all(icons.filter((icon) => !icon.href.startsWith("data:")).map((icon) => answered(icon.href).then((said) => ({ ...said, said: icon.type })))),
          manifestHref,
          manifestType: (manifestResponse?.headers.get("content-type") ?? "").split(";")[0],
          manifest,
          manifestIcons: manifest ? await Promise.all(manifest.icons.map((icon) => answered(icon.src).then((said) => ({ ...said, said: icon.type })))) : [],
          themeColors: [...document.querySelectorAll('meta[name="theme-color"]')].map((meta) => ({ content: meta.getAttribute("content"), media: meta.getAttribute("media"), lightness: lightness(meta.getAttribute("content").match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16)).join(",")) })),
        };
      });
      await page.close();
      report.checks.aDarkAppOpensThroughADarkSplashOnALightDevice = {
        device: "light",
        ...seen.splash,
        groundLightness: seen.splashGroundLightness,
        inkLightness: seen.splashInkLightness,
        app: seen.app,
        ok: seen.splash?.scheme === "dark" && seen.splashGroundLightness < 0.25 && seen.splashInkLightness > 0.75 && seen.app === "dark",
      };
      report.checks.theHeadOffersHomeScreenIcons = {
        icons: seen.icons,
        iconsAnswered: seen.iconsAnswered,
        manifestHref: seen.manifestHref,
        manifestType: seen.manifestType,
        manifest: seen.manifest,
        manifestIcons: seen.manifestIcons,
        themeColors: seen.themeColors,
        ok:
          seen.icons.some((icon) => icon.rel === "icon" && icon.type === "image/svg+xml") &&
          seen.iconsAnswered.length > 0 &&
          seen.iconsAnswered.every((icon) => icon.status === 200 && (!icon.said || icon.said === icon.type)) &&
          seen.manifestType === "application/manifest+json" &&
          seen.manifest?.name === declared.name &&
          seen.manifest?.display === "standalone" &&
          seen.manifestIcons.length > 0 &&
          seen.manifestIcons.every((icon) => icon.status === 200 && icon.type === icon.said) &&
          seen.themeColors.length > 0 &&
          seen.themeColors.every((meta) => meta.media === null && meta.lightness < 0.25),
      };
    } catch (error) {
      report.checks.aDarkAppOpensThroughADarkSplashOnALightDevice = { error: String(error?.stack ?? error), ok: false };
      report.checks.theHeadOffersHomeScreenIcons = { error: String(error?.stack ?? error), ok: false };
    } finally {
      darkServer.kill();
      await stopped;
      rmSync(dir, { recursive: true, force: true });
    }
  }

  /*
   * ---- the opening screen alone, as `splashHtml` writes it, on a page no place ever draws on (Roadmap
   * splash-html-aria-label-without-role, splash-shader-light-through-water). axe finds nothing on it in any style —
   * it is a status, named by its title — and light through water (`caustics`) draws: its WebGL canvas stays (a
   * shader that failed to compile or link takes it away), what it shows moves, and for a reader who asks for less
   * motion it stands still.
   */
  {
    const { splashHtml, SPLASH_STYLES } = await import("../packages/pages/dist/splash.js");
    const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#0f6e5c"/><circle cx="12" cy="3" r="2" fill="#f7f7f2"/></svg>';
    const brand = { name: "Org chart", accent: "#0f6e5c" };
    const axeSource = readFileSync(resolve(repoRoot, "node_modules/axe-core/axe.min.js"), "utf8");
    const pageOf = (splash) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Org chart</title><style>${splash.css}</style></head><body>${splash.html}<script>${splash.script}</script><main id="graview-app"><h1>Org chart</h1></main></body></html>`;
    const axeFound = {};
    for (const style of SPLASH_STYLES) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      try {
        await page.setContent(pageOf(splashHtml({ ...brand, splash: { style, image: SVG, kicker: "Who does what", ...(style === "shader" ? { shader: "caustics" } : {}) } })), { waitUntil: "load" });
        await page.addScriptTag({ content: axeSource });
        const found = await page.evaluate(async () => {
          const result = await window.axe.run(document.getElementById("graview-splash"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
          return result.violations.map((violation) => `${violation.id}: ${violation.help}`);
        });
        axeFound[style] = { role: await page.getAttribute("#graview-splash", "role"), found, ok: found.length === 0 };
      } catch (error) {
        axeFound[style] = { error: String(error?.stack ?? error), ok: false };
      } finally {
        await page.close();
      }
    }
    report.checks.theOpeningScreenIsAStatusAxeFindsNothingOn = { styles: axeFound, ok: Object.values(axeFound).every((one) => one.ok && one.role === "status") };

    const water = async (reducedMotion) => {
      const page = await browser.newPage({ viewport: { width: 640, height: 400 }, reducedMotion });
      try {
        await page.setContent(pageOf(splashHtml({ ...brand, splash: { style: "shader", shader: "caustics", image: SVG } })), { waitUntil: "load" });
        const webgl = await page.evaluate(() => !!document.createElement("canvas").getContext("webgl"));
        await page.waitForTimeout(700);
        const canvas = page.locator("#graview-splash .graview-splash-canvas");
        const stays = (await canvas.count()) === 1;
        const first = stays ? await canvas.screenshot() : undefined;
        await page.waitForTimeout(700);
        const second = stays ? await canvas.screenshot() : undefined;
        return { webgl, stays, moves: !!first && !!second && !first.equals(second) };
      } finally {
        await page.close();
      }
    };
    try {
      const moving = await water("no-preference");
      const still = await water("reduce");
      // A browser with no WebGL shows the editorial screen instead, which the claim above covers; one with it must draw.
      const ok = moving.webgl ? moving.stays && moving.moves && still.stays && !still.moves : ENGINE !== "chromium";
      report.checks.lightThroughWaterDrawsMovesAndStandsStillForLessMotion = { moving, still, ok };
    } catch (error) {
      report.checks.lightThroughWaterDrawsMovesAndStandsStillForLessMotion = { error: String(error?.stack ?? error), ok: false };
    }
  }

  /*
   * ---- a near-first app's first home (Roadmap f-first-home-leads-with-jobs-not-zeros): a studio's skills, designs and
   * tools given the design `composeDesign` proposes, opened with no records and then with one, two and three, at 390 and
   * 1280. Its home never says a count of nothing ("0 skills", "zero", "none yet") nor stands a section with nothing in it
   * ("Nothing right now.", "No … ahead.", a title over no records); with nothing in it, it says what to add first,
   * named from the declaration; and once its job has a record waiting, the job's question is the page's heading.
   *
   * And the same studio as written, with no composed home (Roadmap f-built-in-home-few-records-no-zeros): the built-in
   * home a TypeScript app, or a document whose owner never took the composer's home, is drawn. With one to three
   * records it draws no "none yet" chip, no job with nothing waiting and no picture of a kind with nothing in it; with
   * four, past a few (Graview HQ feature:f-built-in-home-quiet-jobs-past-a-few-records), it says its job with nothing
   * waiting again, in its quiet line under the jobs.
   */
  const homes = { composed: await composedStudio(repoRoot), "built-in": BUILT_IN_STUDIO };
  const seenOf = {};
  for (const [which, studio] of Object.entries(homes)) {
    const dir = mkdtempSync(join(tmpdir(), "graview-first-home-"));
    const file = join(dir, "studio.gdd.json");
    const seedFile = join(dir, "studio.seed.json");
    writeFileSync(file, JSON.stringify(studio));
    writeFileSync(seedFile, JSON.stringify({ nodes: [], edges: [] }));
    await vacant(portFor("preview-first-home"));
    const homeServer = spawn(process.execPath, [CLI, "preview", file, "--seed", seedFile, "--port", String(portFor("preview-first-home"))], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
    let homeSaid = "";
    homeServer.stdout.on("data", (chunk) => (homeSaid += chunk));
    homeServer.stderr.on("data", (chunk) => (homeSaid += chunk));
    const homeBase = at("preview-first-home");
    const stopped = new Promise((done) => homeServer.on("exit", done));
    const seen = (seenOf[which] = {});
    try {
      const began = Date.now();
      for (;;) {
        try {
          if ((await fetch(`${homeBase}/graview/health`)).ok) break;
        } catch {
          // not listening yet
        }
        if (Date.now() - began > 30_000 || homeServer.exitCode !== null) throw new Error(`graview preview of the ${which} studio did not start:\n${homeSaid}`);
        await new Promise((ready) => setTimeout(ready, 200));
      }
      await admit(homeBase);
      const { principal } = await (await fetch(`${homeBase}/graview/document`)).json();
      // The built-in studio is opened with one record past a few as well.
      const added = which === "built-in" ? [...ADDED, ...PAST_A_FEW] : ADDED;
      for (let records = 0; records <= added.length; records += 1) {
        if (records > 0) {
          const sent = await fetch(`${homeBase}/graview/ops`, { method: "POST", headers: { "content-type": "application/json", ...seatHeaders(principal) }, body: JSON.stringify({ calls: [added[records - 1]] }) });
          if (!sent.ok) throw new Error(`${added[records - 1].name} was refused: ${sent.status} ${await sent.text()}`);
        }
        for (const width of [390, 1280]) {
          const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: "light" });
          page.on("pageerror", (error) => errors.push(`the ${which} studio's home with ${records} records at ${width}: ${error.message}`));
          await page.goto(`${homeBase}/`, { waitUntil: "load" });
          await page.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });
          await page.waitForSelector("[data-graview-drawn]", { state: "attached", timeout: 60_000 });
          await page.waitForTimeout(600);
          const home = await page.evaluate(readHome);
          await page.close();
          seen[`${records} at ${width}`] = {
            ...home,
            zeroCount: home.text.match(ZERO_COUNT)?.[0] ?? null,
            nothingSaid: home.text.match(NOTHING_SAID)?.[0] ?? null,
            empty: home.sections.filter((section) => section.rows === 0).map((section) => section.title),
            begins: home.text.includes("Begin with “Add a skill”, under Skills."),
            text: undefined,
          };
        }
      }
    } catch (error) {
      seen.error = String(error?.stack ?? error);
    } finally {
      homeServer.kill();
      await stopped;
      rmSync(dir, { recursive: true, force: true });
    }
  }
  {
    const seen = seenOf.composed;
    const each = Object.entries(seen).filter(([at]) => at !== "error").map(([, one]) => one);
    report.checks.aFirstHomeSaysNoCountOfNothingAt390And1280 = { seen: Object.fromEntries(Object.entries(seen).map(([at, one]) => [at, typeof one === "string" ? one : one.zeroCount])), ok: !seen.error && each.length === 8 && each.every((one) => one.zeroCount === null) };
    report.checks.aFirstHomeStandsNoSectionWithNothingInIt = {
      seen: Object.fromEntries(each.map((one, n) => [Object.keys(seen)[n], { nothingSaid: one.nothingSaid, empty: one.empty, sections: one.sections }])),
      ok: !seen.error && each.length === 8 && each.every((one) => one.nothingSaid === null && one.empty.length === 0),
    };
    // Empty, the home is its way in alone: what to add first, named by the act that adds it and the list it is under, and none of the built-in home's sections.
    const begins = [seen["0 at 390"], seen["0 at 1280"]];
    report.checks.anEmptyAppIsToldWhatToAddFirst = {
      seen: begins.map((one) => ({ heading: one?.heading, begins: one?.begins, built: one?.built })),
      ok: begins.every((one) => one?.begins === true && one.built.length === 0),
    };
    const led = [seen["3 at 390"], seen["3 at 1280"]];
    report.checks.aFirstHomeLeadsWithItsJobOnceARecordWaits = {
      headings: Object.fromEntries(each.map((one, n) => [Object.keys(seen)[n], one.heading])),
      ok: led.every((one) => one?.composed && one.heading === "Which designs are waiting for review?") && seen["1 at 1280"]?.heading === "One tool." && seen["2 at 1280"]?.heading === "One skill and one tool.",
    };
  }
  {
    // The built-in home with one to three records: no chip of none, no job with nothing waiting, no picture of nothing, no count of nothing.
    const seen = seenOf["built-in"];
    const few = Object.entries(seen).filter(([at]) => /^[123] at /.test(at)).map(([, one]) => one);
    report.checks.aBuiltInHomeWithOneToThreeRecordsSaysNoNoneYetAndNoEmptyJob = {
      seen: Object.fromEntries(Object.entries(seen).map(([at, one]) => [at, typeof one === "string" ? one : { heading: one.heading, chips: one.chips, quietJobs: one.quietJobs, emptyJobs: one.emptyJobs, emptyPictures: one.emptyPictures, zeroCount: one.zeroCount, nothingSaid: one.nothingSaid }])),
      ok:
        !seen.error &&
        few.length === 6 &&
        few.every((one) => !one.composed && one.chips.length > 0 && one.chips.every((chip) => !/none yet/i.test(chip)) && one.quietJobs === 0 && one.emptyJobs === 0 && one.emptyPictures === 0 && one.zeroCount === null && one.nothingSaid === null) &&
        // Its job leads once a design waits for review.
        seen["3 at 390"]?.heading === "Which designs are waiting for review?" &&
        seen["3 at 1280"]?.heading === "Which designs are waiting for review?",
    };
    // Past a few records, a job with nothing waiting is information again: said in its quiet line, in the jobs section.
    const past = [`${A_FEW_RECORDS + 1} at 390`, `${A_FEW_RECORDS + 1} at 1280`].map((at) => seen[at]);
    report.checks.aBuiltInHomePastAFewRecordsSaysItsQuietJob = {
      seen: past.map((one) => (one ? { heading: one.heading, quietLines: one.quietLines, jobsSection: one.jobsSection, chips: one.chips } : null)),
      ok:
        !seen.error &&
        past.every(
          (one) =>
            one &&
            !one.composed &&
            one.jobsSection &&
            one.quietLines.join() === "Which designs have shipped? No designs right now." &&
            one.heading === "Which designs are waiting for review?" &&
            one.chips.every((chip) => !/none yet/i.test(chip)),
        ),
    };
  }

  /* ------- a kind its host keeps, read live as the seat on an open page (Graview HQ feature:f-host-backed-kinds) */
  {
  const { servePreview } = await import("../packages/ship/dist/index.js");
  const { declarationHash, systemDeclaration } = await import("../packages/core/dist/host.js");
  const yours = JSON.parse(readFileSync(resolve(repoRoot, "scripts/fixtures/host-kinds/yours.gdd.json"), "utf8"));
  /** A host that keeps each seat's own apps, as a service's own tables would, and says every call it was asked. */
  const kept = new Map([
    ["ada", [{ id: "a1", fields: { name: "Ledger" }, version: "1" }]],
    ["bo", [{ id: "b1", fields: { name: "Bo's own" }, version: "1" }]],
  ]);
  const asked = [];
  let slow = false;
  const waited = () => (slow ? new Promise((settle) => setTimeout(settle, 1500)) : Promise.resolve());
  const kindHost = {
    deadlineMs: 600,
    rereadEveryMs: 2000,
    manifest: () => ({ collections: { apps: { fields: { name: "string" }, acts: ["app.rename"] } } }),
    async read(seat, _kind, ids) {
      asked.push(`read:${seat.id}`);
      await waited();
      return ids.map((id) => (kept.get(seat.id) ?? []).find((one) => one.id === id) ?? null);
    },
    async find(seat) {
      asked.push(`find:${seat.id}`);
      await waited();
      return { records: kept.get(seat.id) ?? [] };
    },
    async act(seat, _kind, act, id, args) {
      asked.push(`act:${act}:${seat.id}`);
      const records = kept.get(seat.id) ?? [];
      kept.set(seat.id, records.map((one) => (one.id === id ? { id, fields: { ...one.fields, name: args.name }, version: String(Number(one.version) + 1) } : one)));
      return { ok: true, said: `Renamed to ${args.name}` };
    },
  };
  const system = systemDeclaration({ manifest: kindHost.manifest(), hashes: [declarationHash(yours)], app: "app_yours" });
  await vacant(portFor("preview-host"));
  const hosting = await servePreview({
    document: yours,
    page: resolve(repoRoot, "packages/graview/dist/preview"),
    port: portFor("preview-host"),
    principal: { kind: "human", id: "ada", roles: ["member"] },
    kindHost: { host: kindHost, system, app: "app_yours", name: "the host" },
    connections: false,
  });
  try {
    const ada = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    ada.on("pageerror", (error) => errors.push(`host kinds: ${error.message}`));
    await ada.goto(`${hosting.address.replace(/\/(\?|$)/, "/apps$1")}`, { waitUntil: "load" });
    await ada.waitForFunction(() => window.__graviewReady === true || typeof window.__graviewFailed === "string", null, { timeout: 60_000 });
    const shown = await ada.waitForFunction(() => document.body.innerText.includes("Ledger"), null, { timeout: 20_000 }).then(() => true, () => false);
    const others = await ada.evaluate(() => document.body.innerText.includes("Bo's own"));
    report.checks.aKindItsHostKeepsIsReadAsTheSeatOnAnOpenPage = { shown, othersShown: others, ok: shown && !others };

    // The host's records change with nothing told: the page reads them again on its own, with no reload.
    await ada.evaluate(() => (window.__notLoadedAgain = true));
    kept.set("ada", [...kept.get("ada"), { id: "a2", fields: { name: "Garden" }, version: "1" }]);
    const arrived = await ada.waitForFunction(() => document.body.innerText.includes("Garden"), null, { timeout: 15_000 }).then(() => true, () => false);
    // And one the host tells of arrives at once.
    kept.set("ada", [...kept.get("ada"), { id: "a3", fields: { name: "Orchard" }, version: "1" }]);
    const toldAt = Date.now();
    await hosting.served.hostChanged({ kind: "app" });
    const told = await ada.waitForFunction(() => document.body.innerText.includes("Orchard"), null, { timeout: 5_000 }).then(() => true, () => false);
    const notLoadedAgain = await ada.evaluate(() => window.__notLoadedAgain === true);
    report.checks.aChangeAtTheHostReachesTheOpenPageWithoutAReload = { arrived, told, toldMs: Date.now() - toldAt, notLoadedAgain, ok: arrived && told && notLoadedAgain };

    // A press of the host's act on the record's page: judged, asked of the host once, and the record read again.
    const actsBefore = asked.filter((one) => one.startsWith("act:")).length;
    await ada.goto(`${hosting.address.replace(/\/(\?|$)/, "/apps/a1$1")}`, { waitUntil: "load" });
    await ada.waitForFunction(() => window.__graviewReady === true, null, { timeout: 60_000 });
    await ada.waitForFunction(() => document.body.innerText.includes("Ledger"), null, { timeout: 20_000 });
    await ada.getByRole("button", { name: "Rename", exact: true }).first().click();
    const field = ada.locator("[data-testid^=form-] input").first();
    await field.waitFor({ timeout: 10_000 });
    await field.fill("Books");
    await ada.locator("[data-testid^=form-] button[type=submit]").first().click();
    const renamed = await ada.waitForFunction(() => document.body.innerText.includes("Books"), null, { timeout: 15_000 }).then(() => true, () => false);
    const actsAsked = asked.filter((one) => one.startsWith("act:")).length - actsBefore;
    const state = await (await fetch(`${hosting.address.replace(/\/(\?|$)/, "/graview/state$1")}`, { headers: seatHeaders(hosting.principal) })).json();
    const hostActed = (state.log ?? []).filter((op) => op.hostActed !== undefined);
    const stored = (state.snapshot?.nodes ?? []).filter((node) => node.kind === "app");
    report.checks.aHostActPressedOnThePageIsAskedOnceAndKeepsNoRecord = {
      renamed,
      actsAsked,
      hostActed: hostActed.map((op) => op.intent),
      stored: stored.length,
      ok: renamed && actsAsked === 1 && hostActed.length === 1 && hostActed[0].intent === "Renamed to Books" && stored.length === 0,
    };

    // A host that does not answer in time: the page keeps what it read, and says in a line it could not reach it.
    await ada.goto(`${hosting.address.replace(/\/(\?|$)/, "/apps$1")}`, { waitUntil: "load" });
    await ada.waitForFunction(() => window.__graviewReady === true, null, { timeout: 60_000 });
    await ada.waitForFunction(() => document.body.innerText.includes("Books"), null, { timeout: 20_000 });
    slow = true;
    await hosting.served.hostChanged({ kind: "app" });
    const line = await ada
      .waitForFunction(() => document.querySelector('[data-testid="host-window"]')?.textContent ?? false, null, { timeout: 10_000 })
      .then((handle) => handle.jsonValue(), () => null);
    const keptShown = await ada.evaluate(() => document.body.innerText.includes("Books"));
    slow = false;
    report.checks.aHostThatDoesNotAnswerIsSaidInALineAndTheRestStays = { line, keptShown, ok: typeof line === "string" && line.includes("Couldn't reach the host") && keptShown };

    // A pin kept here links an app the host keeps: linked only where the host answers it for her, read from her own window, and gone from the link when it leaves it.
    await hosting.served.hostChanged({ kind: "app" });
    const ops = (body) => fetch(`${hosting.address.replace(/\/(\?|$)/, "/graview/ops$1")}`, { method: "POST", headers: { ...seatHeaders(hosting.principal), "content-type": "application/json" }, body: JSON.stringify(body) });
    await ops({ calls: [{ name: "add-pin", args: { note: "About the books" } }] });
    const pinState = await (await fetch(`${hosting.address.replace(/\/(\?|$)/, "/graview/state$1")}`, { headers: seatHeaders(hosting.principal) })).json();
    const pin = (pinState.snapshot?.nodes ?? []).find((node) => node.kind === "pin" && node.note === "About the books");
    const othersRefused = (await ops({ calls: [{ name: "edit-pin", args: { id: pin?.id, app: "app:b1" } }] })).status === 409;
    const linked = (await ops({ calls: [{ name: "edit-pin", args: { id: pin?.id, app: "app:a1" } }] })).status === 200;
    await ada.goto(`${hosting.address.replace(/\/(\?|$)/, `/pins/${encodeURIComponent(pin?.id ?? "none")}$1`)}`, { waitUntil: "load" });
    await ada.waitForFunction(() => window.__graviewReady === true, null, { timeout: 60_000 });
    const named = await ada
      .waitForFunction(() => [...document.querySelectorAll("[data-graview-linked-state=found]")].some((one) => one.textContent.includes("Books")), null, { timeout: 20_000 })
      .then(() => true, () => false);
    const othersNamed = await ada.evaluate(() => document.body.innerText.includes("Bo's own"));
    kept.set("ada", kept.get("ada").filter((one) => one.id !== "a1"));
    await hosting.served.hostChanged({ kind: "app" });
    const goneFromTheLink = await ada
      .waitForFunction(() => document.querySelector("[data-graview-linked-state=denied]") !== null && ![...document.querySelectorAll("[data-graview-linked]")].some((one) => one.textContent.includes("Books")), null, { timeout: 15_000 })
      .then(() => true, () => false);
    const savedState = await (await fetch(`${hosting.address.replace(/\/(\?|$)/, "/graview/state$1")}`, { headers: seatHeaders(hosting.principal) })).json();
    const keptOnlyTheId = (savedState.snapshot?.nodes ?? []).find((node) => node.id === pin?.id)?.app === "app:a1" && !(savedState.snapshot?.nodes ?? []).some((node) => node.kind === "app") && !JSON.stringify(savedState.snapshot).includes("Books");
    report.checks.aPinLinksOnlyAnAppItsSeatIsServedAndReadsItFromItsOwnWindow = { othersRefused, linked, named, othersNamed, goneFromTheLink, keptOnlyTheId, ok: othersRefused && linked && named && !othersNamed && goneFromTheLink && keptOnlyTheId };
  } finally {
    await hosting.close();
  }
  }

  /* ------- a finished frame view of 450 KB, put on the home by graview view push (HQ feature:f-frame-view-delivered-whole) */
  {
    const folder = mkdtempSync(join(tmpdir(), "graview-push-"));
    try {
      const client = readFileSync(resolve(repoRoot, "packages/guest/client.js"), "utf8");
      // What a bundled site is: the client and its script in the page, a part of it run from a blob: address, and the rest of its weight as data in the file.
      const head = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Front</title><style>html,body{margin:0}main{height:600px;font:20px system-ui;background:#134;color:#fff}</style><main><h1>The whole front</h1><p id="people"></p></main><script>${client}</script><script>
const guest = GraviewGuest.connect();
guest.subscribe((props) => { document.getElementById("people").textContent = props.nodes.map((node) => node.label).join(", "); });
guest.size(600);
const part = document.createElement("script");
part.src = URL.createObjectURL(new Blob(["window.partRan = true"], { type: "text/javascript" }));
document.head.append(part);
</script><script type="text/plain">`;
      const html = `${head}${"g".repeat(450_000 - head.length - "</script></html>".length)}</script></html>`;
      const page = join(folder, "front.html");
      writeFileSync(page, html);
      const manifest = (name, said) => {
        writeFileSync(join(folder, name), JSON.stringify({ name: "front", attach: "home", cardinality: "many", bleed: "full", reads: { kinds: ["person"] }, ...said }));
        return join(folder, name);
      };
      const push = (at) => spawnSync(process.execPath, [CLI, "view", "push", page, "--app", keyed(`${base}/`), "--manifest", at, "--declaration", DOCUMENT], { cwd: repoRoot, encoding: "utf8", timeout: 60_000 });
      const refused = push(manifest("unsound.json", { reads: { kinds: ["castle"] } }));
      const afterRefusal = (await (await fetch(`${base}/graview/document`)).json()).frameViews ?? null;
      report.checks.aPushThatFailsItsCheckSendsNothing = { status: refused.status, said: scrub(refused.stderr).trim().replaceAll(folder, "<folder>"), ok: refused.status === 1 && refused.stderr.includes("castle") && refused.stderr.includes("was not sent") && afterRefusal === null };
      const pushed = push(manifest("sound.json", {}));
      const widths = {};
      for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
        const home = await open("/", viewport);
        const inside = await home.waitForSelector('iframe[data-guest-view="front"]', { timeout: 20_000 }).then((element) => element.contentFrame(), () => null);
        const drawn = inside ? await inside.waitForFunction((name) => document.getElementById("people")?.textContent.includes(name) && window.partRan === true, person.name, { timeout: 20_000 }).then(() => true, () => false) : false;
        const box = inside
          ? await home.evaluate(() => {
              const { left, width, height, top } = document.querySelector('iframe[data-guest-view="front"]').getBoundingClientRect();
              return { left: Math.round(left), width: Math.round(width), height: Math.round(height), top: Math.round(top), window: document.documentElement.clientWidth };
            })
          : null;
        await home.close();
        widths[viewport.width] = { drawn, box, ok: drawn && box.left === 0 && box.width === box.window && box.height >= 600 };
      }
      report.checks.aPushedFrameOf450KBIsTheHomeEdgeToEdge = { bytes: html.length, status: pushed.status, said: scrub(pushed.stdout + pushed.stderr).trim(), widths, ok: html.length === 450_000 && pushed.status === 0 && pushed.stdout.includes("2.00 MB") && Object.values(widths).every((one) => one.ok) };
      // The page that draws it frames this host and the video players alone.
      let asked = 0;
      const elsewhere = createServer((_request, response) => {
        asked += 1;
        response.end("elsewhere");
      });
      await new Promise((ready) => elsewhere.listen(0, "127.0.0.1", ready));
      const drawing = await browser.newPage();
      await drawing.goto(`${base}/`, { waitUntil: "load" });
      const framed = await drawing.waitForSelector('iframe[data-guest-view="front"]', { timeout: 20_000 }).then((element) => element.contentFrame());
      await framed.waitForFunction(() => window.partRan === true, null, { timeout: 20_000 });
      await framed.evaluate((to) => void setTimeout(() => (location.href = to), 0), `http://127.0.0.1:${elsewhere.address().port}/`);
      await drawing.waitForTimeout(1_500);
      await drawing.close();
      elsewhere.closeAllConnections();
      await new Promise((closed) => elsewhere.close(closed));
      report.checks.aPageThatDrawsAPushedFrameFramesOnlyItsOwnHost = { asked, ok: asked === 0 };
      // Opened at its own address, where no frame sandboxes it: its answer does.
      const alone = await browser.newPage();
      await alone.goto(`${base}/graview/frames/front`, { waitUntil: "load" });
      const reach = await alone.evaluate(async (at) => ({ origin: self.origin, cookie: (() => { try { return document.cookie === "" ? "none" : "read"; } catch { return "refused"; } })(), store: await fetch(at).then((answer) => answer.status, () => "refused") }), `${base}/graview/state`);
      await alone.close();
      report.checks.aPushedFrameOpenedAloneReachesNothingOfTheStore = { ...reach, ok: reach.origin === "null" && reach.cookie === "refused" && reach.store === "refused" };
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }

  report.checks.noPageThrew = { errors, ok: errors.length === 0 };
  report.passed = Object.values(report.checks).every((check) => check.ok);
} catch (error) {
  report.error = String(error?.stack ?? error);
  report.passed = false;
} finally {
  await browser?.close();
  server.kill();
  rmSync(shotsDir, { recursive: true, force: true });
}

mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
writeFileSync(resolve(repoRoot, "docs/preview.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const [name, check] of Object.entries(report.checks)) process.stdout.write(`${check.ok ? "ok  " : "FAIL"} ${name}\n`);
if (report.error) process.stdout.write(`${report.error}\n`);
process.stdout.write("wrote docs/preview.json\n");
process.exit(report.passed ? 0 : 1);
