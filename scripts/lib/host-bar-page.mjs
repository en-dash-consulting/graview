/**
 * A HOST'S OWN PAGES WEARING THE APP'S BAR (Graview HQ
 * feature:f-host-pages-wear-the-bar): a service's list of workspaces at `/`,
 * and its Graverse page at `/graverse` (`?bar` for the bar, without it the
 * page as it is), neither with an app or a store. `verify-chrome-quiet`
 * holds the first to what it holds an app's bar to, and `verify-graverse`
 * the second; one reading (`readHostBar`) serves both.
 */
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { graviewSources } from "./graview-sources.mjs";
import { at, portFor } from "./ports.mjs";
import { vacant } from "./serve.mjs";

export const HOST_TABS = ["Apps", "Graverse", "Members", "Usage"];
/** A bar's height, as an app's: 48px at most. */
export const BAR_TALL = 48;

const MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 21 20H3Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/></svg>';
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>Acme workspaces</title>
<style>:root{color-scheme:light dark}html,body{margin:0;height:100%}body{font:16px/1.5 system-ui,sans-serif;background:light-dark(#fff,#0f1115);color:light-dark(#1b1d22,#e9ebf0)}#bar{min-height:48px}.own{max-width:760px;margin:0 auto;padding:28px 20px}.own h2{font-size:22px;margin:0 0 12px}.own li{margin:0 0 10px}</style></head><body><div id="root"></div><script type="module" src="/entry.js"></script></body></html>`;

const ENTRY = `
  import { mountHostBar } from "@graview/embed/host-bar";
  import { mountGraverse } from "@graview/graverse";
  const here = new URL(location.href);
  const graverse = here.pathname === "/graverse";
  window.__asked = [];
  const placeName = graverse ? "Graverse" : "Workspaces";
  const options = {
    name: placeName,
    mark: ${JSON.stringify(MARK)},
    home: "/",
    tabs: ${JSON.stringify(HOST_TABS)}.map((label) => ({ label, href: label === "Apps" ? "/" : "/" + label.toLowerCase() + (label === "Graverse" ? "?bar" : ""), current: label === (graverse ? "Graverse" : "Apps") })),
    ...(graverse ? { scheme: "dark" } : { search: { label: "Search your apps", onSearch: (words) => window.__asked.push(words) } }),
    menu: {
      person: "Ada Lovelace",
      mark: { icon: ${JSON.stringify(MARK)}, label: placeName + " and Acme" },
      notifications: { href: "/notifications", unread: 3 },
      host: { label: "Acme", items: [{ label: "Account settings", href: "/settings" }, { label: "Sign out", onSelect: () => window.__asked.push("sign out") }] },
    },
  };
  const root = document.getElementById("root");
  if (graverse) {
    const app = (name, space, notes) => ({ app: { address: "@" + space + "/" + name.toLowerCase(), name, url: "/@" + space + "/" + name.toLowerCase() + "/", space }, state: "ready", host: { kind: "local", checkouts: [] }, facts: { seen: ["note"], counts: { note: notes }, changedByKind: {}, unlinked: 0, store: "live" } });
    const apps = [app("Roster", "club", 12), app("Fixtures", "club", 8), app("Kitchen", "home", 5)];
    const none = async () => ({ refused: "not here" });
    const client = {
      describe: async () => ({ apps, spaces: [{ space: "club", apps: 2 }, { space: "home", apps: 1 }], overlap: [], starts: [], noFactsYet: [], slow: [], said: "" }),
      cloud: none, look: none, apps: async () => ({ apps: [] }), add: none, remove: none, use: none, call: none,
      async *find() { yield { type: "done", answer: { groups: [], said: "" } }; },
      async *scan() {},
    };
    window.__page = mountGraverse(root, { client, manage: false, kept: false, person: { name: "Ada Lovelace" }, ...(here.searchParams.has("bar") ? { bar: (slot) => mountHostBar(slot, options) } : {}) });
    await window.__page.ready;
  } else {
    root.innerHTML = '<div id="bar"></div><main class="own"><h2>Your apps</h2><ul><li><a href="/a/roster">Roster</a></li><li><a href="/a/kitchen">Kitchen</a></li></ul></main>';
    window.__bar = mountHostBar(document.getElementById("bar"), options);
  }
  window.__hostReady = true;
`;

/** The host, served on its `ports.mjs` port from the workspace's sources. */
export async function serveHostBar(repoRoot) {
  const esbuild = createRequire(join(repoRoot, "packages/embed/package.json"))("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-host-bar-"));
  await esbuild.build({ stdin: { contents: ENTRY, resolveDir: resolve(repoRoot, "packages/embed"), loader: "js" }, bundle: true, splitting: true, format: "esm", platform: "browser", target: "es2022", outdir: out, entryNames: "entry", define: { "process.env.NODE_ENV": '"production"' }, jsx: "automatic", plugins: [graviewSources(repoRoot)], logLevel: "silent" });
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0]);
    if (!path.endsWith(".js")) return response.writeHead(200, { "content-type": "text/html" }).end(PAGE);
    const file = join(out, path.slice(1));
    if (!file.startsWith(out) || !existsSync(file)) return response.writeHead(404).end();
    response.writeHead(200, { "content-type": "text/javascript" }).end(readFileSync(file));
  });
  await vacant(portFor("host-bar-host"));
  await new Promise((ready) => server.listen(portFor("host-bar-host"), ready));
  return { base: at("host-bar-host"), stop: () => (server.close(), rmSync(out, { recursive: true, force: true })) };
}

/** Opens one of the host's pages and waits for what it draws. */
export async function openHostPage(context, host, path, errors) {
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${path}: ${error.message}`));
  await page.goto(`${host.base}${path}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__hostReady === true, null, { timeout: 30_000 });
  if (!path.startsWith("/graverse") || path.includes("bar")) await page.waitForSelector('[data-testid="app-bar"] [data-testid="app-menu-open"]', { timeout: 30_000 });
  await page.waitForTimeout(400);
  return page;
}

/**
 * What the bar draws, at rest and with its menu open: its height, the name,
 * the tabs standing or the one control that holds them, each control's size,
 * whether a press at its middle reaches it, whether it stands over another
 * or over the page's own words, and the menu's rows.
 */
export async function readHostBar(page) {
  const rest = await page.evaluate(() => {
    const bar = document.querySelector('[data-testid="app-bar"]');
    const shown = (one) => one.getClientRects().length > 0 && getComputedStyle(one).visibility !== "hidden" && !one.closest("[aria-hidden=true], [inert]");
    const named = (one) => one.getAttribute("aria-label") ?? one.textContent.trim();
    const controls = [...bar.querySelectorAll("a, button, input")].filter(shown).filter((one) => one.getBoundingClientRect().width > 1);
    const boxes = controls.map((one) => ({ one, box: one.getBoundingClientRect() }));
    const apart = (a, b) => a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
    const barBox = bar.getBoundingClientRect();
    // The page's own words and controls, which the bar covers none of.
    const own = [...document.querySelectorAll("main :is(h2, a), .gv-crumbs, .gv-index :is(input, a), .gv-top")].filter(shown).map((one) => one.getBoundingClientRect()).filter((box) => box.width > 0 && box.bottom > 0);
    return {
      height: Math.round(barBox.height * 10) / 10,
      top: Math.round(barBox.top),
      across: Math.round(barBox.width) === document.documentElement.clientWidth,
      overflows: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      heading: [...document.querySelectorAll("h1")].map((one) => one.textContent.trim()),
      // The place's name whole, on a phone's pill as on a desk.
      nameWhole: [bar.querySelector('[data-testid="app-name"]')].every((one) => one && one.scrollWidth <= one.clientWidth + 1),
      mark: Boolean(bar.querySelector(".graview-bar-app svg, .graview-bar-app img")),
      controls: boxes.map(({ one, box }) => {
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return { name: named(one), width: Math.round(box.width), height: Math.round(box.height), pressed: Boolean(hit && one.contains(hit)), over: boxes.filter((other) => other.one !== one && !one.contains(other.one) && !other.one.contains(one) && !apart(box, other.box)).map((other) => named(other.one)) };
      }),
      covers: own.filter((box) => !apart(barBox, box)).length,
      current: bar.querySelector('[aria-current="page"]')?.textContent.trim() ?? null,
      indicator: bar.querySelector('[data-testid="app-menu-open"]').getAttribute("aria-label"),
      badged: bar.querySelector(".graview-one-menu-opener")?.hasAttribute("data-unread") ?? false,
      // Where the badge is drawn about the indicator's middle: right of it and below it, whole inside the control (feature:f-indicator-is-the-logos-plane).
      badgeAt: (() => {
        const opener = bar.querySelector(".graview-one-menu-opener");
        const at = opener && getComputedStyle(opener, "::after");
        if (!at || at.content === "none") return null;
        const [left, top, wide, tall] = [at.left, at.top, at.width, at.height].map(parseFloat);
        return { right: Math.round(left + wide / 2 - opener.clientWidth / 2), below: Math.round(top + tall / 2 - opener.clientHeight / 2), inside: left + wide <= opener.clientWidth && top + tall <= opener.clientHeight };
      })(),
    };
  });
  await page.click('[data-testid="app-menu-open"]');
  await page.waitForSelector('[data-testid="app-menu-item"]', { timeout: 10_000 });
  const menu = await page.evaluate(() => {
    const pane = document.querySelector('[data-testid="app-menu"]');
    const box = pane.getBoundingClientRect();
    return {
      rows: [...pane.querySelectorAll('[data-testid="app-menu-item"], [data-testid="app-menu-notifications"]')].map((one) => one.getAttribute("aria-label") ?? one.textContent.trim()),
      notices: pane.querySelectorAll('[data-testid="app-menu-notifications"]').length,
      whole: box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight,
    };
  });
  return { ...rest, menu };
}

/** The bar is an app's: one row as tall as an app's, a tool's size to every control, each pressed where it stands and covering nothing, its person's menu whole with one Notifications row. */
export const wearsTheBar = (seen, name) =>
  seen.height <= BAR_TALL &&
  seen.height >= 40 &&
  seen.top === 0 &&
  seen.across &&
  !seen.overflows &&
  seen.heading.length === 1 &&
  seen.heading[0] === name &&
  seen.mark &&
  seen.nameWhole &&
  seen.covers === 0 &&
  seen.controls.length >= 3 &&
  seen.controls.every((one) => one.height >= 28 && one.width >= 28 && one.pressed && one.over.length === 0) &&
  seen.indicator === `Ada Lovelace — menu, 3 unread notifications: ${name} and Acme` &&
  seen.badged &&
  seen.badgeAt !== null &&
  seen.badgeAt.right > 0 &&
  seen.badgeAt.below > 0 &&
  seen.badgeAt.inside &&
  seen.menu.whole &&
  seen.menu.notices === 1 &&
  ["Account settings", "Sign out", "Notifications, 3 unread"].every((row) => seen.menu.rows.includes(row));

/** The bar's search as a person asks it: `/` from the page, words, Enter; Escape empties the box, then gives the keyboard back; and the menu's Search reaches the same box. */
export async function askTheHostsSearch(page) {
  const inTheBox = () => page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "host-search");
  await page.keyboard.press("/");
  const reached = await inTheBox();
  await page.keyboard.type("kitchen");
  await page.keyboard.press("Enter");
  const asked = await page.evaluate(() => window.__asked);
  await page.keyboard.press("Escape");
  const emptied = await page.evaluate(() => document.querySelector('[data-testid="host-search"]').value === "");
  await page.keyboard.press("Escape");
  const left = !(await inTheBox());
  await page.click('[data-testid="app-menu-open"]');
  await page.click('[data-testid="app-menu-search-open"]');
  await page.waitForFunction(() => document.activeElement?.getAttribute("data-testid") === "host-search", null, { timeout: 5_000 }).catch(() => undefined);
  const fromTheMenu = await inTheBox();
  return { reached, asked, emptied, left, fromTheMenu, ok: reached && asked.join() === "kitchen" && emptied && left && fromTheMenu };
}
