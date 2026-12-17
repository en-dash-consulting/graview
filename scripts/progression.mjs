#!/usr/bin/env node
/**
 * The garden, grown a chapter at a time — photographed.
 *
 * `apps/seedbed/src/domain/chapters.ts` is the progression the docs and the
 * marketing page teach from: one example, seven chapters, each a real
 * declaration with the seed it has earned. This opens every chapter in a
 * browser at the stop it names, in both schemes, and writes what it saw —
 * the check's verdict, what Standing says, what the districts say — so a
 * page built from these pictures cannot drift from the framework.
 *
 *   node scripts/progression.mjs [--engine=chromium|webkit|firefox] [--keep-vite]
 *
 * Writes docs/progression/NN-slug-{light,dark}.png and docs/progression.json.
 */
import { pressInTheMenu } from "./lib/bar.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { serving } from "./lib/serve.mjs";
import { portFor } from "./lib/ports.mjs";
import { openActivity } from "./lib/bar.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..");
const out = resolve(repoRoot, "docs/progression");
mkdirSync(out, { recursive: true });
const port = portFor("seedbed");

// The chapters themselves, from the compiled app: the same objects the page opens.
const { CHAPTERS } = await import(pathToFileURL(resolve(repoRoot, "apps/seedbed/dist/domain/chapters.js")).href);
const { checkApp } = await import(pathToFileURL(resolve(repoRoot, "packages/core/dist/check.js")).href);
const { aggregateId } = await import(pathToFileURL(resolve(repoRoot, "packages/layout/dist/index.js")).href);

/**
 * The app this harness drives — borrowed if a dev server is already holding
 * the port, started and owned otherwise. See `lib/serve.mjs`: spawning a
 * second vite blindly meant every harness died with "vite did not start"
 * whenever anyone had the app open.
 */
function startVite() {
  // Seedbed, on the port the chapters are photographed at. This started Things
  // on Things' port for two weeks, and passed only where a Seedbed dev server
  // already held Seedbed's — which is every laptop, and never CI.
  return serving("seedbed", port, repoRoot);
}

/*
 * WHAT A CHAPTER ASKED OF THE NETWORK, BY ADDRESS. A request that failed
 * was a console line, "Failed to load resource:
 * net::ERR_INTERNET_DISCONNECTED", which says the network was missing and
 * not what wanted it; the request's own failure names the address. Every
 * request off this machine is kept too, so a chapter that needs the
 * network says so whether or not the network was there.
 */
/*
 * Each error is kept as it was said, with what said it — the page's own
 * exception, a console error and where in the source it was logged, a
 * request that failed — and the page it was said on, so a chapter that
 * fails `everyChapterRenderedWithoutErrors` on CI says which error, not how
 * many.
 */
function listen(page, entry) {
  const on = () => new URL(page.url(), "http://localhost").pathname.split("/").pop() || page.url();
  page.on("pageerror", (error) => entry.errors.push(`page error on ${on()}: ${String(error.stack ?? error.message ?? error).split("\n").slice(0, 3).join(" | ")}`));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    // Said again, with its address, by the request's own failure below.
    if (/^Failed to load resource: net::/.test(message.text())) return;
    const { url, lineNumber } = message.location();
    entry.errors.push(`console error on ${on()}: ${message.text()}${url ? ` (at ${url}:${lineNumber + 1})` : ""}`);
  });
  page.on("requestfailed", (request) => entry.errors.push(`request failed on ${on()}: ${request.failure()?.errorText ?? "failed"}: ${request.url()}`));
  page.on("request", (request) => {
    const { protocol, hostname } = new URL(request.url());
    if (/^https?:$/.test(protocol) && hostname !== "localhost" && hostname !== "127.0.0.1" && !entry.offTheMachine.includes(request.url())) entry.offTheMachine.push(request.url());
  });
}

const report = { at: new Date().toISOString(), engine: engineName(), chapters: [], recipes: [] };
const RECIPES = JSON.parse(readFileSync(resolve(repoRoot, "docs/site/recipes/recipes.json"), "utf8")).recipes;
const CLI = resolve(repoRoot, "packages/graview/dist/cli.js");
let vite;
let browser;
try {
  vite = await startVite();
  browser = await launchEngine(engineName(), { headless: true });
  for (const chapter of CHAPTERS) {
    const check = checkApp(chapter.app);
    const entry = {
      n: chapter.n,
      slug: chapter.slug,
      title: chapter.title,
      claim: chapter.claim,
      adds: chapter.adds,
      kinds: [...chapter.app.schema.kinds],
      mutations: (chapter.app.mutations ?? []).map((m) => m.name),
      invariants: (chapter.app.invariants ?? []).map((i) => i.name),
      check: { ok: check.ok, errors: check.errors, warnings: check.warnings, findings: check.findings.map((f) => f.code) },
      pictures: {},
      errors: [],
      offTheMachine: [],
    };
    // A fresh context per chapter: what one chapter remembered must not leak into the next.
    // Twice the pixels: the page shows these in a column two-thirds this
    // wide, and text photographed at 1x and shown at 0.6x is not text.
    const context = await browser.newContext({ viewport: { width: 1280, height: 680 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    listen(page, entry);
    for (const scheme of ["light", "dark"]) {
      if (chapter.face === "pages") {
        // A page on the one face, at phone width: the whole page, as a phone shows it.
        const phone = await context.newPage();
        // A phone for the derived face; a desk for a design that earns one.
        await phone.setViewportSize(chapter.wide ? { width: 1280, height: 800 } : { width: 390, height: 844 });
        listen(phone, entry);
        await phone.goto(`http://localhost:${port}${chapter.path}?chapter=${chapter.n}&theme=${scheme}`, { waitUntil: "networkidle" });
        await phone.waitForTimeout(900);
        const file = `${String(chapter.n).padStart(2, "0")}-${chapter.slug}-${scheme}.png`;
        await phone.screenshot({ path: resolve(out, file), fullPage: true });
        entry.pictures[scheme] = `docs/progression/${file}`;
        const height = await phone.evaluate(() => document.documentElement.scrollHeight);
        entry.picture = chapter.wide
          ? { width: 1280, height: Math.min(height, 1400) }
          : { width: 390, height: Math.min(height, 1400), phone: true };
        if (scheme === "light") {
          entry.saw = await phone.evaluate(() => ({
            standing: null,
            districts: [],
            page: document.querySelector("main")?.textContent?.trim().replace(/\s+/g, " ").slice(0, 240) ?? null,
            custom: document.querySelector('[data-testid="plot-page"]') !== null,
            design: document.querySelector('[data-testid="seedbed-design"]') !== null && document.querySelector('[data-testid="garden-map"]') !== null,
            fitsAPhone: document.documentElement.scrollWidth <= window.innerWidth + 1,
          }));
        }
        await phone.close();
        continue;
      }
      const remember = chapter.remembers ? "&remember=1" : "";
      // A stop may name an aggregate by kind; the id is the layout's to mint.
      const stop = chapter.stop.replace(/agg:([a-z-]+)/g, (_, kind) => aggregateId(kind));
      // The garden's root is the one face; these pictures are of the Scene's own city, kept at /scene/.
      await page.goto(`http://localhost:${port}/scene/?chapter=${chapter.n}&theme=${scheme}${remember}${stop}`, { waitUntil: "networkidle" });
      await page.waitForFunction(() => "__seedbedReady" in window, null, { timeout: 30_000 });
      await page.waitForTimeout(900);
      if (chapter.drive === "activity") {
        if (chapter.seat && scheme === "light" && chapter.seed.nodes.length === 0) {
          // The seat plants the starter garden: the picture is what it did.
          await openActivity(page);
          await page.waitForTimeout(300);
          await page.click('[data-testid="agent-starter"]');
          await page.waitForTimeout(2200);
        } else {
          await openActivity(page);
          await page.waitForTimeout(400);
        }
      }
      if (chapter.drive === "select-plot") {
        await page.click('[data-graview-view="kind:plot"]');
        await page.waitForTimeout(500);
        /*
         * Its acts are the context menu's: the scene's selection draws no
         * strip beside the picture (the seat floats at the foot), so what
         * this seat may and may not do is read where it is said — in the
         * menu a right-click on the district opens, refusals with their reasons.
         */
        await page.click('[data-graview-view="kind:plot"]', { button: "right" });
        await page.waitForTimeout(500);
      }
      if (chapter.drive === "standing") {
        // Notifications is an item of the one menu, opened from the mark (Graview HQ feature:f-one-menu-as-drawn).
        await pressInTheMenu(page, '[data-testid="inbox-button"]');
        // The problems' rows are fetched when first reached for (FR-131), so wait for a row rather than a fixed time.
        await page.waitForFunction(() => document.querySelector('[data-testid="problems"] li'), null, { timeout: 10_000 }).catch(() => {});
        await page.waitForTimeout(200);
      }
      /*
       * The picture is the part that matters, not the whole window. A city
       * with one district is mostly ground, and a full frame shrunk into a
       * column makes every label a smudge. So: the union of what is drawn —
       * views, the inspector, a popover — with room around it, and the bar
       * across the top so Standing and the trail stay in the picture.
       */
      const clip = await page.evaluate(() => {
        const rects = [...document.querySelectorAll('[data-graview-view], [data-testid="inspector-strip"], [data-testid="quick-ask"], [data-testid="activity"], [data-testid="problems"], [data-testid="context-menu"]')]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0 && r.height > 0);
        if (rects.length === 0) return null;
        const pad = 28;
        const left = Math.max(0, Math.min(...rects.map((r) => r.left)) - pad);
        const right = Math.min(innerWidth, Math.max(...rects.map((r) => r.right)) + pad);
        const top = Math.max(0, Math.min(...rects.map((r) => r.top)) - pad);
        const bottom = Math.min(innerHeight, Math.max(...rects.map((r) => r.bottom)) + pad);
        // At least a readable width, centered on what is drawn. The bar is not
        // in the picture: the caption quotes what Standing said.
        const minW = 640;
        const width = Math.max(minW, right - left);
        const x = Math.max(0, Math.min(innerWidth - width, (left + right) / 2 - width / 2));
        return { x, y: top, width: Math.min(width, innerWidth - x), height: Math.max(240, bottom - top) };
      });
      const file = `${String(chapter.n).padStart(2, "0")}-${chapter.slug}-${scheme}.png`;
      await page.screenshot({ path: resolve(out, file), ...(clip ? { clip } : {}) });
      entry.pictures[scheme] = `docs/progression/${file}`;
      if (clip) entry.picture = { width: Math.round(clip.width), height: Math.round(clip.height) };
      if (scheme === "light") {
        entry.saw = await page.evaluate(() => ({
          // The standing is a dot and a number; what it says is its name.
          // The dot says all is well; while a rule is broken, the bell does.
          standing: document.querySelector('[data-testid="standing"], [data-testid="inbox-button"][data-count]:not([data-count="0"])')?.getAttribute("aria-label") ?? null,
          districts: [...document.querySelectorAll('[data-graview-view^="kind:"]')].map((el) => el.textContent?.trim().replace(/\s+/g, " ") ?? ""),
          trail: ((at, most) => {
            // What a reader sees, not the styles a part brings along: a <style> in the plane is text too.
            const el = document.querySelector(at);
            if (!el) return null;
            const copy = el.cloneNode(true);
            copy.querySelectorAll("style, script").forEach((one) => one.remove());
            return (copy.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, most);
          })("header", 160),
          withheld: document.querySelector('[data-testid="withheld"]')?.textContent?.trim() ?? null,
          activity: [...document.querySelectorAll('[data-testid="diff-log"] li')].map((li) => li.textContent?.trim().replace(/\s+/g, " ") ?? "").slice(0, 6),
          remembered: document.querySelector('[data-testid="remembered"]')?.textContent?.trim() ?? null,
          problems: document.querySelector('[data-testid="problems"]')?.textContent?.trim().replace(/\s+/g, " ").slice(0, 300) ?? null,
          wordmark: document.querySelector('[data-testid="app-name"]')?.textContent?.trim() ?? null,
          focused: ((at, most) => {
            // What a reader sees, not the styles a part brings along: a <style> in the plane is text too.
            const el = document.querySelector(at);
            if (!el) return null;
            const copy = el.cloneNode(true);
            copy.querySelectorAll("style, script").forEach((one) => one.remove());
            return (copy.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, most);
          })('[data-graview-plane="0"]', 400),
        }));
        /*
         * WHAT THE SEAT MAY DO, asked somewhere it could do something.
         *
         * The picture above is taken wherever the chapter stands, and for
         * the policy chapters that is a district whose creating act this
         * seat may legitimately not take — so "something was withheld" was
         * true whether or not the seat was reaching the interface at all.
         * It was not: the chapter's principal went to the store and the
         * routed face and never to the scene, so the strip derived what
         * ANONYMOUS may do, which under a policy is nothing. Asked on a
         * MEMBER, after the picture is safely taken.
         */
        if (chapter.principal) {
          // The district's menu, opened for the picture above, is put away first: this asks of a member.
          if (chapter.drive === "select-plot") {
            await page.keyboard.press("Escape");
            await page.waitForTimeout(300);
          }
          // Up, and only up: the control is a toggle, and a chapter that already
          // opens at altitude was being taken DOWN, to a ground with nothing on it.
          const up = await page.evaluate(() => document.querySelector('[data-testid="overview"]')?.getAttribute("aria-pressed") === "true");
          if (!up) await page.click('[data-testid="overview"]').catch(() => {});
          await page.waitForTimeout(700);
          // A city with every district shut draws no members to press: open one.
          const pickable = () =>
            page.evaluate(() => [...document.querySelectorAll("[data-graview-stage] [data-graview-pick]")].some((el) => !el.closest("[inert]")));
          if (!(await pickable())) {
            await page.click('[data-testid^="open-"]').catch(() => {});
            await page.waitForTimeout(700);
          }
          // A member DRAWN IN THE SCENE, and one a person can press: a chapter that
          // opened the activity rail has chips there too (a log entry, not a thing),
          // and a lens drawn small as a picture is inert.
          // Or, where a picture stands beside the map, a record in it; or, where opening a district lists its records there, the first of them.
          const memberOf = async () =>
            (
              await page.evaluateHandle(() =>
                [...document.querySelectorAll("[data-graview-stage] [data-graview-pick]")].find((el) => !el.closest("[inert]")) ??
                document.querySelector('[data-testid="lens-panel"] [data-graview-pick]') ??
                document.querySelector('[data-testid="district-panel"] [data-graview-record]'),
              )
            ).asElement();
          /*
           * Its acts: the menu a right-click opens on it. Found again if the
           * scene drew it anew between finding and pressing — a member that
           * left the page is not a failed chapter, and the run goes on.
           */
          for (let attempt = 0; attempt < 3; attempt += 1) {
            const member = await memberOf();
            if (!member) break;
            try {
              await member.click({ button: "right", timeout: 5000 });
              await page.waitForTimeout(600);
              break;
            } catch {
              await page.waitForTimeout(400);
            }
          }
          entry.seatSees = await page.evaluate(() => ({
            offered: [...document.querySelectorAll('[data-testid="context-menu"] [data-testid="affordances"] [data-affordance]')].map(
              (button) => button.textContent?.trim() ?? "",
            ),
            withheld: document.querySelector('[data-testid="withheld"]')?.textContent?.trim() ?? "",
          }));
        }
      }
    }
    await context.close();
    report.chapters.push(entry);
    process.stdout.write(`${entry.n} ${entry.slug}: check ${check.ok ? "ok" : "FAILED"} · ${entry.saw?.standing ?? ""} · ${entry.errors.length} console errors\n`);
    for (const error of entry.errors) process.stdout.write(`  ${error}\n`);
  }

  /*
   * THE RECIPES, checked the way the chapters are. A recipe is the prompt on
   * graview.dev with another task, and the declaration document and seed an
   * agent made of it (docs/site/recipes/<slug>/). CI does not run an agent;
   * it holds what that run produced: `graview check --document` on the
   * committed declaration, and the recipe's own docs page opened in a real
   * browser, where the app has to mount from the site's bundle, draw its
   * districts and say what its rules found.
   */
  for (const recipe of RECIPES) {
    const file = resolve(repoRoot, "docs/site/recipes", recipe.slug, "app.json");
    const entry = { slug: recipe.slug, check: { ok: false, said: "" }, pictures: {}, errors: [], offTheMachine: [] };
    try {
      entry.check = { ok: true, said: execFileSync(process.execPath, [CLI, "check", "--document", file], { cwd: repoRoot, encoding: "utf8" }).trim() };
      entry.check.ok = !entry.check.said.split("\n").some((line) => line.startsWith("!"));
    } catch (error) {
      entry.check = { ok: false, said: `${error.stdout ?? ""}${error.stderr ?? ""}`.trim() };
    }
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
    for (const scheme of ["light", "dark"]) {
      const page = await context.newPage();
      await page.emulateMedia({ colorScheme: scheme });
      listen(page, entry);
      await page.goto(pathToFileURL(resolve(repoRoot, "docs/site/docs/recipes", `${recipe.slug}.html`)).href, { waitUntil: "load" });
      const frame = page.locator(`[data-graview-recipe="${recipe.slug}"]`);
      await frame.scrollIntoViewIfNeeded();
      await page.waitForFunction((slug) => document.querySelector(`[data-graview-recipe="${slug}"] [data-graview-view^="kind:"]`) !== null, recipe.slug, { timeout: 30_000 }).catch(() => {});
      await page.waitForTimeout(900);
      const file = `recipe-${recipe.slug}-${scheme}.png`;
      await frame.screenshot({ path: resolve(out, file) }).catch(() => {});
      entry.pictures[scheme] = `docs/progression/${file}`;
      if (scheme === "light") {
        entry.saw = await page.evaluate((slug) => {
          const host = document.querySelector(`[data-graview-recipe="${slug}"]`);
          return {
            mounted: host?.querySelector("[data-graview-embed]") !== null,
            districts: [...(host?.querySelectorAll('[data-graview-view^="kind:"]') ?? [])].map((el) => el.textContent?.trim().replace(/\s+/g, " ") ?? ""),
            standing: host?.querySelector('[data-testid="standing"], [data-testid="inbox-button"][data-count]:not([data-count="0"])')?.getAttribute("aria-label") ?? null,
          };
        }, recipe.slug);
      }
      await page.close();
    }
    await context.close();
    report.recipes.push(entry);
    process.stdout.write(`recipe ${recipe.slug}: check ${entry.check.ok ? "ok" : "FAILED"} · ${entry.saw?.standing ?? ""} · ${entry.saw?.districts.length ?? 0} districts · ${entry.errors.length} console errors\n`);
    for (const error of entry.errors) process.stdout.write(`  ${error}\n`);
  }
} catch (error) {
  report.error = String(error?.stack ?? error).slice(0, 4000);
  process.stdout.write(`${report.error}\n`);
} finally {
  if (browser) await browser.close().catch(() => {});
  if (vite && !process.argv.includes("--keep-vite")) { vite.stop(); }
}
report.verdict = {
  /* The recipes: each committed declaration passes the checker, and each mounts on its page with its rules' word on it. */
  everyRecipeChecksClean: report.recipes.length === RECIPES.length && RECIPES.length >= 3 && report.recipes.every((r) => r.check.ok),
  everyRecipeRunsOnItsPage: report.recipes.length === RECIPES.length && report.recipes.every((r) => r.saw?.mounted && r.saw.districts.length > 0 && r.errors.length === 0 && r.offTheMachine.length === 0),
  everyRecipeSaysWhatItsRulesFound: report.recipes.length === RECIPES.length && report.recipes.every((r) => /broken/.test(r.saw?.standing ?? "")),
  everyChapterChecksClean: report.chapters.length === CHAPTERS.length && report.chapters.every((c) => c.check.ok),
  everyChapterRenderedWithoutErrors: report.chapters.every((c) => c.errors.length === 0 && c.pictures.light && c.pictures.dark),
  // The chapters are photographed from this checkout: nothing they draw is fetched from anywhere else.
  noChapterAsksTheNetwork: report.chapters.length > 0 && report.chapters.every((c) => c.offTheMachine.length === 0),
  theRuleFiresInChapterThree: /1 rule broken/.test(report.chapters[2]?.saw?.standing ?? "") && /Nobody tends Plot 2/.test(report.chapters[2]?.saw?.problems ?? ""),
  theHorizonShowsInChapterFour: (report.chapters[3]?.saw?.districts ?? []).some((d) => /past/.test(d)),
  theSeatPlantedInChapterFive: (report.chapters[4]?.saw?.activity ?? []).length > 0,
  itRemembersInChapterSix: /Remembered/.test(report.chapters[5]?.saw?.remembered ?? ""),
  aGardenerIsRefusedInChapterSeven: (report.chapters[6]?.saw?.withheld ?? "") !== "",
  /*
   * AND REFUSED FOR A REASON THAT IS NOT THEIR OWN ROLE.
   *
   * The chapter's seat reached the store and the routed face and not the
   * scene, so from here on the strip derived what an ANONYMOUS reader may
   * do — nothing, under a policy. The chapter claiming "the actions strip
   * narrows, so a gardener never sees a button that would fail" published a
   * picture of a gardener refused everything, one line reading "Not
   * permitted: tend — one of coordinator, gardener can" to a gardener. The
   * check above passes on that: any withheld text at all satisfies it.
   * This one reads the roles the refusal names and asks whether the seat
   * already holds one.
   */
  theSeatIsNeverRefusedByItsOwnRole: report.chapters
    .map((chapter, at) => ({ chapter, roles: new Set(CHAPTERS[at]?.principal?.roles ?? []) }))
    // Where the SCENE is what the chapter shows: a pages chapter has no
    // strip to ask, and says its half of this on its own surfaces.
    .filter(({ chapter, roles }) => roles.size > 0 && chapter.seatSees !== undefined)
    .every(({ chapter, roles }) => {
      const said = chapter.seatSees?.withheld ?? "";
      // Roles are said in words since W-143 — "— a coordinator or a gardener can." — so read them back as words.
      const named = [...said.matchAll(/—\s*([^—]*?)\s+can\./g)].flatMap((match) =>
        match[1].split(/,\s*|\s+or\s+/).map((role) => role.trim().replace(/^(?:an?|one of)\s+/, "")),
      );
      const spoken = new Set([...roles].map((role) => role.replace(/[-_]+/g, " ").toLowerCase()));
      // Something it MAY do, and nothing refused for a role it already holds.
      return (chapter.seatSees?.offered.length ?? 0) > 0 && !named.some((role) => spoken.has(role));
    }) && report.chapters[6]?.seatSees !== undefined,
  theBrandArrivesInChapterEight: report.chapters[6]?.saw?.wordmark === "Graview" && report.chapters[7]?.saw?.wordmark === "Seedbed",
  eachPlotHasAPageOfItsOwnInChapterNine: report.chapters[8]?.saw?.custom === true && report.chapters[8]?.saw?.fitsAPhone === true && /looked after by|nobody looks after/.test(report.chapters[8]?.saw?.page ?? ""),
  theLensShowsWhoTendsWhatInChapterTen: /June/.test(report.chapters[9]?.saw?.focused ?? "") && /Plot 2/.test(report.chapters[9]?.saw?.focused ?? ""),
  theBoardShowsTheEmptyBedInChapterEleven: /nothing sown/i.test(report.chapters[10]?.saw?.focused ?? "") && /Beans/.test(report.chapters[10]?.saw?.focused ?? ""),
  theMigrationIsInTheLogInChapterTwelve: (report.chapters[11]?.saw?.activity ?? []).some((line) => /agreement|migration/i.test(line)),
  theInstallationIsDrawnForTheKeeperInChapterFourteen: (report.chapters[13]?.saw?.districts ?? []).some((d) => /People/.test(d)) && (report.chapters[13]?.saw?.districts ?? []).some((d) => /Invitations/.test(d)),
  theDeclarationIsAGraphInChapterFifteen: (report.chapters[14]?.saw?.districts ?? []).some((d) => /^kinds/i.test(d)) && (report.chapters[14]?.saw?.districts ?? []).some((d) => /^acts/i.test(d)) && report.chapters[14]?.check?.ok === true,
  theGardenWearsItsOwnFaceInChapterThirteen: report.chapters[12]?.saw?.design === true && report.chapters[12]?.saw?.fitsAPhone === true && /Every plot has someone|waits? for a caretaker/.test(report.chapters[12]?.saw?.page ?? ""),
};
/*
 * WHY A CLAIM ABOUT ERRORS FAILED: each chapter or recipe that broke it,
 * with the errors it heard and the pictures it is missing, in the verdict
 * and in the log — CI keeps the log, not docs/progression.json.
 */
const unclean = (entries, name) =>
  entries
    .filter((one) => one.errors.length > 0 || !one.pictures.light || !one.pictures.dark || (name === "recipe" && one.offTheMachine.length > 0))
    .map((one) => ({
      [name]: one.n !== undefined ? `${one.n} ${one.slug}` : one.slug,
      errors: one.errors,
      ...(!one.pictures.light || !one.pictures.dark ? { missingPictures: ["light", "dark"].filter((scheme) => !one.pictures[scheme]) } : {}),
      ...(name === "recipe" && one.offTheMachine.length > 0 ? { offTheMachine: one.offTheMachine } : {}),
    }));
report.why = {
  ...(report.verdict.everyChapterRenderedWithoutErrors ? {} : { everyChapterRenderedWithoutErrors: unclean(report.chapters, "chapter") }),
  ...(report.verdict.everyRecipeRunsOnItsPage ? {} : { everyRecipeRunsOnItsPage: unclean(report.recipes, "recipe") }),
};
report.passed = Object.values(report.verdict).every(Boolean) && !report.error;
writeFileSync(resolve(repoRoot, "docs/progression.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report.verdict, null, 2)}\n`);
for (const [claim, entries] of Object.entries(report.why)) {
  process.stdout.write(`\n${claim} is false:\n`);
  for (const one of entries) {
    process.stdout.write(`  ${one.chapter ? `chapter ${one.chapter}` : `recipe ${one.recipe}`}${one.missingPictures ? ` (no ${one.missingPictures.join(" or ")} picture)` : ""}\n`);
    for (const error of one.errors) process.stdout.write(`    ${error}\n`);
    for (const address of one.offTheMachine ?? []) process.stdout.write(`    asked the network: ${address}\n`);
  }
}
process.exit(report.passed ? 0 : 1);
