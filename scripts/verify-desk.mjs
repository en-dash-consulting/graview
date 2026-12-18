#!/usr/bin/env node
/**
 * THE FRONT DOOR, WALKED.
 *
 * The desk surveyed two demos against eleven capabilities read from their
 * declarations — the three lens starters, an entity-bound lens, rules as
 * nodes, field roles, an edge to any kind, a mutation for any kind,
 * repairs, a kind with no custom view and a persistence adapter, the last
 * two true by assertion. That is the framework of six months ago. It said
 * nothing about the routed face, places, seats and policy, the agent seat,
 * the installation and profiles, brand and kit, remembering and
 * migrations, the embed, the checker, modules, the horizon or the studio —
 * which is what a person opening the launcher for the first time needs to
 * be shown.
 *
 * So: the list is the platform's, in the order a person meets it, and every
 * entry NAMES WHERE IT IS SHOWN. This walks that: it opens each capability's
 * stop in its demo and asks the demo whether it is there.
 *
 *   node scripts/verify-desk.mjs [--engine=chromium|webkit|firefox]
 */
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { serving, vacant } from "./lib/serve.mjs";
import { at, movedIn, portFor } from "./lib/ports.mjs";
import { settled } from "./lib/settled.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
const report = { at: new Date().toISOString(), engine: ENGINE, checks: {} };

const { APPS, CAPABILITIES } = await import(
  pathToFileURL(resolve(repoRoot, "apps/launcher/dist/domain/survey.js")).href
);
const READY = { todo: "__todoReady", rota: "__rotaReady", seedbed: "__seedbedReady" };

/*
 * AND THE STORE SERVER, because one capability's stop is the roster opened
 * from a folder on a server — "data in a folder you can open" cannot be
 * shown by a stop that has nothing to open.
 */
await vacant(portFor("served"));
const store = spawn(
  "node",
  [
    "packages/graview/dist/cli.js",
    "serve",
    "apps/rota/dist/domain/app.js",
    "--data",
    "apps/rota/data",
    "--seed",
    "apps/rota/src/data/example.json",
    "--port",
    String(portFor("served")),
    // The roster opened against it is the rota dev server's page: another origin, named.
    "--allow-origin",
    at("rota"),
  ],
  { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"], detached: true },
);
/*
 * The run's key, from the address the store server printed. The desk's own
 * stop names the server and not the key, which only the terminal knows: a
 * person hands the rota page the printed address, and so does this walk.
 */
const storeKey = await new Promise((ready, fail) => {
  const timer = setTimeout(() => fail(new Error("the store server did not start")), 30_000);
  let said = "";
  store.stdout.on("data", (chunk) => {
    said += String(chunk);
    const key = /[?&]graview_key=([\w-]+)/.exec(said)?.[1];
    if (said.includes(at("served")) && key) {
      clearTimeout(timer);
      ready(key);
    }
  });
  store.on("exit", (code) => {
    clearTimeout(timer);
    fail(new Error(`the store server exited with ${code}`));
  });
});

/*
 * THE PERSON'S MENU, OPENED AS A PERSON OPENS IT: the one opener a person
 * sees (the pages face draws another for a phone's pill, put away at this
 * width), pressed once the page has settled; then the menu itself, its
 * dialog no longer hidden. A press that does not open it is not swallowed:
 * what stopped it is said, with what held the keyboard and what stood open.
 */
async function openThePersonsMenu(on) {
  const opener = on.locator('[data-testid="app-menu-open"]').locator("visible=true").first();
  const menu = on.locator('[data-testid="app-menu"][role="dialog"]').locator("visible=true").first();
  const shown = await opener.waitFor({ state: "visible", timeout: 40_000 }).then(() => true, () => false);
  if (!shown) return { opened: false, menu, why: "no menu opener was shown" };
  await settled(on, { most: 5_000 });
  const refused = await opener.click({ timeout: 8000 }).then(() => null, (error) => String(error).split("\n")[0]);
  if (refused) return { opened: false, menu, why: `the opener refused the press: ${refused}` };
  if (await menu.waitFor({ state: "visible", timeout: 10_000 }).then(() => true, () => false)) return { opened: true, menu, why: null };
  const state = await on.evaluate(() => ({
    expanded: [...document.querySelectorAll('[data-testid="app-menu-open"]')].map((one) => one.getAttribute("aria-expanded")),
    panes: [...document.querySelectorAll('[data-testid="app-menu"]')].map((one) => (one.hidden ? "hidden" : "drawn")),
    keyboard: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName ?? null,
    standingOpen: [...document.querySelectorAll('[role="dialog"]:not([hidden]), [data-graview-overlay]:not([hidden])')]
      .filter((one) => one.getClientRects().length > 0)
      .map((one) => one.getAttribute("data-testid") ?? one.getAttribute("aria-label") ?? one.tagName),
  })).catch((error) => ({ unread: String(error).split("\n")[0] }));
  return { opened: false, menu, why: `the press did not open the menu: ${JSON.stringify(state)}` };
}

const desk = await serving("launcher", portFor("launcher"), repoRoot);
const demos = Object.fromEntries(
  await Promise.all(
    APPS.map(async (entry) => [entry.id, await serving(entry.id, portFor(entry.id), repoRoot)]),
  ),
);
let browser;

try {
  browser = await launchEngine(ENGINE, { headless: !process.argv.includes("--headed") });
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  /* ----------------------- the list is the platform's, in onboarding order */
  await page.goto(`${at("launcher")}/?theme=light`, { waitUntil: "load" });
  // The desk is its own one face: its home, every example with the way into it.
  await page.waitForSelector('[data-testid="desk-home"] [data-testid^="launch-"]', { timeout: 40_000 });
  await page.waitForTimeout(1200);
  const listed = CAPABILITIES.map((one) => one.id);
  const wanted = [
    "cap-rules-as-nodes",
    "cap-repairs",
    "cap-horizon",
    "cap-calendar",
    "cap-routed-face",
    "cap-own-design",
    "cap-policy",
    "cap-installation",
    "cap-profile",
    "cap-brand",
    "cap-kit",
    "cap-embed",
    "cap-migration",
    "cap-server-persistence",
    "cap-intelligence",
    "cap-modules",
    "cap-studio",
  ];
  report.checks.theListIsThePlatforms = {
    listed: listed.length,
    missing: wanted.filter((id) => !listed.includes(id)),
    // Declare it → look at it → lenses → the routed face → who may do what
    // → brand and embed → remember and ship → the agent and the studio.
    order: listed.slice(0, 5),
    ok: wanted.every((id) => listed.includes(id)) && listed[0] === "cap-rules-as-nodes",
  };

  /* ---------------------------- every capability names where it is shown */
  const homeless = CAPABILITIES.filter((one) => !one.shownIn || !one.stop);
  const unknown = CAPABILITIES.filter((one) => one.shownIn && !APPS.some((entry) => entry.id === one.shownIn));
  report.checks.everyCapabilityNamesWhereItIsShown = {
    homeless: homeless.map((one) => one.id),
    unknown: unknown.map((one) => one.id),
    ok: homeless.length === 0 && unknown.length === 0,
  };

  /* -------------------------------- and pressing one opens the demo there */
  /*
   * The stop is the address the APP understands, so the demo is asked
   * whether it arrived rather than the desk being asked whether it sent.
   * A stop that no longer names anything is the failure worth catching:
   * a front door whose handles come off in your hand.
   */
  const walked = {};
  for (const capability of CAPABILITIES) {
    const entry = APPS.find((one) => one.id === capability.shownIn);
    if (!entry) continue;
    const stop = capability.stop.startsWith("/") || capability.stop.startsWith("?")
      ? capability.stop
      : `/${capability.stop}`;
    const url = `${at(entry.id)}${movedIn(stop)}`.replace(
      `server=${at("served")}`,
      `server=${encodeURIComponent(`${at("served")}/?graview_key=${storeKey}`)}`,
    );
    try {
      await page.goto(url, { waitUntil: "load" });
      if (!stop.startsWith("/embed")) {
        await page.waitForFunction((flag) => flag in window, READY[entry.id], { timeout: 40_000 });
      }
      await page.waitForTimeout(700);
      walked[capability.id] = await page.evaluate(() => {
        const mark = document.querySelector('main [data-testid="relation"][data-relation="covered-by"] [data-testid="relation-mark"] path');
        return {
          // Something was drawn, and nothing went wrong on the way.
          drew:
            document.querySelectorAll("[data-graview-view], [data-graview-embed], main, [data-testid=records]")
              .length > 0,
          title: document.title.slice(0, 40),
          // Where it landed, and what it shows there: a board, a relation as the kit draws it.
          path: location.pathname,
          board: document.querySelector('main [data-graview-primitive="board"]') !== null,
          slots: document.querySelectorAll('main [data-graview-primitive="board"] [data-graview-slot]').length,
          coveredBy: mark ? getComputedStyle(mark).stroke : null,
        };
      });
    } catch (error) {
      walked[capability.id] = { drew: false, why: String(error).slice(0, 120) };
    }
  }
  const broken = Object.entries(walked).filter(([, seen]) => !seen.drew);

  /*
   * THE STOP AS A PERSON PRESSES IT: the desk names the store server and
   * not its key, which only the terminal that started it holds. Rota says
   * so and asks for the printed address, and opens the roster from it.
   */
  const served = CAPABILITIES.find((one) => one.id === "cap-server-persistence");
  const asked = {};
  try {
    await page.goto(`${at("rota")}${movedIn(served.stop)}`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="server-address"] input', { timeout: 30_000 });
    asked.said = (await page.textContent('[role="alert"]'))?.slice(0, 160) ?? null;
    asked.focused = await page.evaluate(() => document.activeElement?.id ?? null);
    asked.keyShown = (await page.content()).includes(storeKey);
    await page.fill('[data-testid="server-address"] input', `${at("served")}/?graview_key=${storeKey}`);
    await page.click('[data-testid="server-address"] button');
    await page.waitForFunction(() => "__rotaReady" in window, null, { timeout: 40_000 });
    asked.opened = true;
  } catch (error) {
    asked.why = String(error).slice(0, 200);
  }
  report.checks.theServedStopAsksForTheAddressServePrinted = {
    ...asked,
    note: served.note,
    ok: asked.opened === true && /printed/.test(asked.said ?? "") && asked.focused === "server-address" && asked.keyShown === false && /pnpm serve:rota/.test(served.note ?? ""),
  };
  /*
   * THE KIT AND THE BOARD OPEN WHAT THEY NAME, NOT THE MAP (Roadmap
   * f-discography-albums-dark-contrast): on the one face the overview is the
   * Map, and both stops had become it. The board's opens the garden's board
   * with its three plots; the kit's opens the roster's connections, with
   * covered-by drawn in the kit's own color (#2f7a63).
   */
  {
    const board = walked["cap-board"] ?? {};
    const kit = walked["cap-kit"] ?? {};
    report.checks.theKitAndBoardStopsOpenARelationAndABoard = {
      board: { path: board.path ?? null, board: board.board ?? false, slots: board.slots ?? 0 },
      kit: { path: kit.path ?? null, coveredBy: kit.coveredBy ?? null },
      ok: board.path === "/places/what-grows-where" && board.board === true && board.slots === 3 && kit.path === "/map" && kit.coveredBy === "rgb(47, 122, 99)",
    };
  }
  report.checks.pressingACapabilityOpensTheDemoThere = {
    walked: Object.keys(walked).length,
    broken: broken.map(([id, seen]) => `${id}: ${seen.why ?? "drew nothing"}`),
    ok: broken.length === 0,
  };

  /*
   * The desk's bell, on its one face's bar (Roadmap f-inbox-needs-you-first):
   * once anything has happened, a bell a fingertip wide and a mark in its
   * box, not a bare count beside it.
   */
  {
    const bellPage = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    await bellPage.goto(`${at("launcher")}/?theme=light&app=todo`, { waitUntil: "load" });
    await bellPage.waitForTimeout(800);
    // Opened and put away: a change the desk's own log holds, so the bell has something to say.
    await bellPage.locator('[data-testid="switch-home"]').first().click({ timeout: 8000 }).catch(() => {});
    await bellPage.waitForSelector('[data-testid="inbox-button"]', { state: "attached", timeout: 8000 }).catch(() => {});
    // The bell is Notifications in the one menu (Graview HQ feature:f-one-menu-as-drawn): measured with the menu open.
    const opened = await openThePersonsMenu(bellPage);
    await bellPage.waitForSelector('[data-testid="app-menu"] [data-testid="inbox-button"]', { timeout: 8000 }).catch(() => {});
    const bell = await bellPage.evaluate(() => {
      const button = document.querySelector('[data-testid="app-menu"] [data-testid="inbox-button"]');
      if (!button) return null;
      const style = getComputedStyle(button);
      const box = button.getBoundingClientRect();
      return { position: style.position, width: Math.round(box.width), height: Math.round(box.height), styled: [...document.querySelectorAll("style")].some((one) => /\.graview-bar-badge\{position:absolute/.test(one.textContent ?? "")) };
    });
    await bellPage.close();
    report.checks.theDeskDrawsTheBellWithItsOwnLook = { bell, ...(opened.why ? { why: opened.why } : {}), ok: bell !== null && bell.position === "relative" && bell.width >= 24 && bell.height >= 24 && bell.styled };
  }

  /*
   * PRESSED BY KEYBOARD, THE KEYBOARD GOES WITH IT (f-launcher-keeps-the-keyboard).
   * The launch button is on the desk's home, and the home goes when the app
   * comes, so the keyboard was left on <body>. It lands on the opened app's
   * own region now, and on the desk's again on the way back — and is still
   * there once the app has settled, not only for a frame — for every demo.
   */
  {
    const keyPage = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const where = () =>
      keyPage.evaluate(() => {
        const active = document.activeElement;
        if (!active || active === document.body || active === document.documentElement) return { nowhere: true };
        return { nowhere: false, tag: active.tagName.toLowerCase(), inMain: active.closest("main") !== null, inRoot: document.getElementById("root")?.contains(active) ?? false, outline: getComputedStyle(active).outlineStyle };
      });
    const kept = {};
    // Every demo the desk opens, each from the desk by keyboard, and back by keyboard.
    for (const entry of APPS) {
      const one = (kept[entry.id] = {});
      try {
        await keyPage.goto(`${at("launcher")}/?theme=light`, { waitUntil: "load" });
        await keyPage.waitForSelector(`[data-testid="launch-${entry.id}"]`, { timeout: 40_000 });
        await keyPage.focus(`[data-testid="launch-${entry.id}"]`);
        await keyPage.keyboard.press("Enter");
        // Mounted in place, a demo sets no flag of its own: it has drawn once the desk's "Opening…" is gone and its main is on screen.
        await keyPage.waitForFunction(() => !document.querySelector('[data-testid="opening"]') && document.querySelector("#root main") !== null, null, { timeout: 40_000 });
        await keyPage.waitForTimeout(2500);
        one.opened = await where();
        await keyPage.focus('[data-testid="switcher"]');
        await keyPage.keyboard.press("Enter");
        await keyPage.waitForSelector('[data-testid="switch-home"]', { timeout: 8000 });
        await keyPage.focus('[data-testid="switch-home"]');
        await keyPage.keyboard.press("Enter");
        await keyPage.waitForSelector(`[data-testid="launch-${entry.id}"]`, { timeout: 20_000 });
        await keyPage.waitForTimeout(2500);
        one.home = await where();
      } catch (error) {
        one.why = String(error).slice(0, 200);
      }
    }
    await keyPage.close();
    report.checks.openingAnAppByKeyboardKeepsTheKeyboardOnIt = {
      kept,
      ok: APPS.every(({ id }) => {
        const one = kept[id];
        // On the opened app's own region, and on the desk's again, with no ring drawn round the whole of it.
        return one?.opened?.nowhere === false && one.opened.inMain && one.opened.inRoot && one.home?.nowhere === false && one.home.inMain && one.home.tag === "main" && one.home.outline === "none";
      }),
    };
  }

  /* ---------------------- a capability no demo shows is a problem, with a repair */
  const { createLauncherStore } = await import(
    pathToFileURL(resolve(repoRoot, "apps/launcher/dist/domain/app.js")).href
  );
  const store = createLauncherStore();
  const unearned = store
    .violations()
    .filter((one) => one.invariant === "every-capability-is-earned");
  report.checks.aCapabilityNobodyShowsIsAProblem = {
    open: unearned.map((one) => one.message),
    repairs: unearned.flatMap((one) => one.repairs.map((repair) => repair.mutation)),
    // Either everything is earned, or the ones that are not say so and name
    // the act that would settle it. Both are correct; silence is not.
    ok: unearned.every((one) => one.repairs.length > 0),
  };

  /* ------------------------------- every demo it ships is listed, with a way in */
  report.checks.everyDemoIsListedWithItsCommand = {
    apps: APPS.map((entry) => `${entry.label} :${entry.port} (${entry.command})`),
    ok: APPS.length === 3 && APPS.every((entry) => entry.command && entry.port),
  };

  /* ------------------------- every example wears Graview's icon in its tab */
  /*
   * The tab is the one place an example stands among a person's other
   * tabs, and it was a blank page: no icon, and a title that did not say
   * whose example it was. Each page links the micro mark — an SVG that
   * turns white in a dark scheme, an ICO and a touch icon — and each link
   * is asked for, so a link to nothing is caught as well as no link.
   */
  const tabs = {};
  for (const id of ["launcher", ...APPS.map((entry) => entry.id)]) {
    await page.goto(`${at(id)}/`, { waitUntil: "load" });
    const head = await page.evaluate(() => ({
      title: document.title,
      icons: [...document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')].map((link) => ({
        rel: link.getAttribute("rel"),
        type: link.getAttribute("type"),
        href: link.href,
      })),
    }));
    const fetched = [];
    for (const icon of head.icons) {
      const answer = await page.request.get(icon.href);
      const type = answer.headers()["content-type"] ?? "";
      fetched.push({ href: new URL(icon.href).pathname, status: answer.status(), image: /^image\//.test(type) || /icon/.test(type) });
    }
    tabs[id] = {
      title: head.title,
      svg: head.icons.some((icon) => icon.rel === "icon" && icon.type === "image/svg+xml"),
      ico: head.icons.some((icon) => icon.rel === "icon" && icon.href.endsWith(".ico")),
      touch: head.icons.some((icon) => icon.rel === "apple-touch-icon"),
      fetched,
    };
  }
  report.checks.everyExampleWearsGraviewsIconInItsTab = {
    tabs,
    ok: Object.entries(tabs).every(
      ([id, tab]) =>
        tab.svg &&
        tab.ico &&
        tab.touch &&
        tab.fetched.every((one) => one.status === 200 && one.image) &&
        (id === "launcher" ? /Graview/.test(tab.title) : / — a Graview example$/.test(tab.title)),
    ),
  };

  /* -------------- and signs itself quietly, in the person's menu, not the bar */
  /*
   * The kit's rule: an app leads with its own name and mark; a Graview
   * signature, where there is one, is secondary. So the bar says "Rota",
   * and "Built with Graview" is one line at the foot of the person's menu,
   * a link named "Graview" to graview.dev — on the scene and on the pages.
   */
  const signed = {};
  for (const [face, path] of [["scene", "/scene/?theme=light"], ["pages", "/?theme=light"]]) {
    await page.goto(`${at("rota")}${path}`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="app-menu-open"]', { timeout: 40_000 });
    const before = await page.evaluate(() => ({
      barName: document.querySelector('[data-testid="app-bar"] [data-testid="app-name"]')?.textContent?.trim() ?? null,
      barSaysGraview: /Graview/.test(document.querySelector('[data-testid="app-bar"] [data-testid="app-name"]')?.textContent ?? ""),
      shown: [...document.querySelectorAll('[data-testid="graview-signature"]')].some((one) => one.getClientRects().length > 0),
    }));
    const menu = await openThePersonsMenu(page);
    const line = menu.menu.locator('[data-testid="graview-signature"]').locator("visible=true");
    const signature = menu.opened ? await line.waitFor({ state: "visible", timeout: 10_000 }).then(() => true, () => false) : false;
    const link = line.getByRole("link", { name: "Graview", exact: true });
    signed[face] = {
      ...before,
      line: signature ? (await line.innerText()).replace(/\s+/g, " ").trim() : null,
      named: signature && (await link.count()) === 1,
      href: signature && (await link.count()) === 1 ? await link.getAttribute("href") : null,
      // Where it read nothing, why: no opener shown, the press refused, the menu not opened, or no signature in it.
      ...(menu.why
        ? { why: menu.why }
        : signature
          ? {}
          : { why: `the menu opened without a signature line in it: ${await menu.menu.innerText().then((words) => JSON.stringify(words.replace(/\s+/g, " ").trim().slice(0, 200)), () => "its words unread")}` }),
    };
    if (menu.opened) await page.keyboard.press("Escape");
  }
  report.checks.theExamplesSignThemselvesQuietlyInThePersonsMenu = {
    signed,
    ok: Object.values(signed).every(
      (one) => one.barName !== null && !one.barSaysGraview && !one.shown && one.line === "Built with Graview" && one.named && one.href === "https://graview.dev",
    ),
  };

  report.pageErrors = errors;
  report.passed = Object.values(report.checks).every((check) => check.ok) && errors.length === 0;
} catch (error) {
  report.error = String(error).slice(0, 1200);
  report.passed = false;
} finally {
  await browser?.close();
  desk.stop();
  for (const served of Object.values(demos)) served.stop();
  try {
    process.kill(-store.pid, "SIGTERM");
  } catch {
    store.kill("SIGTERM");
  }
}

writeFileSync(resolve(repoRoot, "docs/desk.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report.checks, null, 1)}\n\nwrote docs/desk.json\n`);
process.exit(report.passed ? 0 : 1);
