#!/usr/bin/env node
/**
 * Does `graview create` make a project a stranger can actually run?
 *
 * `smoke-install` proves the tarballs work as an SDK, headless. This proves
 * the ONBOARDING, in five rehearsals:
 *
 *   1. npm.   The scaffolder writes a project; it installs from the packed
 *             tarballs with no workspace and no path mapping; its OWN verify
 *             passes; the checker says so in its own words; the skills land
 *             where both assistants look; and a real browser walks the first
 *             hour on the one face — the home's way in, its derived form, the
 *             seat's starter data from the bar's Activity, the studio from
 *             the person's menu writing a field into src/domain, the control
 *             at the foot out to the map and back, a reload that remembers,
 *             the way back to empty, the keyboard alone, the pages at phone
 *             width, the embed, and axe-core in both schemes.
 *   2. pnpm.  The same project through the other package manager.
 *   3. door.  `create-graview` — what `npm create graview` runs — installed
 *             from its tarball, makes the same project.
 *   4. link.  A project that consumes the framework from this checkout by
 *             path, through the CLI's own install, with a hyphenated kind.
 *   5. site.  `graview create --template site` from the tarballs, its own
 *             verify, its build served: the design at / to a visitor with
 *             no bar, Find, way back, trail or theme, the desk at /desk to
 *             the owner with all of them, and one store under both.
 *
 *   node scripts/smoke-create.mjs [--keep] [--no-browser] [--engine=chromium|webkit|firefox]
 *
 * Writes docs/create.json.
 */
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { packTarballs, pinToTarballs } from "./lib/tarballs.mjs";
import { portFor } from "./lib/ports.mjs";
import { vacant } from "./lib/serve.mjs";
import { openActivity } from "./lib/bar.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..");
const scratch = mkdtempSync(join(tmpdir(), "graview-create-"));
const cli = resolve(repoRoot, "packages/graview/dist/cli.js");
const withBrowser = !process.argv.includes("--no-browser");
const report = { at: new Date().toISOString(), scratch, engine: engineName(), npm: {}, pnpm: {}, door: {}, linked: {}, browser: {}, site: {} };

const run = (command, args, cwd, env = {}) =>
  execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, ...env },
  });

const trimmed = (error) =>
  [error.stdout, error.stderr, error.message]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, 8000);

/** The line the checker itself writes: "no problems found", or its count of errors and warnings. */
const checkerSentence = (output) =>
  output.split("\n").find((line) => /no problems found|\d+ error\(s\), \d+ warning\(s\)/.test(line)) ?? null;

/** Every file under a project that a person would commit. */
const tree = (dir, prefix = "") =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !["node_modules", "dist", "build", "docs", ".claude", ".agents", ".git"].includes(entry.name))
    .filter((entry) => !/lock/.test(entry.name))
    .flatMap((entry) =>
      entry.isDirectory() ? tree(join(dir, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`],
    )
    .sort();

/* The key the dev server's doors ask for (`@graview/ship/dev`), said to the server this run starts and carried by the page it opens. */
const DOOR_KEY = `smoke-create-${process.pid}-${Date.now()}-door`;

function startVite(cwd, port) {
  const child = spawn("npx", ["vite", "--port", String(port), "--strictPort"], {
    cwd,
    env: { ...process.env, GRAVIEW_DOOR_KEY: DOOR_KEY },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  return new Promise((ready, fail) => {
    const timer = setTimeout(() => fail(new Error("vite did not start in 60s")), 60_000);
    child.stdout.on("data", (chunk) => {
      if (String(chunk).includes(String(port))) {
        clearTimeout(timer);
        ready(child);
      }
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      fail(new Error(`vite exited with ${code}`));
    });
  });
}

/** The project's production build, served as it is (`vite preview`): what a site is once it is built. */
function startPreview(cwd, port) {
  const child = spawn("npx", ["vite", "preview", "--port", String(port), "--strictPort"], { cwd, env: process.env, stdio: ["ignore", "pipe", "pipe"], detached: true });
  return new Promise((ready, fail) => {
    const timer = setTimeout(() => fail(new Error("vite preview did not start in 60s")), 60_000);
    child.stdout.on("data", (chunk) => {
      if (String(chunk).includes(String(port))) {
        clearTimeout(timer);
        ready(child);
      }
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      fail(new Error(`vite preview exited with ${code}`));
    });
  });
}

const stop = (child) => {
  if (!child) return;
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
};

const axeSource = readFileSync(resolve(repoRoot, "node_modules/axe-core/axe.min.js"), "utf8");
/** axe-core against the live page: the violations, by rule and impact. */
async function axe(page) {
  await page.addScriptTag({ content: axeSource });
  return page.evaluate(async () => {
    const result = await window.axe.run(document, { resultTypes: ["violations"] });
    // Where, too: a violation seen once on a runner and never again is fixed only if the verdict says what it stood on.
    return result.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, on: v.nodes.slice(0, 3).map((node) => ({ target: node.target.join(" "), html: node.html.slice(0, 160), said: node.failureSummary?.split("\n").slice(0, 3).join(" ") ?? null })) }));
  });
}

let vite;
let browser;
try {
  const tarballs = packTarballs(repoRoot, scratch);
  report.packed = Object.keys(tarballs);

  /* ================================================================ npm */
  const app = resolve(scratch, "field-notes");
  const created = run(
    process.execPath,
    // One space for both doors (FR-243): unsaid, each would claim the folder it was made in.
    [cli, "create", app, "--name", "Field Notes", "--kind", "note", "--space", "smoke", "--pm", "npm", "--no-install"],
    scratch,
  );
  report.npm.created = created.split("\n")[0];
  report.npm.tree = tree(app);

  /*
   * The specifiers the scaffold wrote name versions that are on no registry
   * yet, so only the SPECIFIERS change: every @graview/* dependency points
   * at its tarball. The files, scripts and shape are exactly what a
   * stranger gets.
   */
  const manifest = JSON.parse(readFileSync(resolve(app, "package.json"), "utf8"));
  writeFileSync(resolve(app, "package.json"), `${JSON.stringify(pinToTarballs(manifest, tarballs), null, 2)}\n`);

  run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"], app);
  report.npm.installed = true;
  report.npm.lockfile = existsSync(resolve(app, "package-lock.json"));

  // The project's OWN verify — the script the scaffold wrote, not one of ours.
  run("npm", ["run", "verify"], app);
  report.npm.verified = true;

  /*
   * And what the check SAID. A bin that resolves to the wrong file, or a
   * guard that decides it was imported rather than run, exits 0 having done
   * nothing — the quietest way a check can pass. So the verdict is the
   * checker's own sentence, not the exit code.
   */
  report.npm.checkSaid = checkerSentence(run("npm", ["run", "check"], app));

  // The address the app claims and where the checkout keeps it (FR-243): written by create, and the check above passed on them.
  report.npm.address = /^\s*address: "([^"]+)",$/m.exec(readFileSync(resolve(app, "src/domain/app.ts"), "utf8"))?.[1] ?? null;
  report.npm.entry = manifest.graview ?? null;
  report.npm.describedWithAddress = run("npx", ["graview", "describe", "./dist/domain/app.js"], app).split("\n")[0] ?? null;

  // The check also FAILS when it should: an edge to a kind nobody declared
  // is what the whole gate exists for.
  const schemaPath = resolve(app, "src/domain/schema.ts");
  const schema = readFileSync(schemaPath, "utf8");
  writeFileSync(schemaPath, schema.replace('to: ["note"]', 'to: ["nobody"]'));
  try {
    run("npm", ["run", "typecheck"], app);
    report.npm.brokenSchemaTypechecked = true;
  } catch (error) {
    report.npm.brokenSchemaTypechecked = false;
    report.npm.tscSaid = String(error.stdout ?? "").split("\n").find((line) => line.includes("error TS")) ?? null;
  } finally {
    writeFileSync(schemaPath, schema);
  }

  /*
   * ONE MISTAKE, ONE FINDING. A mutation without a title was reported twice,
   * as a warning and as an error, in two voices; the check names it once.
   */
  const mutationsPath = resolve(app, "src/domain/mutations.ts");
  const mutations = readFileSync(mutationsPath, "utf8");
  writeFileSync(mutationsPath, mutations.replace('  title: "Add a note",\n', ""));
  try {
    const said = (() => {
      try {
        return run("npm", ["run", "check"], app);
      } catch (error) {
        return `${error.stdout ?? ""}${error.stderr ?? ""}`;
      }
    })();
    report.npm.untitled = [...said.matchAll(/\[([a-z][a-z-]*)\]/g)].map((match) => match[1]).filter((code) => code.includes("title"));
  } finally {
    writeFileSync(mutationsPath, mutations);
  }

  // The domain compiled to plain modules that the CLI can load — the
  // contract every other tool (docs, the pages face, a host) relies on.
  run("npx", ["graview", "docs", "./dist/domain/app.js", "--out", "docs"], app);
  report.npm.docsWritten = existsSync(resolve(app, "docs/llms.txt")) && existsSync(resolve(app, "docs/agents.md"));
  report.npm.docsNameTheActs = readFileSync(resolve(app, "docs/agents.md"), "utf8").includes("add-note");

  // The authoring skills, where both assistants look.
  run("npm", ["run", "skills"], app);
  report.npm.skills = [".claude/skills/graview-new-app/SKILL.md", ".agents/skills/graview-new-app/SKILL.md"].every(
    (file) => existsSync(resolve(app, file)),
  );

  // A production build exists, separate from the checked declaration.
  report.npm.built = existsSync(resolve(app, "build/index.html")) && existsSync(resolve(app, "dist/domain/app.js"));

  /* ======================================================= the browser */
  if (withBrowser) {
    const port = portFor("created");
    const base = `http://localhost:${port}`;
    await vacant(port);
    vite = await startVite(app, port);
    browser = await launchEngine(engineName(), { headless: true });
    const errors = [];
    const watch = (page) => {
      page.on("pageerror", (error) => errors.push(String(error.message ?? error)));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      return page;
    };
    const ready = async (page) => {
      await page.waitForFunction(() => "__graviewReady" in window, null, { timeout: 30_000 });
      await page.waitForTimeout(500);
    };
    // The one face has come once the page has moved into it and the city under it is laid out.
    const oneFace = async (page) => {
      await page.waitForSelector("[data-graview-one-place]", { timeout: 30_000 });
      await page.waitForFunction(() => !document.documentElement.hasAttribute("data-graview-one-face-arriving"), null, { timeout: 30_000 });
      await page.waitForTimeout(300);
    };
    // The home's way in, until there is a way past it (`Begin` in src/ui/pages.tsx).
    const wayIn = (page) => page.locator('[data-testid="begin"]').count();

    const page = watch(await browser.newPage({ viewport: { width: 1280, height: 800 } }));
    const b = report.browser;

    /* ---- the first screen: the app's home on the one face, its way in offering the first note */
    await page.goto(`${base}/`, { waitUntil: "networkidle" });
    await ready(page);
    await oneFace(page);
    b.onTheOneFace = await page.evaluate(() => ({
      face: document.querySelector("[data-graview-one-place]") !== null,
      // One control at the foot says where you are: Page, Nearby, Map.
      levels: [0, 1, 2].map((stop) => document.querySelector(`[data-testid="altitude-stop-${stop}"]`)?.textContent?.trim() ?? null),
      // And nothing switches to another face: the city is the camera rising from the page.
      switchToAScene: [...document.querySelectorAll("[data-graview-app-bar] a, [data-graview-app-bar] button")].some((el) => /^\s*(the )?scene\s*$/i.test(el.textContent ?? "")),
      path: location.pathname,
    }));
    b.wayInOffers = await page.locator('[data-testid="begin-add-note"]').textContent().catch(() => "");
    b.wordmarkSaysTheName = (await page.evaluate(() => (document.querySelector("[data-graview-app-bar]") ?? document.querySelector("header"))?.textContent ?? "")).includes("Field Notes");
    b.axeEmptyLight = await axe(page);

    /* ---- the seat at zero: starter data, proposed from the declaration, from the bar's Activity */
    b.theSeatIsOnTheBar = (await page.locator('[data-graview-app-bar] [data-testid="inbox-button"]').count()) > 0;
    await openActivity(page);
    await page.waitForTimeout(300);
    b.seatOffered = ((await page.locator('[data-testid="agent-seat-row"] [data-testid="agent-starter"]').textContent().catch(() => "")) ?? "").trim();
    await page.click('[data-testid="agent-seat-row"] [data-testid="agent-starter"]');
    await page.locator('[data-testid="activity"] li').first().waitFor({ state: "attached", timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(1000);
    b.seatLog = await page.evaluate(() => [...document.querySelectorAll('[data-testid="activity"] li')].map((li) => li.textContent.trim()).slice(0, 4));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    // The home's way in stands down once the kind has something in it.
    b.seatPlantedSomething = (await wayIn(page)) === 0;

    /* ---- the studio: the app's own declaration from the person's menu, a field added and written into src/domain */
    await page.goto(`${base}/?fresh=1&graview_door=${encodeURIComponent(DOOR_KEY)}`, { waitUntil: "networkidle" });
    await ready(page);
    await oneFace(page);
    await page.click('[data-graview-app-bar] [data-testid="app-menu-open"]');
    await page.waitForTimeout(400);
    b.studioInTheMenu = (await page.locator('[data-testid="profile-keeping"] [data-testid="studio-place"]').count()) > 0;
    const schemaPath = resolve(app, "src/domain/schema.ts");
    // Every file the door may write, as the project was made, to put back after.
    const domainDir = resolve(app, "src/domain");
    const domainBefore = new Map(readdirSync(domainDir).map((name) => [name, readFileSync(resolve(domainDir, name), "utf8")]));
    try {
      await page.click('[data-testid="profile-keeping"] [data-testid="studio-place"]');
      await page.waitForSelector('[data-testid="studio"]', { timeout: 20_000 });
      await page.waitForTimeout(1200);
      b.studioOpened = true;
      // On the one face, as every app opens: the kinds' page, then the note kind's own, and its act there.
      const face = page.locator('[data-testid="studio-face"]');
      await face.locator('a[href="/kinds"]').first().click({ timeout: 20_000 });
      await face.locator('a[href="/kinds/declared%3Anote"]').first().click({ timeout: 10_000 });
      await face.locator("[data-affordance]", { hasText: "Add a field" }).first().click({ timeout: 10_000 });
      // A name and a type; not required, so the act the project wrote to make a note still compiles as written.
      const form = face.locator("form", { has: page.locator('input[name="label"]') }).first();
      await form.locator('input[name="label"]').fill("weather");
      const type = form.locator("select").first();
      await type.selectOption(await type.evaluate((select) => [...select.options].find((option) => option.value !== "")?.value ?? ""));
      await form.getByRole("button", { name: "Add a field" }).click();
      await page.waitForTimeout(600);
      await page.click('[data-testid="studio-apply"]');
      /*
       * Written through the dev server's door into the project's own file; the
       * dev server then reloads the page onto it, so the file is what is read.
       */
      for (const end = Date.now() + 30_000; Date.now() < end && !readFileSync(schemaPath, "utf8").includes("weather"); ) await page.waitForTimeout(250);
      b.studioWroteTheField = readFileSync(schemaPath, "utf8").includes("weather");
      if (!b.studioWroteTheField) b.studioSeen = await page.evaluate(() => (document.querySelector('[data-testid="studio-applied"]') ?? document.querySelector('[data-testid="studio"]'))?.textContent?.trim().slice(0, 300) ?? null).catch(() => null);
    } catch (error) {
      b.studioFailed = String(error.message ?? error).split("\n")[0];
      b.studioSeen = await page.evaluate(() => (document.querySelector('[data-testid="studio-applied"]') ?? document.querySelector('[data-testid="studio"]'))?.textContent?.trim().slice(0, 300) ?? null).catch(() => null);
    } finally {
      // The project is put back as it was made, for every step after this one.
      for (const [name, text] of domainBefore) writeFileSync(resolve(domainDir, name), text);
      for (const name of readdirSync(domainDir)) if (!domainBefore.has(name)) rmSync(resolve(domainDir, name), { force: true });
    }
    // The dev server reloads onto the schema as it was; the steps after this one begin on their own page.
    await page.waitForTimeout(1500);

    /* ---- the derived form: the way in's offer, answered in words */
    await page.goto(`${base}/?remember=1`, { waitUntil: "networkidle" });
    await ready(page);
    await oneFace(page);
    await page.click('[data-testid="begin-add-note"]');
    await page.waitForTimeout(300);
    /*
     * The ask names its field IN WORDS. `label` is the declaration's
     * identifier, and a person is asked for a "Name".
     */
    b.asksInWords = await page.evaluate(() => {
      const input = document.querySelector('[data-testid="begin"] form input');
      return input ? { name: input.getAttribute("aria-label"), placeholder: input.placeholder } : null;
    });
    await page.fill('[data-testid="begin"] input[aria-label="Name"]', "Water the ferns");
    await page.click('[data-testid="begin"] form button[type="submit"]');
    await page.waitForTimeout(700);
    // The way in stands down once every kind has something in it.
    b.theFormAddedIt = (await wayIn(page)) === 0;

    /* ---- the control at the foot: the same page out to the whole map of the app */
    await page.click('[data-testid="altitude-stop-2"]');
    await page.waitForTimeout(1500);
    b.theMap = await page.evaluate(() => {
      const city = document.querySelector('[data-testid="one-place-city"]');
      return {
        city: city !== null && getComputedStyle(city).visibility !== "hidden" && getComputedStyle(city).display !== "none",
        districts: document.querySelectorAll("[data-graview-district-tag]").length,
        path: location.pathname,
      };
    });
    await page.click('[data-testid="altitude-stop-0"]');
    await page.waitForTimeout(1200);
    b.backOnThePage = await page.evaluate(() => document.querySelector('[data-testid="altitude-stop-0"]')?.getAttribute("aria-pressed"));

    /* ---- it remembers: the same browser, asking to */
    await page.goto(`${base}/?remember=1`, { waitUntil: "networkidle" });
    await ready(page);
    await oneFace(page);
    // The note made above is still here.
    b.survivedAReload = (await wayIn(page)) === 0;
    b.saysRemembered = (await page.locator('[data-testid="remembered"]').first().textContent().catch(() => "")).trim();
    b.offersStartFresh = (await page.locator('[data-testid="start-fresh"]').count()) > 0;

    /* ---- back to empty: a driven browser starts fresh, and ?fresh=1 is the way back */
    await page.goto(`${base}/?fresh=1`, { waitUntil: "networkidle" });
    await ready(page);
    await oneFace(page);
    b.freshIsEmptyAgain = (await wayIn(page)) === 1;

    /* ---- the dark scheme, as the system or ?theme=dark asks for it */
    await page.goto(`${base}/?theme=dark`, { waitUntil: "networkidle" });
    await ready(page);
    await oneFace(page);
    b.axeAfterDark = await axe(page);

    /* ---- somebody else's page at phone width: the one face held to its box */
    /*
     * The project's embed draws the one face, as its own address does, held
     * to the element it is mounted in: a box about 350 wide, which is the
     * shape a Graview in a column of an article has on any monitor. Its bar
     * stands at the box's top, not the window's, and no Ask box is drawn
     * across the page being acted on: the quick ask replaced it (Roadmap
     * f-quick-ask-framework).
     */
    const narrow = watch(await browser.newPage({ viewport: { width: 390, height: 844 } }));
    await narrow.goto(`${base}/embed.html`, { waitUntil: "networkidle" });
    await narrow.waitForSelector("#here [data-graview-one-place]", { timeout: 30_000 });
    await narrow.waitForTimeout(800);
    b.narrow = await narrow.evaluate(() => {
      const root = document.querySelector("#here [data-graview-embed]");
      const box = root?.getBoundingClientRect();
      const bar = document.querySelector("#here [data-graview-one-face-bar]")?.getBoundingClientRect();
      const inside = (r) => Boolean(r && box && r.width > 0 && r.left >= box.left - 0.5 && r.right <= box.right + 0.5 && r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5);
      return {
        askBox: document.querySelector('#here [data-testid="seat"], #here [data-testid="seat-field"]') !== null,
        inItsBox: root?.hasAttribute("data-graview-one-face-box") === true && inside(bar),
      };
    });
    /*
     * THE PROFILE IS WHOLE AND ON TOP (W-119, FR-76). It hung from its
     * button's right edge, 280 wide: in a 350-wide embed it began off the
     * screen, and the embed's own `overflow: hidden` cut it. It stands in
     * the browser's top layer now, kept to the viewport rather than to the
     * embed's box: wholly on screen, and nothing drawn over its middle.
     */
    await narrow.click('#here [data-testid="app-menu-open"]');
    await narrow.waitForTimeout(400);
    b.profileInEmbed = await narrow.evaluate(() => {
      const pane = document.querySelector('#here [data-testid="app-menu"]');
      if (!pane) return { pane: false };
      const r = pane.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        pane: true,
        inside: r.left >= -1 && r.right <= document.documentElement.clientWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1,
        onTop: hit !== null && pane.contains(hit),
      };
    });
    await narrow.close();

    /* ---- somebody else's page: the embed the project ships with */
    /*
     * A project's `embed.html` is an ordinary page with the app mounted into
     * one element of it. What must be true there is not what is true at the
     * app's own address: the host owns the `main`, the embed brings a named
     * region of its own, and nothing it draws sits outside a landmark.
     */
    const host = watch(await browser.newPage({ viewport: { width: 1280, height: 900 } }));
    await host.goto(`${base}/embed.html`, { waitUntil: "networkidle" });
    await host.waitForTimeout(1500);
    b.embed = await host.evaluate(() => {
      const root = document.getElementById("here")?.firstElementChild;
      return {
        mounted: Boolean(root),
        tag: root?.tagName ?? null,
        named: root?.getAttribute("aria-label") ?? null,
        mains: document.querySelectorAll("main").length,
        // The host page's own look, untouched by the app inside it.
        hostFont: getComputedStyle(document.body).fontFamily.slice(0, 8),
        rootTheme: getComputedStyle(document.documentElement).getPropertyValue("--graview-accent"),
      };
    });
    b.axeEmbed = await axe(host);
    await host.close();

    /* ---- the keyboard alone, on a blank app */
    /*
     * A new product's first record, with no pointer at all: Tab to the home's
     * way in, take its offer, answer it, and the note is made.
     */
    const keys = watch(await browser.newPage({ viewport: { width: 1280, height: 800 } }));
    await keys.goto(`${base}/?fresh=1`, { waitUntil: "networkidle" });
    await ready(keys);
    await oneFace(keys);
    const tabUntil = async (find) => {
      for (let press = 0; press < 40; press += 1) {
        await keys.keyboard.press("Tab");
        await keys.waitForTimeout(80);
        if (await keys.evaluate(find)) return true;
      }
      return false;
    };
    b.keyboardReachedTheOffer = await tabUntil(() => document.activeElement?.getAttribute("data-testid") === "begin-add-note");
    await keys.keyboard.press("Enter");
    await keys.waitForTimeout(400);
    b.keyboardIsInTheAsk = await keys.evaluate(() => document.activeElement?.closest('[data-testid="begin"] form') != null);
    await keys.keyboard.type("Sharpen the shears");
    await keys.keyboard.press("Enter");
    await keys.waitForTimeout(800);
    b.theKeyboardAloneAddedIt = (await wayIn(keys)) === 0;
    await keys.close();

    /*
     * ---- the FIRST screen at phone width: an empty graph, the way in alone
     * on a page. axe had never seen it — every pass below seeds first — and
     * it had no level-one heading (W-091).
     */
    const blank = watch(await browser.newPage({ viewport: { width: 390, height: 844 } }));
    await blank.goto(`${base}/`, { waitUntil: "networkidle" });
    await oneFace(blank);
    b.axePagesEmpty = await axe(blank);
    await blank.close();

    /* ---- the same pages at phone width: the list, its form and the project's own record page */
    const phone = watch(await browser.newPage({ viewport: { width: 390, height: 844 } }));
    await phone.goto(`${base}/?remember=1`, { waitUntil: "networkidle" });
    await oneFace(phone);
    b.pagesHome = await phone.evaluate(() => document.body.textContent.includes("Notes"));
    b.pagesFitsAPhone = await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    await phone.goto(`${base}/notes?remember=1`, { waitUntil: "networkidle" });
    await oneFace(phone);
    const recordsBefore = await phone.locator('[data-testid="records"] a').count();
    // Adding one is a quiet act at the list's end; its form opens when it is pressed.
    if (!(await phone.locator('[data-testid="form-add-note"]').isVisible().catch(() => false))) await phone.click('[data-testid="act-open-add-note"]');
    await phone.fill('[data-testid="form-add-note"] input[name="label"]', "Repot the monstera");
    await phone.click('[data-testid="form-add-note"] button[type="submit"]');
    await phone.waitForTimeout(700);
    const recordsAfter = await phone.locator('[data-testid="records"] a').count();
    b.pagesRecords = [recordsBefore, recordsAfter];
    b.pagesFormApplied = recordsAfter === recordsBefore + 1;
    // The project's own record page, over the derived one.
    await phone.locator('[data-testid="records"] a').first().click();
    await phone.waitForTimeout(600);
    b.ownRecordPage = (await phone.locator('[data-testid="note-page"]').count()) === 1;
    await phone.goBack();
    await phone.waitForTimeout(400);
    b.axePagesLight = await axe(phone);
    await phone.goto(`${base}/notes?remember=1&theme=dark`, { waitUntil: "networkidle" });
    await oneFace(phone);
    b.axePagesDark = await axe(phone);

    b.errors = errors;
    await browser.close();
    browser = undefined;
    stop(vite);
    vite = undefined;
  } else {
    report.browser.skipped = "--no-browser";
  }

  /* =============================================================== pnpm */
  const viaPnpm = resolve(scratch, "field-notes-pnpm");
  run(process.execPath, [cli, "create", viaPnpm, "--name", "Field Notes", "--kind", "note", "--pm", "pnpm", "--no-install"], scratch);
  const pnpmManifest = JSON.parse(readFileSync(resolve(viaPnpm, "package.json"), "utf8"));
  writeFileSync(resolve(viaPnpm, "package.json"), `${JSON.stringify(pinToTarballs(pnpmManifest, tarballs), null, 2)}\n`);
  report.pnpm.ciUsesPnpm = readFileSync(resolve(viaPnpm, ".github/workflows/ci.yml"), "utf8").includes("pnpm/action-setup");
  run("pnpm", ["install", "--silent"], viaPnpm);
  report.pnpm.installed = true;
  run("pnpm", ["verify"], viaPnpm);
  report.pnpm.verified = true;
  report.pnpm.checkSaid = checkerSentence(run("pnpm", ["check"], viaPnpm));

  /* ============================================================== vowel */
  /*
   * "Add a item" was on the first screen of every project whose kind began
   * with a vowel — the scaffolder wrote the article as a literal. It is
   * derived from the kind's own word now, so the generated prose is read as
   * prose: every "a" in it, against the word that follows.
   */
  const vowel = resolve(scratch, "vowel-app");
  run(process.execPath, [cli, "create", vowel, "--name", "Walk", "--kind", "item", "--plural", "items", "--pm", "npm", "--no-install"], scratch);
  const vowelProse = tree(vowel)
    .filter((path) => path.startsWith("src/") || path === "README.md")
    .map((path) => readFileSync(resolve(vowel, path), "utf8"))
    .join("\n");
  report.vowel = {
    theAddActSaysAn: vowelProse.includes('title: "Add an item"'),
    theKindDescriptionSaysAn: vowelProse.includes("An item: something Walk keeps track of."),
    articlesBeforeVowels: vowelProse.match(/\ba (?=[aeiou])[a-z]+/g) ?? [],
  };

  /* =============================================================== door */
  const doorHost = resolve(scratch, "door-host");
  mkdirSync(doorHost);
  writeFileSync(
    resolve(doorHost, "package.json"),
    `${JSON.stringify(pinToTarballs({ name: "door-host", private: true, dependencies: { "create-graview": "*" } }, tarballs), null, 2)}\n`,
  );
  run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"], doorHost);
  const doorOut = run("npx", ["create-graview", "door-app", "--name", "Field Notes", "--kind", "note", "--space", "smoke", "--pm", "npm", "--no-install"], doorHost);
  report.door.said = doorOut.split("\n")[0];
  report.door.tree = tree(resolve(doorHost, "door-app"));
  report.door.sameProject =
    JSON.stringify(report.door.tree) === JSON.stringify(report.npm.tree) &&
    readFileSync(resolve(doorHost, "door-app/src/domain/app.ts"), "utf8") === readFileSync(resolve(app, "src/domain/app.ts"), "utf8");

  /* =============================================================== link */
  const linked = resolve(scratch, "linked-orders");
  // Through the CLI's own install this time — and a kind with a hyphen in it, a
  // name that starts with a digit (a street address, a year) and a gold
  // accent that shares a hue with the warning color: each once wrote a
  // project that did not build (Graview HQ feature:f-create-digit-names-and-any-accent).
  const linkOut = run(
    process.execPath,
    [cli, "create", linked, "--name", "109 Linked Orders", "--accent", "#d9b26f", "--kind", "work-order", "--plural", "work-orders", "--link", repoRoot, "--pm", "pnpm"],
    scratch,
  );
  report.linked.said = linkOut.split("\n").filter((line) => line.startsWith("graview create:"));
  const linkedManifest = JSON.parse(readFileSync(resolve(linked, "package.json"), "utf8"));
  report.linked.consumesByPath = Object.values(linkedManifest.dependencies).some((spec) => String(spec).startsWith("link:"));
  /*
   * ONE COPY OF REACT'S TYPES, THE CHECKOUT'S. The framework's .d.ts name
   * React through the checkout's @types/react; the project's code names it
   * through its own. Resolved apart, a csstype npm published today split
   * them (3.2.4 against the checkout's 3.2.3) and the project's pages failed
   * tsc. Each must land on the very directory the checkout resolves.
   */
  const realOrNull = (path) => (existsSync(path) ? realpathSync(path) : null);
  const typesShared = () =>
    Object.fromEntries(
      ["@types/react", "@types/react-dom"].map((pkg) => {
        const own = realOrNull(resolve(linked, "node_modules", pkg));
        return [pkg, { own, checkouts: realOrNull(resolve(repoRoot, "node_modules", pkg)), same: own !== null && own === realOrNull(resolve(repoRoot, "node_modules", pkg)) }];
      }),
    );
  report.linked.reactTypes = { spec: linkedManifest.devDependencies["@types/react"], resolved: typesShared() };
  report.linked.skills = existsSync(resolve(linked, ".claude/skills/graview-ship/SKILL.md")) && existsSync(resolve(linked, ".agents/skills/graview-ship/SKILL.md"));
  /*
   * WHAT AN AGENT OPENING IT COLD FINDS: AGENTS.md at the root with the loop
   * and the skills listed, a CLAUDE.md that imports it, the agent docs
   * committed — and a first commit, so the tree is clean after create and
   * after the project's own verify, which writes the docs again.
   */
  const notes = existsSync(resolve(linked, "AGENTS.md")) ? readFileSync(resolve(linked, "AGENTS.md"), "utf8") : "";
  report.linked.agents = {
    loop: notes.includes("pnpm check") && notes.includes("pnpm verify"),
    rules: notes.includes("**The graph is the interface.**") && notes.includes("**Preview before you apply.**"),
    skillsListed: notes.includes("- `graview-new-app` — ") && notes.includes("- `graview-ship` — "),
    claude: existsSync(resolve(linked, "CLAUDE.md")) && readFileSync(resolve(linked, "CLAUDE.md"), "utf8") === "@AGENTS.md\n",
  };
  const git = (...args) => {
    try {
      return run("git", args, linked).trim();
    } catch {
      return null;
    }
  };
  report.linked.git = {
    identity: Boolean(git("config", "user.name")) && Boolean(git("config", "user.email")),
    commit: git("log", "--format=%s"),
    statusAfterCreate: git("status", "--porcelain"),
    staged: git("diff", "--cached", "--name-only"),
    tracksTheAgentDocs: Boolean(git("ls-files", "docs/agents.md", "docs/llms.txt", "AGENTS.md", "CLAUDE.md", ".claude/skills/graview-new-app/SKILL.md")?.split("\n").length === 5),
  };
  run("pnpm", ["verify"], linked);
  report.linked.verified = true;
  report.linked.git.statusAfterVerify = git("status", "--porcelain");
  report.linked.checkSaid = checkerSentence(run("pnpm", ["check"], linked));
  report.linked.hyphenatedKind = readFileSync(resolve(linked, "src/domain/mutations.ts"), "utf8").includes('"add-work-order"');
  report.linked.gitInitialized = existsSync(resolve(linked, ".git/HEAD"));
  report.linked.ciChecksOutTheFramework = readFileSync(resolve(linked, ".github/workflows/ci.yml"), "utf8").includes("repository: en-dash-consulting/graview");

  /*
   * EVERY EXPORT, THROUGH THE PROJECT'S OWN DEV SERVER. The linked config
   * takes its aliases from `sourceAliases`, which reads the packages'
   * `exports`; a hand list in the scaffold used to fall behind the next
   * subpath the framework added. Here the project's own Vite, with the
   * project's own config, resolves every export of every package a product
   * depends on, and each built one must land in that package's `src`.
   */
  const probe = resolve(scratch, "resolve-every-export.mjs");
  writeFileSync(
    probe,
    `import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const [project, ...specifiers] = process.argv.slice(2);
// The project's own Vite: require.resolve finds its CommonJS entry, whose API is the default export.
const loaded = await import(pathToFileURL(createRequire(project + "/package.json").resolve("vite")).href);
const vite = loaded.createServer ? loaded : loaded.default;
const server = await vite.createServer({ root: project, logLevel: "silent", server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } });
const out = {};
for (const specifier of specifiers) out[specifier] = (await server.pluginContainer.resolveId(specifier, project + "/src/main.tsx"))?.id ?? null;
await server.close();
process.stdout.write(JSON.stringify(out));
`,
    "utf8",
  );
  const { GRAVIEW_PACKAGES } = await import(pathToFileURL(resolve(repoRoot, "packages/core/dist/scaffold/index.js")).href);
  const wanted = GRAVIEW_PACKAGES.flatMap((dir) => {
    const pkg = JSON.parse(readFileSync(resolve(repoRoot, "packages", dir, "package.json"), "utf8"));
    return Object.entries(pkg.exports ?? {})
      .filter(([subpath]) => subpath !== "./package.json")
      .map(([subpath, value]) => ({
        dir,
        specifier: subpath === "." ? pkg.name : `${pkg.name}/${subpath.slice(2)}`,
        target: typeof value === "string" ? value : (value.default ?? value.import),
      }));
  });
  const resolved = JSON.parse(run("node", [probe, linked, ...wanted.map((one) => one.specifier)], linked));
  const sourceOf = (one) => resolve(repoRoot, "packages", one.dir, "src") + "/";
  report.linked.exports = {
    count: wanted.length,
    // A built file nobody writes in src (core's document.schema.json) is only there once `pnpm build` has run; CI's legs typecheck, which writes none.
    unresolved: wanted
      .filter((one) => !resolved[one.specifier])
      .filter((one) => /\.js$/.test(one.target) || existsSync(resolve(repoRoot, "packages", one.dir, one.target)))
      .map((one) => one.specifier),
    notFromSource: wanted
      .filter((one) => /^\.\/dist\/.+\.js$/.test(one.target) && resolved[one.specifier])
      .filter((one) => !resolved[one.specifier].split("?")[0].startsWith(sourceOf(one)))
      .map((one) => `${one.specifier} -> ${resolved[one.specifier]}`),
  };

  // And the linked dev server in a browser: the aliases into the framework's
  // sources, the dedupe, and the allowed directory are what this shape adds,
  // and a headless verify exercises none of them.
  if (withBrowser) {
    const port = portFor("linked");
    await vacant(port);
    vite = await startVite(linked, port);
    browser = await launchEngine(engineName(), { headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error.message ?? error)));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto(`http://localhost:${port}/?remember=1`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => "__graviewReady" in window, null, { timeout: 30_000 });
    await page.waitForTimeout(500);
    await page.waitForSelector("[data-graview-one-place]", { timeout: 30_000 });
    await page.click('[data-testid="begin-add-work-order"]');
    await page.waitForTimeout(300);
    await page.fill('[data-testid="begin"] input[aria-label="Name"]', "Replace the pump");
    await page.click('[data-testid="begin"] form button[type="submit"]');
    await page.waitForTimeout(700);
    await page.goto(`http://localhost:${port}/work-orders?remember=1`, { waitUntil: "networkidle" });
    await page.waitForSelector("[data-graview-one-place]", { timeout: 30_000 });
    await page.waitForTimeout(500);
    report.linked.browser = {
      listedAfterAdd: await page.locator('[data-testid="records"] a').allTextContents(),
      errors,
    };
    await browser.close();
    browser = undefined;
    stop(vite);
    vite = undefined;
  }

  /*
   * AND A CSSTYPE THE CHECKOUT DOES NOT HOLD. What split them was npm
   * publishing a csstype the checkout's lockfile had not taken yet. Here the
   * project's own install is told to take a different one outright, and its
   * React types must still be the checkout's and its pages still typecheck.
   * Last, because it changes the project the claims above judged.
   */
  const drifted = JSON.parse(readFileSync(resolve(linked, "package.json"), "utf8"));
  drifted.pnpm = { ...(drifted.pnpm ?? {}), overrides: { csstype: "3.1.3" } };
  writeFileSync(resolve(linked, "package.json"), `${JSON.stringify(drifted, null, 2)}\n`);
  run("pnpm", ["install", "--silent", "--no-frozen-lockfile"], linked);
  report.linked.drift = { csstype: "3.1.3", resolved: typesShared() };
  try {
    run("pnpm", ["typecheck"], linked);
    report.linked.drift.typechecked = true;
  } catch (error) {
    report.linked.drift.typechecked = false;
    report.linked.drift.tscSaid = String(error.stdout ?? "").split("\n").filter((line) => line.includes("error TS")).slice(0, 3);
  }
  /* ================================================================ a site */
  /*
   * graview create --template site (Graview HQ
   * feature:f-site-starter-and-site-mode): from the tarballs, its own verify,
   * then its production build served as it is — the design at / to a
   * visitor, with no bar, Find, way back or trail and no theme stylesheet;
   * the desk at /desk to the owner, bar and all; one store under both, so a
   * word changed at the desk is on the public page.
   */
  const site = resolve(scratch, "harbor");
  run(process.execPath, [cli, "create", site, "--template", "site", "--space", "smoke", "--pm", "npm", "--no-install", "--no-git"], scratch);
  const siteManifest = JSON.parse(readFileSync(resolve(site, "package.json"), "utf8"));
  writeFileSync(resolve(site, "package.json"), `${JSON.stringify(pinToTarballs(siteManifest, tarballs), null, 2)}\n`);
  report.site.carriesNoThree = !Object.keys({ ...(siteManifest.dependencies ?? {}), ...(siteManifest.devDependencies ?? {}) }).includes("three");
  run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"], site);
  run("npm", ["run", "verify"], site);
  report.site.verified = true;
  report.site.checkSaid = checkerSentence(run("npm", ["run", "check"], site));
  report.site.built = existsSync(resolve(site, "build/index.html"));
  if (withBrowser) {
    const port = portFor("created-site");
    const base = `http://localhost:${port}`;
    await vacant(port);
    vite = await startPreview(site, port);
    browser = await launchEngine(engineName(), { headless: true });
    const errors = [];
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on("pageerror", (error) => errors.push(String(error.message ?? error)));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const face = async (path) => {
      await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
      await page.waitForFunction(() => "__graviewReady" in window, null, { timeout: 30_000 });
      // The design is drawn by its worker view: the page has its words once the hero's headline is there.
      await page.getByText("Homes by the water", { exact: false }).first().waitFor({ timeout: 30_000 }).catch(() => undefined);
      return page.evaluate(() => ({
        path: window.location.pathname,
        bar: document.querySelector('[data-testid="app-bar"]') !== null,
        find: document.querySelectorAll('input[type="search"]').length,
        undo: document.querySelector('[data-testid="page-undo"]') !== null,
        trail: document.querySelector('[data-testid="page-trail"]') !== null,
        themeSheets: document.adoptedStyleSheets.length,
        themed: getComputedStyle(document.documentElement).getPropertyValue("--graview-ink").trim() !== "",
        mark: document.querySelector("[data-graview-site-mark]")?.getAttribute("href") ?? null,
      }));
    };
    const drawn = (words) => page.getByText(words, { exact: false }).count();
    report.site.visitor = { ...(await face("/?remember=1")), design: (await drawn("3 Lighthouse Lane")) > 0 };
    report.site.desk = { ...(await face("/desk?remember=1")), design: (await drawn("3 Lighthouse Lane")) > 0 };
    // A record's page on the desk keeps its trail, and the owner changes the hero's headline there.
    await page.goto(`${base}/desk/copy/copy-hero?remember=1`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => "__graviewReady" in window, null, { timeout: 30_000 });
    await page.waitForSelector('[data-graview-editable][data-graview-field="heading"]', { timeout: 30_000 });
    report.site.deskRecordTrail = (await page.locator('[data-testid="page-trail"]').count()) > 0;
    await page.click('[data-graview-editable][data-graview-field="heading"]');
    await page.fill('input[data-graview-field="heading"]', "Homes by the water, changed at the desk");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    report.site.deskUndo = (await page.locator('[data-testid="page-undo"]').count()) > 0;
    // The same store, read by the public face: the visitor reads the owner's words.
    await page.goto(`${base}/?remember=1`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => "__graviewReady" in window, null, { timeout: 30_000 });
    await page.getByText("changed at the desk", { exact: false }).first().waitFor({ timeout: 30_000 }).catch(() => undefined);
    report.site.oneStore = (await drawn("Homes by the water, changed at the desk")) > 0;
    report.site.errors = errors;
    await browser.close();
    browser = undefined;
    stop(vite);
    vite = undefined;
  }
} catch (error) {
  report.error = trimmed(error);
} finally {
  if (browser) await browser.close().catch(() => {});
  stop(vite);
  if (!process.argv.includes("--keep")) rmSync(scratch, { recursive: true, force: true });
}

const b = report.browser;
const clean = (violations) => Array.isArray(violations) && violations.length === 0;
report.verdict = {
  // The profile pane opens wholly on screen and on top in a narrow embed, not off its side or cut by its box (W-119, FR-76).
  theProfileIsWholeAndOnTop: b.profileInEmbed?.pane === true && b.profileInEmbed?.inside === true && b.profileInEmbed?.onTop === true,
  theScaffoldWroteAProject: (report.npm.tree ?? []).length === 22,
  anUntitledMutationIsOneFinding: JSON.stringify(report.npm.untitled) === JSON.stringify(["mutation-untitled"]),
  itInstalledFromTheTarballsWithNpm: report.npm.installed === true && report.npm.lockfile === true,
  itsOwnVerifyPassed: report.npm.verified === true,
  theCheckerActuallySpoke: typeof report.npm.checkSaid === "string" && report.npm.checkSaid.includes("no problems found"),
  // graview create writes the address and the entry, and graview check passes on what it wrote (FR-243).
  theAddressIsWrittenAndChecks:
    report.npm.address === "@smoke/field-notes" &&
    report.npm.entry?.entry === "./dist/domain/app.js" &&
    report.npm.entry?.data === "./data" &&
    (report.npm.checkSaid ?? "").includes("no problems found") &&
    (report.npm.describedWithAddress ?? "").startsWith(`Field Notes (${report.npm.address})`),
  anEdgeToAnUndeclaredKindFailsTsc: report.npm.brokenSchemaTypechecked === false,
  theDeclarationLoadsOutsideABundler: report.npm.docsWritten === true && report.npm.docsNameTheActs === true,
  theSkillsLandedForBothAssistants: report.npm.skills === true,
  itBuiltASite: report.npm.built === true,
  ...(withBrowser
    ? {
        // The app's own address is one face: the page over the city, the control at the foot, no switch to a Scene.
        theFirstScreenIsTheHomeOnTheOneFace:
          b.onTheOneFace?.face === true &&
          JSON.stringify(b.onTheOneFace?.levels) === JSON.stringify(["Page", "Nearby", "Map"]) &&
          b.onTheOneFace?.switchToAScene === false &&
          b.onTheOneFace?.path === "/",
        theBrandIsTheProductsName: b.wordmarkSaysTheName === true,
        theSeatPlantsStarterDataFromTheDeclaration: b.theSeatIsOnTheBar === true && b.seatOffered === "Add some starter data" && b.seatPlantedSomething === true && (b.seatLog ?? []).length > 0,
        theStudioIsInThePersonsMenuAndWritesIntoTheCheckout: b.studioInTheMenu === true && b.studioOpened === true && b.studioWroteTheField === true,
        theHomesWayInOffersTheFirstNote: (b.wayInOffers ?? "").includes("Add a note"),
        theAskNamesItsFieldInWords: b.asksInWords?.name === "Name",
        theDerivedFormAddsIt: b.theFormAddedIt === true,
        theControlAtTheFootRisesToTheMapAndBack: b.theMap?.city === true && (b.theMap?.districts ?? 0) >= 1 && b.backOnThePage === "true",
        freshIsTheWayBackToEmpty: b.freshIsEmptyAgain === true,
        // A quarter of the card is a pane lapping its margin; most of it is
        // the pane sitting on the thing you came to act on.
        noAskBoxCoversWhatYouAreActingOn:
          b.narrow?.askBox === false &&
          b.narrow?.inItsBox === true,
        theProjectMountsItselfOnSomebodyElsesPage:
          b.embed?.mounted === true &&
          b.embed?.tag === "SECTION" &&
          typeof b.embed?.named === "string" &&
          b.embed?.mains === 1 &&
          b.embed?.hostFont?.startsWith("Georgia") === true &&
          b.embed?.rootTheme === "" &&
          clean(b.axeEmbed),
        theKeyboardAloneMakesTheFirstRecord:
          b.keyboardReachedTheOffer === true &&
          b.keyboardIsInTheAsk === true &&
          b.theKeyboardAloneAddedIt === true,
        anEditSurvivesAReload: b.survivedAReload === true && b.offersStartFresh === true,
        thePagesFitAPhoneAndTheirFormApplies: b.pagesHome === true && b.pagesFitsAPhone === true && b.pagesFormApplied === true,
        theProjectsOwnPageReplacesTheDerivedOne: b.ownRecordPage === true,
        axeFindsNothingInEitherScheme: clean(b.axeEmptyLight) && clean(b.axeAfterDark) && clean(b.axePagesLight) && clean(b.axePagesDark) && clean(b.axePagesEmpty),
        nothingErroredInTheBrowser: Array.isArray(b.errors) && b.errors.length === 0,
      }
    : {}),
  theSameProjectVerifiesUnderPnpm: report.pnpm.verified === true && (report.pnpm.checkSaid ?? "").includes("no problems found") && report.pnpm.ciUsesPnpm === true,
  npmCreateGraviewMakesTheSameProject: report.door.sameProject === true,
  aVowelKindIsSpokenWithAn:
    report.vowel?.theAddActSaysAn === true &&
    report.vowel?.theKindDescriptionSaysAn === true &&
    (report.vowel?.articlesBeforeVowels ?? ["unrun"]).length === 0,
  aLinkedProjectInstallsSkillsAndVerifies:
    report.linked.verified === true && report.linked.skills === true && (report.linked.checkSaid ?? "").includes("no problems found"),
  aHyphenatedKindWorksEndToEnd: report.linked.hyphenatedKind === true && report.linked.verified === true,
  anAgentOpeningItColdFindsAgentsMdWithTheLoopAndTheSkills:
    report.linked.agents?.loop === true && report.linked.agents?.rules === true && report.linked.agents?.skillsListed === true && report.linked.agents?.claude === true,
  // A first commit with everything in it, clean after create and after verify — or, with no git identity, everything staged.
  createMakesTheFirstCommit: report.linked.git?.identity
    ? report.linked.git?.commit === "109 Linked Orders, on Graview" && report.linked.git?.statusAfterCreate === "" && report.linked.git?.statusAfterVerify === "" && report.linked.git?.tracksTheAgentDocs === true
    : report.linked.git?.commit === null && (report.linked.git?.staged ?? "").includes("AGENTS.md") && report.linked.said.some((line) => line.includes("user.name")),
  aLinkedProjectIsARepositoryWhoseCiCanBuildTheFramework:
    report.linked.gitInitialized === true && report.linked.ciChecksOutTheFramework === true,
  // Its @types/react and @types/react-dom are the checkout's own directories, and stay so with another csstype forced on its install.
  aLinkedProjectSharesTheCheckoutsReactTypes:
    Object.values(report.linked.reactTypes?.resolved ?? {}).length === 2 &&
    Object.values(report.linked.reactTypes.resolved).every((one) => one.same === true) &&
    Object.values(report.linked.drift?.resolved ?? {}).length === 2 &&
    Object.values(report.linked.drift.resolved).every((one) => one.same === true) &&
    report.linked.drift?.typechecked === true,
  aLinkedProjectsDevServerResolvesEveryExportFromSource:
    (report.linked.exports?.count ?? 0) > 0 && report.linked.exports?.unresolved?.length === 0 && report.linked.exports?.notFromSource?.length === 0,
  // graview create --template site: installs from the tarballs, verifies and checks clean, carries no three.js.
  aSiteFromTheStarterBuildsAndChecks: report.site.verified === true && report.site.built === true && report.site.carriesNoThree === true && (report.site.checkSaid ?? "").includes("0 error(s), 0 warning(s)"),
  ...(withBrowser
    ? {
        // Built and served: the design at / and the desk at /desk.
        aSiteServesItsDesignAtTheRootAndTheDeskAtDesk: report.site.visitor?.design === true && report.site.visitor?.path === "/" && report.site.desk?.design === true && report.site.desk?.path === "/desk",
        // A visitor is drawn no bar, Find, way back or trail and no theme stylesheet, and the one corner mark to the desk.
        aSiteVisitorSeesNoBarFindUndoOrTrailAndNoTheme:
          report.site.visitor?.bar === false && report.site.visitor?.find === 0 && report.site.visitor?.undo === false && report.site.visitor?.trail === false && report.site.visitor?.themeSheets === 0 && report.site.visitor?.themed === false && report.site.visitor?.mark === "/desk",
        // The owner at the desk keeps the bar, Find, the theme, a record's trail and the way back after a change.
        aSiteMemberKeepsTheirBarFindThemeTrailAndUndo:
          report.site.desk?.bar === true && report.site.desk?.find > 0 && report.site.desk?.themed === true && report.site.desk?.mark === null && report.site.deskRecordTrail === true && report.site.deskUndo === true,
        // One store under both faces, in the one browser the scaffold previews in: a word changed at the desk is on the public page.
        aSiteIsOneStoreUnderBothFaces: report.site.oneStore === true,
        nothingErroredOnTheSite: Array.isArray(report.site.errors) && report.site.errors.length === 0,
        theLinkedDevServerRunsInABrowser:
          report.linked.browser?.errors?.length === 0 && (report.linked.browser?.listedAfterAdd ?? []).some((name) => name.includes("Replace the pump")),
      }
    : {}),
};
report.passed = Object.values(report.verdict).every(Boolean) && !report.error;

mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
writeFileSync(resolve(repoRoot, "docs/create.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify(report.verdict, null, 2)}\n`);
/*
 * WHAT AXE FOUND, said where CI shows it. The verdict above is a yes or a
 * no, and docs/create.json stays on the runner: on a Version PR, axe failed
 * once and passed on the re-run, and nothing said which rule it was.
 */
const axeSaid = Object.fromEntries(Object.entries(b ?? {}).filter(([key, violations]) => key.startsWith("axe") && !clean(violations)));
if (Object.keys(axeSaid).length > 0) process.stdout.write(`\naxe found, by pass:\n${JSON.stringify(axeSaid, null, 2)}\n`);
if (report.error) process.stdout.write(`\n${report.error}\n`);
process.exit(report.passed ? 0 : 1);
