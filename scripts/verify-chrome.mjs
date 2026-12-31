#!/usr/bin/env node
/**
 * THE EMBED'S CHROME, AS ONE FAMILY (FR-72, FR-75 – FR-78).
 *
 * Graview Cloud's staging found it: on a hosted app the profile menu opened
 * UNDER the seat's rail and could not be read. Each surface had picked its
 * own `z-index` in one stacking context. This drives every popover in the
 * framework's registry (`POPOVERS` in `@graview/react`) — not a list kept
 * here — on the embed's Graview and pages faces and on the whole-page
 * Shell, at a desk's width and a phone's, and asks the
 * browser what is actually under the middle of each pane and under its
 * last row.
 *
 * The embed is mounted the way a host mounts it: a page of the host's own
 * (a header, the app, a footer), built with esbuild from the workspace's
 * sources, serving the todo app's declaration and seed.
 *
 * And since that is the same app twice: the whole-page Shell and the embed
 * wear ONE bar on the scene — the same parts under the same test ids, one
 * row of at most 48 px at a desk and on a phone, in both schemes — and what
 * either face says to a person says a day as the glance does and a choice
 * as it is declared, never "2026-08-28" or "tue".
 *
 * And what the app's own actor did and suggests is said on the todo
 * example's bar: with `tidy=1` a test actor ("Graview, tidying",
 * `automated`) makes two links it is sure of and suggests one it is not, so
 * Activity folds its run into one digest row that opens to each change with
 * its lineage, and the Suggested tray beside it holds the third until a
 * person declines it — which the actor is refused next time. With
 * `reader=1` the page is a seat that may see the suggestion and may not
 * make it, whose Accept is a vote (f-suggestion-votes); with `vote=1` a
 * reader's vote is already cast when the keeper opens the tray; with
 * `signedOut=1` the reader is the host's one shared signed-out seat, with
 * the host's way in (f-votes-shared-seat); with `proposer=1` the reader
 * is Pat, a helper the policy lets propose a rename and not make one
 * (f-proposals-for-review).
 *
 *   node scripts/verify-chrome.mjs [--engine=chromium|webkit|firefox] [--quick]
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { engineName, launchEngine } from "./lib/engine.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";
import { serving, vacant } from "./lib/serve.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { unfold } from "./lib/menu-more.mjs";
import { openAppMenu, openProblems, pressInTheMenu } from "./lib/bar.mjs";
import { settled } from "./lib/settled.mjs";
import { indicatorShape, isTheTileAlone } from "./lib/person-indicator.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE = engineName();
const QUICK = process.argv.includes("--quick");
const { POPOVERS } = await import(resolve(repoRoot, "packages/react/dist/popover.js"));

const report = { at: new Date().toISOString(), engine: ENGINE, checks: {} };
const SIZES = QUICK ? [{ width: 1440, height: 900 }] : [{ width: 1440, height: 900 }, { width: 390, height: 844 }];

/** The host's page: its own header and footer around the element the embed owns, its one link a full-size target as a host's own page would make it. */
const HOST_PAGE = (title) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>body{margin:0;font:16px/1.4 Georgia,serif;background:#faf8f2;color:#222}header,footer{padding:8px 16px}header a{display:inline-block;min-height:24px;line-height:24px}#app{position:relative;height:calc(100vh - 80px)}</style></head>
<body><header><a href="/apps">Your apps</a></header><main><h1 style="position:absolute;left:-9999px">${title}</h1><div id="app"></div></main><footer>Hosted elsewhere</footer>
<script type="module" src="/entry.js"></script></body></html>`;

/** Builds the host's page: the embed over the todo app, as a product's bundler would. */
async function buildHost() {
  const require = createRequire(import.meta.url);
  const esbuild = require("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-chrome-host-"));
  const todo = resolve(repoRoot, "apps/todo/src/index.ts");
  const seed = resolve(repoRoot, "apps/todo/src/data/example.json");
  await esbuild.build({
    stdin: {
      contents: `
        import { mount } from "@graview/embed";
        import { capabilities, memoryViews } from "@graview/core";
        // The page holds its whole store and may seat the host's shared signed-out seat in it: what only a server serves a seat through loads here.
        import "@graview/core/serving";
        import { acceptSuggestion, declined, stoppedKind, suggest, suggestions, voteSuggestion } from "@graview/core/tidying";
        import { todoApp } from ${JSON.stringify(todo)};
        import seed from ${JSON.stringify(seed)};
        const asked = new URLSearchParams(location.search);
        const options = {
          // The routed face and its scene, which this harness holds: an embed draws the one face unless told otherwise.
          sceneUnderPages: false,
          app: todoApp,
          seed,
          face: asked.get("face") ?? "graview",
          principal: { kind: "human", id: "user-nora", roles: ["keeper"] },
          /*
           * A reader who may see a suggestion and may not make the change, when the page asks (f-suggestion-votes): the list's grant to
           * everybody dropped from the policy, and a seat with no role — a visitor by link, as a host would seat one.
           */
          ...(asked.get("reader") ? { app: { ...todoApp, policy: { ...todoApp.policy, grants: todoApp.policy.grants.filter((grant) => grant.roles !== "*") } }, principal: { kind: "human", id: "user-vis", name: "Vis", roles: [] } } : {}),
          /*
           * The host's one shared signed-out seat, when the page asks (f-votes-shared-seat): every stranger served as one "anonymous",
           * marked shared, and the host's way in — what the tray offers in place of a vote the store would refuse.
           */
          ...(asked.get("signedOut")
            ? {
                app: { ...todoApp, policy: { ...todoApp.policy, grants: todoApp.policy.grants.filter((grant) => grant.roles !== "*") } },
                principal: { kind: "human", id: "anonymous", roles: [], shared: true },
                signIn: { label: "Sign in to make changes", run: () => { window.__signedIn = (window.__signedIn ?? 0) + 1; } },
              }
            : {}),
          /*
           * A helper who may propose a rename and may not make one, when the page asks (f-proposals-for-review): the list's grant to
           * everybody dropped, and a grant that only proposes.
           */
          ...(asked.get("proposer")
            ? {
                app: { ...todoApp, policy: { ...todoApp.policy, roles: [...todoApp.policy.roles, "helper"], grants: [...todoApp.policy.grants.filter((grant) => grant.roles !== "*"), { roles: ["helper"], mutations: [], propose: ["rename"] }] } },
                principal: { kind: "human", id: "user-pat", name: "Pat", roles: ["helper"] },
              }
            : {}),
          label: "Things",
          heading: false,
          height: "100%",
          fonts: false,
          studio: false,
          // What the app's own actor did while the reader was away, as a host that ran whileAway() hands it, when the page asks.
          ...(asked.get("away") ? { whileAway: { tidied: 2, waiting: 1 } } : {}),
          // Whether the quick ask is drawn, when the page asks.
          ...(asked.get("quickAsk") ? { quickAsk: asked.get("quickAsk") !== "false" } : {}),
          // The page the routed face opens on, when the page asks.
          ...(asked.get("path") ? { path: asked.get("path") } : {}),
          // A host that refuses every change to the declaration, when the page asks: the framework says so in a toast of its own (FR-237).
          ...(asked.get("refuse")
            ? { keptViews: memoryViews({ may: { views: true, declared: true }, declaration: { change: () => Promise.reject(new Error("The app could not be changed: the host is holding it while a repair is checked.")), restore() {} } }) }
            : {}),
          // The host's Report this (FR-237), when the page asks: what it is handed is kept for the claim.
          ...(asked.get("report") ? { onReport: (report) => { (window.__reports ??= []).push(report); } } : {}),
          /*
           * Somebody else here, when the page asks: Sam, on the whole thing, held as a socket holds a presence — so the bar
           * draws who is here (FR-155) and its list is opened with the rest of the family.
           */
          ...(asked.get("company") ? { presence: { here() {}, leave() {}, onWho(listener) { listener([{ participant: "human:user-sam:tab", kind: "human", name: "Sam", hue: 200, stop: "#overview=1", at: new Date().toISOString(), held: "socket" }]); return () => undefined; } } } : {}),
          /*
           * A host's own items, as Graview Cloud has them (FR-72), in the one menu's two parts (f-one-menu-as-drawn): about the
           * app in the app's part; the workspace's in the host's card, and the person's everywhere under it, in the host's part.
           */
          menu: {
            app: [{ label: "Change the app", href: "/apps/things/change" }, { label: "Report this app", href: "/report?app=things" }],
            host: { label: "Graview", card: { label: "Okafor household", items: [{ label: "Your apps", href: "/apps" }] }, items: [{ label: "Account settings", href: "/account" }] },
          },
          // A host's buttons on the bar itself (FR-227): Cloud's "Send feedback", one tap from the reader.
          barActions: [
            { label: "Send feedback", icon: "✉", onSelect: () => { window.__feedback = (window.__feedback ?? 0) + 1; } },
            { label: "Print", onSelect: () => {} },
          ],
          // A host's Share beside the people (f-app-bar-calm): who can open the app, in a sentence, and where that changes.
          share: { mark: "lock", description: "Only people in the Okafor household can open this app.", link: { label: "People & sharing", href: "#people-and-sharing" } },
          /*
           * The calm bar as Graview Cloud fills it, when the page asks (f-app-bar-calm): its rows in the app menu, the scheme choice,
           * its notifications in the inbox, and "Send feedback" as its mark alone.
           */
          // What a host says needs this person, beside what it only tells them (Roadmap f-inbox-needs-you-first).
          ...(asked.get("needs") ? { notifications: [{ id: "n-review", title: "Ada proposed a change to review", needs: true }, { id: "n-news", title: "The newsletter went out" }] } : {}),
          ...(asked.get("calm")
            ? {
                // The one menu as Graview Cloud fills it: its mark heading its part, its search beyond the app, the app's items and the host's card and items.
                menu: {
                  mark: { icon: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>', label: "Graview Cloud" },
                  search: { label: "Search everywhere", onSearch: (words) => { (window.__searched ??= []).push(words); } },
                  app: [{ label: "App settings", href: "#app-settings" }, { label: "Connections", href: "#connections" }],
                  host: { card: { label: "Okafor household", items: [{ label: "Switch workspace", href: "#workspaces" }] }, items: [{ label: "Account settings", href: "#account" }, { label: "Sign out", onSelect: () => { window.__signedOut = (window.__signedOut ?? 0) + 1; } }] },
                },
                schemeChoice: { value: "system", onChoose: (value) => { window.__schemeChosen = value; } },
                notifications: [{ id: "n-invite", title: "Sam invited you to Things", at: "2026-11-01T09:00:00Z" }, { id: "n-digest", title: "Your weekly digest is ready", at: "2026-10-31T09:00:00Z", read: true }],
                onNotificationsSeen: (ids) => { (window.__seen ??= []).push(...ids); },
                barActions: [{ label: "Send feedback", icon: '<svg viewBox="0 0 16 16"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>', iconOnly: true, onSelect: () => { window.__feedback = (window.__feedback ?? 0) + 1; } }],
              }
            : {}),
        };
        /*
         * A host's few words above every part of the one menu, when the page asks (Graview HQ feature:f-menu-how-to-use-banner):
         * its "How to use", a line and a link, opened in place unless the page asks for another window; and Activity left out
         * of the app's part, when the page asks (feature:f-menu-activity-flyout).
         */
        if (asked.get("banner")) options.menu = { ...options.menu, banner: { title: "How to use Graview", body: "Use your AI to build whatever app you want, and to keep its data up to date", link: { label: "Read how", href: "#how-to-use", ...(asked.get("bannerTarget") ? { target: "_blank" } : {}) }, rememberAs: "chrome-how-to" } };
        if (asked.get("omitActivity")) options.menu = { ...options.menu, omit: ["activity"] };
        window.__handle = mount(document.getElementById("app"), options);
        /*
         * The one inbox (f-app-bar-calm), opened on a tab as a person opens it: the bell, then the tab where it did not land on it.
         * Resolves to the bell, or null where the bar draws none.
         */
        window.__inbox = async (tab) => {
          const pause = (ms) => new Promise((done) => setTimeout(done, ms));
          const bell = () => document.querySelector('[data-testid="app-bar"] [data-testid="inbox-button"]');
          for (let turn = 0; turn < 100 && !bell(); turn++) await pause(50);
          if (!bell()) return null;
          // Notifications is an item of the one menu (f-one-menu-as-drawn): the menu opened from the mark, then the item pressed.
          if (!document.querySelector('[data-testid="inbox"]')) {
            document.querySelector('[data-testid="app-bar"] [data-testid="app-menu-open"]')?.click();
            for (let turn = 0; turn < 50 && document.querySelector('[data-testid="app-menu"]')?.hidden !== false; turn++) await pause(50);
            bell().click();
          }
          for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="inbox"] [role="tab"]'); turn++) await pause(50);
          const chosen = document.querySelector('[data-testid="inbox-tab-' + tab + '"]');
          if (chosen && chosen.getAttribute("aria-selected") !== "true") chosen.click();
          await pause(60);
          return bell();
        };
        // What reads the suggestions back, for the claims that ask the store what a person declined, and casts a vote as somebody else.
        window.__tidying = { acceptSuggestion, declined, stoppedKind, suggestions, voteSuggestion };
        // The framework's version, as a host's Report this is handed it (FR-237).
        window.__version = capabilities().version;
        /*
         * The app's own actor tidied, when the page asks: two links it is sure of, made with their lineage, and one it is not, suggested.
         * Its run is one row of Activity, and the suggestion waits in the Suggested tray beside it.
         */
        if (asked.get("tidy")) {
          const store = window.__handle.store;
          const actor = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true, tidying: true };
          store.apply({ name: "wait-for", args: { taskId: "t-paint", blockerId: "t-shelves" } }, { author: actor, lineage: { basis: "The shelves cover the wall that needs paint", confidence: 0.93 } });
          store.apply({ name: "wait-for", args: { taskId: "t-broadband", blockerId: "t-notice" } }, { author: actor, lineage: { basis: "The broadband moves with the notice date", confidence: 0.9 } });
          suggest(store, [{ name: "wait-for", args: { taskId: "t-post", blockerId: "t-notice" } }], { author: actor, lineage: { basis: "The post is redirected from the day notice is given", confidence: 0.45 } });
          // A reader's vote for it already cast, when the page asks (f-suggestion-votes): what the keeper reads beside Accept.
          if (asked.get("vote")) voteSuggestion(store, suggestions(store)[0].id, "for", { author: { kind: "human", id: "user-vis", name: "Vis", roles: [] } });
        }
        /*
         * A workflow's run asked about as one, when the page asks (f-job-approvals): three tasks to archive in one suggestion, said
         * as one, each change its own sentence — what a workflow whose approve is "ask" leaves in the tray.
         */
        if (asked.get("run")) {
          const store = window.__handle.store;
          const actor = { kind: "system", id: "workflow:tidy", name: "Set aside finished tasks", automated: true };
          suggest(store, ["t-paint", "t-shelves", "t-broadband"].map((id) => ({ name: "archive-task", args: { id } })), { author: actor, lineage: { basis: "Finished a week ago", run: "workflow:tidy:2026-10-28", actor: "workflow:tidy" }, intent: "Set aside finished tasks: 3 tasks to archive" });
        }
        /*
         * Three suggestions about one task, when the page asks (f-suggestions-grouped-by-record): wait for notice, wait for the shelves,
         * set it aside — what the tray says under the task's name, once.
         */
        /* Three suggestions of two kinds, a rule broken with a fix a press takes, and changes that ask nothing of anyone (Roadmap f-inbox-needs-you-first). */
        if (asked.get("needs")) {
          const store = window.__handle.store;
          const actor = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true, tidying: true };
          store.apply({ name: "wait-for", args: { taskId: "t-keys", blockerId: "t-post" } });
          store.apply({ name: "finish", args: { taskId: "t-keys" } });
          const lineage = { basis: "They share a scope", actor: "missing-links" };
          suggest(store, [{ name: "wait-for", args: { taskId: "t-post", blockerId: "t-notice" } }], { author: actor, lineage });
          suggest(store, [{ name: "wait-for", args: { taskId: "t-broadband", blockerId: "t-notice" } }], { author: actor, lineage });
          suggest(store, [{ name: "archive-task", args: { id: "t-paint" } }], { author: actor, lineage: { basis: "Nothing has changed on it in a month", actor: "archive" } });
        }
        if (asked.get("byrecord")) {
          const store = window.__handle.store;
          const actor = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true, tidying: true };
          const lineage = { basis: "The post is redirected from the day notice is given", confidence: 0.6 };
          suggest(store, [{ name: "wait-for", args: { taskId: "t-post", blockerId: "t-notice" } }], { author: actor, lineage });
          suggest(store, [{ name: "wait-for", args: { taskId: "t-post", blockerId: "t-shelves" } }], { author: actor, lineage });
          suggest(store, [{ name: "archive-task", args: { id: "t-post" } }], { author: actor, lineage: { basis: "Nothing has changed on it in a month", actor: "archive" } });
        }
        /*
         * A crowded tray, when the page asks: a task renamed to 120 characters with no space, and a suggestion for each task it could
         * wait for, each based on a sentence that names it — as Threat Watch's seventeen named "@tanstack/react-router".
         */
        if (asked.get("crowd")) {
          const store = window.__handle.store;
          const actor = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true, tidying: true };
          const long = "@tanstack/" + "react_router_devtools_".repeat(6);
          store.apply({ name: "rename", args: { id: "t-keys", label: long.slice(0, 120) } }, { author: options.principal });
          for (const node of store.graph.nodesOfKind("task")) {
            if (node.id === "t-keys") continue;
            try {
              suggest(store, [{ name: "wait-for", args: { taskId: "t-keys", blockerId: node.id } }], { author: actor, lineage: { basis: long + " shares a scope with " + node.id, confidence: 0.6 } });
            } catch {}
          }
        }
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
  writeFileSync(join(out, "index.html"), HOST_PAGE("Things, on a host's page"));
  const host = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0]).replace(/^\/+/, "") || "index.html";
    const file = join(out, path);
    if (!file.startsWith(out) || !existsSync(file)) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, { "content-type": path.endsWith(".js") ? "text/javascript" : "text/html" });
    response.end(readFileSync(file));
  });
  await vacant(portFor("chrome-host"));
  await new Promise((ready) => host.listen(portFor("chrome-host"), ready));
  return { stop: () => (host.close(), rmSync(out, { recursive: true, force: true })) };
}

/** Whether an Ask box is drawn anywhere on the page: none is, since the quick ask replaced it (Roadmap f-quick-ask-framework). */
async function anAskBox(page) {
  return page.evaluate(() => document.querySelector('[data-testid="seat-field"], [data-testid="seat"], [data-testid="page-seat"]') !== null);
}

/** Opens one popover of the registry the way a person would; false when nothing here opens it. */
async function openOne(page, entry) {
  if (entry.opens === "context-menu") {
    const card = await page.evaluate(() => {
      for (const element of document.querySelectorAll(".graview-ground [data-graview-view]")) {
        const box = element.getBoundingClientRect();
        if (box.width < 20 || box.height < 20) continue;
        const x = box.left + box.width / 2;
        const y = box.top + Math.min(box.height / 2, 20);
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
        if (element.contains(document.elementFromPoint(x, y))) return { x, y };
      }
      return null;
    });
    if (!card) return false;
    await page.mouse.click(card.x, card.y, { button: "right" });
  } else {
    /*
     * What the bar put away (Graview HQ feature:f-one-menu-as-drawn) is reached as a person reaches it: an item of the one menu
     * (who else is here, Notifications) once the menu is open from the mark; Find's box, folded to its magnifier on a narrow bar,
     * once Search in the menu has asked for it.
     */
    const inTheMenu = await page.evaluate((id) => document.querySelector(`[data-testid="app-menu"] [data-testid="${id}"]`) !== null && document.querySelector('[data-testid="app-menu"]').hidden, entry.trigger);
    if (inTheMenu) {
      await page.locator('[data-testid="app-menu-open"]:visible').first().click({ timeout: 3000 }).catch(() => undefined);
      await page.waitForSelector(`[data-testid="app-menu"]:not([hidden]) [data-testid="${entry.trigger}"]`, { timeout: 5000 }).catch(() => undefined);
    }
    if (entry.trigger === "find-box" && (await page.locator('[data-testid="find-box"]:visible').count()) === 0 && (await page.locator('[data-testid="app-menu-open"]:visible').count()) > 0) {
      await pressInTheMenu(page, '[data-testid="app-menu-search-open"]', { timeout: 5000 }).catch(() => undefined);
    }
    const trigger = page.locator(`[data-testid="${entry.trigger}"]:visible`).first();
    if ((await trigger.count()) === 0 || !(await trigger.isEnabled())) {
      if (inTheMenu) await page.keyboard.press("Escape");
      return false;
    }
    try {
      if (entry.opens === "typing") {
        // Reached the way the keys reach it, so no press on the box is pending when the harness presses away.
        await trigger.focus({ timeout: 3000 });
        await page.keyboard.type("a");
      } else await trigger.click({ timeout: 3000 });
    } catch {
      return false;
    }
  }
  try {
    await page.waitForSelector(`[data-testid="${entry.pane}"]:not([hidden])`, { timeout: 3000 });
    await page.waitForTimeout(150);
    return true;
  } catch {
    return false;
  }
}

/** What is under the pane's middle and under its last row, and whether it stands in the top layer. */
function standing(page, pane) {
  return page.evaluate((testId) => {
    const element = document.querySelector(`[data-testid="${testId}"]`);
    if (!element) return null;
    const inside = (x, y) => {
      const hit = document.elementFromPoint(x, y);
      return { at: hit ? `${hit.tagName.toLowerCase()}${hit.getAttribute("data-testid") ? `[${hit.getAttribute("data-testid")}]` : ""}` : null, inside: hit !== null && element.contains(hit) };
    };
    const box = element.getBoundingClientRect();
    const center = inside(box.left + box.width / 2, box.top + box.height / 2);
    const rows = [...element.querySelectorAll("li, button, a, input, select, [role=option], [role=menuitem], fieldset")].filter((row) => row.getBoundingClientRect().height > 0);
    const last = rows.at(-1);
    last?.scrollIntoView({ block: "nearest" });
    const lastBox = last?.getBoundingClientRect();
    const lastRow = lastBox ? inside(lastBox.left + Math.min(lastBox.width / 2, 40), lastBox.top + lastBox.height / 2) : { at: null, inside: true };
    const view = { width: document.documentElement.clientWidth, height: innerHeight };
    const after = element.getBoundingClientRect();
    return {
      topLayer: (() => {
        try {
          return element.matches(":popover-open");
        } catch {
          return false;
        }
      })(),
      center,
      lastRow,
      inTheViewport: after.left >= -1 && after.top >= -1 && after.right <= view.width + 1 && after.bottom <= view.height + 1,
      box: [Math.round(after.left), Math.round(after.top), Math.round(after.width), Math.round(after.height)],
    };
  }, pane);
}

/** Closes whatever is open: Escape, then a press on the trigger if it stayed. */
async function closeAll(page) {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(120);
  const still = await page.evaluate(() => [...document.querySelectorAll("[popover]")].filter((one) => one.matches(":popover-open")).length);
  if (still > 0) {
    await page.mouse.click(2, 2);
    await page.waitForTimeout(120);
  }
}

/** Whether a popover's pane is open: drawn, not hidden, and in the top layer. */
function isOpen(page, entry) {
  return page.evaluate((testId) => {
    const pane = document.querySelector(`[data-testid="${testId}"]`);
    if (!pane || pane.hidden || pane.getBoundingClientRect().height === 0) return false;
    try {
      return pane.matches(":popover-open");
    } catch {
      return true;
    }
  }, entry.pane);
}

/** Where the keyboard is, said against a popover: in its pane, on its trigger, on a card (the acts' way back), or elsewhere. */
function keyboardAt(page, entry) {
  return page.evaluate(({ pane, trigger }) => {
    const active = document.activeElement;
    const element = document.querySelector(`[data-testid="${pane}"]`);
    return {
      inPane: element !== null && element.contains(active),
      onTrigger: trigger !== null && active?.getAttribute("data-testid") === trigger,
      onCard: active?.closest?.("[data-graview-view]") !== null && active?.closest?.("[data-graview-view]") !== undefined,
      onBody: active === null || active === document.body,
      at: active ? `${active.tagName.toLowerCase()}${active.getAttribute("data-testid") ? `[${active.getAttribute("data-testid")}]` : ""}` : null,
    };
  }, { pane: entry.pane, trigger: entry.trigger });
}

/** A point on the page that is no control, no card and no popover: somewhere a press is "away". */
function bareGround(page, ys = [6, 14, 24, 36, 48]) {
  return page.evaluate((ys) => {
    const busy = "button, a, input, select, textarea, summary, label, [tabindex], [popover], [data-graview-view], [role=dialog]";
    for (const y of ys) {
      for (let x = Math.round(innerWidth * 0.5); x < innerWidth - 4; x += 13) {
        const hit = document.elementFromPoint(x, y);
        if (hit && !hit.closest(busy)) return { x, y };
      }
      for (let x = Math.round(innerWidth * 0.5); x > 4; x -= 13) {
        const hit = document.elementFromPoint(x, y);
        if (hit && !hit.closest(busy)) return { x, y };
      }
    }
    return { x: 2, y: 2 };
  }, ys);
}

/** How far the pane hangs from what opened it: the gap between the trigger's edge and the pane's, above or below. */
function hanging(page, entry) {
  return page.evaluate(({ pane, trigger }) => {
    const element = document.querySelector(`[data-testid="${pane}"]`);
    const from = trigger ? document.querySelector(`[data-testid="${trigger}"]`) : null;
    if (!element || !from) return null;
    const p = element.getBoundingClientRect();
    const t = from.getBoundingClientRect();
    const gap = p.top >= t.bottom - 1 ? p.top - t.bottom : t.top - p.bottom;
    const overlapsAcross = p.right > t.left - 1 && p.left < t.right + 1;
    return { gap: Math.round(gap), overlapsAcross, below: p.top >= t.bottom - 1 };
  }, { pane: entry.pane, trigger: entry.trigger });
}

/**
 * Every popover of the registry this page draws, opened and asked of the
 * browser: what is on top (FR-76), then the family's habits (FR-77).
 */
async function everyPopoverOn(page, where, size, seen) {
  const results = {};
  const drawn = [];
  for (const [name, listed] of Object.entries(POPOVERS)) {
    if (!(await openOne(page, listed))) {
      results[name] = { drawn: false };
      continue;
    }
    // A pane drawn inside the one menu is a disclosure in the card, not a popover of the family (f-one-menu-as-drawn): Sharing.
    if (await page.evaluate((id) => document.querySelector(`[data-testid="app-menu"] [data-testid="${id}"]`) !== null, listed.pane)) {
      results[name] = { drawn: false, inTheMenu: true };
      await closeAll(page);
      continue;
    }
    // Opened from an item of the one menu, the menu put away: it hangs from the mark, and the keyboard goes back to it (f-one-menu-as-drawn).
    const fromTheMenu = listed.trigger !== null && (await page.evaluate((id) => document.querySelector(`[data-testid="app-menu"] [data-testid="${id}"]`) !== null, listed.trigger));
    const entry = fromTheMenu ? { ...listed, trigger: "app-menu-open" } : listed;
    drawn.push(name);
    const said = await standing(page, entry.pane);
    const ok = said !== null && said.topLayer && said.center.inside && said.lastRow.inside && said.inTheViewport;
    /* FR-77: the keyboard goes in on open (a combobox's stays in its box), and it hangs from its trigger. */
    const opened = await keyboardAt(page, entry);
    const tookTheKeyboard = entry.focus === "into" ? opened.inPane : opened.onTrigger;
    const hangs = await hanging(page, entry);
    const anchored = entry.trigger === null ? true : hangs !== null && hangs.gap <= 12 && hangs.overlapsAcross;
    /* Escape closes it and the keyboard goes back. */
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    const escaped = { open: await isOpen(page, entry), keyboard: await keyboardAt(page, entry) };
    // Find's words are emptied by Escape and the keyboard stays in its box (f-search-box-beside-the-indicator): a second Escape gives it back.
    const backAfterEscape = entry.trigger === null ? escaped.keyboard.onCard : escaped.keyboard.onTrigger;
    /* A press on bare ground closes it, and the keyboard goes back (a combobox's goes where the press put it). */
    let away = { open: true, keyboard: null };
    /*
     * A combobox's box: after an Escape the Shell gives the keyboard back to
     * the box it was in for a moment (`useTheKeyboardLandsSomewhere`), which
     * would open its list again; the press away is made once that is over.
     */
    // Measured on purpose: the Shell's moment of giving the keyboard back is a timer of its own, and the press away is made once it has run out.
    if (entry.focus !== "into") await page.waitForTimeout(2700);
    if (await openOne(page, listed)) {
      // While Find is open its box is the bar's row: away from it is below the bar.
      const ground = await bareGround(page, entry.trigger === "find-box" ? Array.from({ length: 18 }, (_, i) => 100 + i * 40) : undefined);
      await page.mouse.click(ground.x, ground.y);
      await page.waitForTimeout(200);
      away = { open: await isOpen(page, entry), keyboard: await keyboardAt(page, entry), at: ground };
    }
    const backAfterAway = entry.focus !== "into" ? true : entry.trigger === null ? away.keyboard?.onCard === true : away.keyboard?.onTrigger === true;
    const family = {
      tookTheKeyboard,
      anchored,
      escapeCloses: !escaped.open,
      escapeGivesTheKeyboardBack: backAfterEscape,
      aPressAwayCloses: !away.open,
      aPressAwayGivesTheKeyboardBack: backAfterAway,
    };
    results[name] = { drawn: true, ...said, ok, opened, hangs, escaped, away, family, familyOk: Object.values(family).every(Boolean) };
    (seen[name] ??= []).push(`${where} ${size.width}×${size.height}`);
    await closeAll(page);
  }
  /* Opening one closes any other: each drawn popover opened while the one before it is open. */
  for (const [index, name] of drawn.entries()) {
    const before = drawn[(index + drawn.length - 1) % drawn.length];
    if (before === name) continue;
    if (!(await openOne(page, POPOVERS[before]))) continue;
    if (!(await openOne(page, POPOVERS[name]))) continue;
    const both = { [before]: await isOpen(page, POPOVERS[before]), [name]: await isOpen(page, POPOVERS[name]) };
    results[name].closesTheOneBefore = { before, ...both, ok: both[name] && !both[before] };
    results[name].familyOk = results[name].familyOk && results[name].closesTheOneBefore.ok;
    await closeAll(page);
  }
  return results;
}

/** The host's items in the one menu, reached from the keyboard alone, and readable in the scheme the embed wears. */
async function hostActionsByKeyboard(page) {
  await page.locator('[data-testid="app-menu-open"]:visible').first().focus();
  const shut = () => page.evaluate(() => document.querySelector('[data-testid="app-menu"]')?.hidden !== false);
  // Enter opens it where it is shut; a scheme just changed can leave it open from before, which Enter would put away.
  if (await shut()) await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  if (await shut()) await page.keyboard.press("Enter");
  await page.waitForSelector('[data-testid="app-menu"]:not([hidden]) [data-testid="app-menu-item"]', { timeout: 20_000 }).catch(async (error) => {
    process.stderr.write(`hostActionsByKeyboard: ${JSON.stringify(await page.evaluate(() => ({ active: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName, hidden: document.querySelector('[data-testid="app-menu"]')?.hidden, items: document.querySelectorAll('[data-testid="app-menu"] [data-testid="app-menu-item"]').length })))}\n`);
    throw error;
  });
  const reached = [];
  for (let presses = 0; presses < 60 && reached.length < 4; presses++) {
    const at = await page.evaluate(() => {
      const active = document.activeElement;
      return active?.getAttribute("data-testid") === "app-menu-item" ? active.textContent : null;
    });
    if (at && !reached.includes(at)) reached.push(at);
    if (reached.length < 4) await page.keyboard.press("Tab");
  }
  const looks = await page.evaluate(() => {
    const channel = (value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (rgb) => {
      const [r, g, b] = rgb.match(/[\d.]+/g).map(Number);
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const pane = document.querySelector('[data-testid="app-menu"]');
    const link = pane.querySelector('[data-testid="app-menu-item"]');
    const ink = luminance(getComputedStyle(link).color);
    // The floating panel is a gradient: its first stop is the ground the words stand on.
    const style = getComputedStyle(pane);
    const painted = /rgba?\([^)]*\)/.exec(style.backgroundImage)?.[0];
    const ground = luminance(style.backgroundColor === "rgba(0, 0, 0, 0)" && painted ? painted : style.backgroundColor);
    const [light, dark] = ink > ground ? [ink, ground] : [ground, ink];
    return {
      scheme: pane.closest("[data-graview-scheme]")?.getAttribute("data-graview-scheme") ?? null,
      contrast: Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100,
      inThePane: [...pane.querySelectorAll('[data-testid="app-menu-item"]')].map((one) => [one.textContent, one.getAttribute("href")]),
    };
  });
  /* Nothing of the host's stands over the embed: no fixed element outside it covers any of its box. */
  const overTheScene = await page.evaluate(() => {
    const root = document.querySelector("[data-graview-embed]");
    const box = root.getBoundingClientRect();
    return [...document.body.querySelectorAll("*")]
      .filter((one) => !root.contains(one) && getComputedStyle(one).position === "fixed")
      .filter((one) => {
        const at = one.getBoundingClientRect();
        return at.width > 0 && at.right > box.left && at.left < box.right && at.bottom > box.top && at.top < box.bottom;
      })
      .map((one) => one.tagName.toLowerCase());
  });
  await page.keyboard.press("Escape");
  return { reached, ...looks, overTheScene };
}

/** The scene's box, the frame it stands in, and whether an Ask box or a quick ask is drawn. */
function picture(page) {
  return page.evaluate(() => {
    const ground = document.querySelector(".graview-ground");
    const frame = ground?.parentElement;
    const box = ground?.getBoundingClientRect();
    return {
      frameWidth: Math.round(frame?.getBoundingClientRect().width ?? 0),
      sceneWidth: Math.round(box?.width ?? 0),
      askBox: document.querySelector('[data-testid="seat-field"], [data-testid="seat"]') !== null,
      quickAsk: document.querySelector("[data-graview-quick-ask]") !== null,
    };
  });
}

/*
 * THE PICTURE KEEPS ITS WIDTH, AND NO ASK BOX STANDS ON IT (FR-78, restated
 * for Roadmap f-quick-ask-framework). The seat was a rail that took a fifth
 * of the picture, then an ask field at its foot; neither is drawn now: the
 * quick ask opens beside what it is about when ⌘K asks for it. Held here:
 * the picture is its frame's whole width at a desk and below a laptop, no
 * Ask box is drawn, and a host's `quickAsk: false` draws no quick ask.
 */
async function thePictureKeepsItsWidth(newPage, readyOf) {
  const said = {};
  const visit = async (page, url, ready) => {
    await page.goto(url, { waitUntil: "load" });
    await ready(page);
    await settled(page, { most: 900 });
  };
  for (const [where, url, ready] of [
    ["the embed's Graview", `${at("chrome-host")}/?face=graview`, readyOf.embed],
    ["the Shell", `${at("todo")}/scene/?today=2026-09-01&fresh=1`, readyOf.shell],
  ]) {
    const page = await newPage({ width: 1440, height: 900 });
    await visit(page, url, ready);
    const drawn = await picture(page);
    await page.close();
    said[where] = { drawn, ok: !drawn.askBox && drawn.sceneWidth === drawn.frameWidth };
  }
  /* Narrower than a laptop the picture still keeps its whole width: there is no rail to lay over it. */
  {
    const page = await newPage({ width: 820, height: 900 });
    await visit(page, `${at("chrome-host")}/?face=graview`, readyOf.embed);
    const narrow = await picture(page);
    await page.close();
    said.thePictureKeepsItsWidthBelowALaptop = { narrow, ok: !narrow.askBox && narrow.sceneWidth === narrow.frameWidth };
  }
  /* The host's choice: no quick ask at all. */
  {
    const page = await newPage({ width: 1440, height: 900 });
    await visit(page, `${at("chrome-host")}/?face=graview&quickAsk=false`, readyOf.embed);
    const started = await picture(page);
    await page.close();
    said.startedWithoutTheQuickAsk = { started, ok: !started.quickAsk && !started.askBox && started.sceneWidth === started.frameWidth };
  }
  return said;
}

/** A notice as the browser draws it: in the top layer, in the viewport, on top at its middle, in the floating panel, readable. */
function noticeLooks(page, kind) {
  return page.evaluate((testId) => {
    const stack = document.querySelector(`[data-testid="${testId}"]`);
    const card = stack?.querySelector('[data-testid="notice"]');
    if (!stack || !card) return null;
    const box = card.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const channel = (value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (rgb) => {
      const [r, g, b] = rgb.match(/[\d.]+/g).map(Number);
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const style = getComputedStyle(card);
    const painted = /rgba?\([^)]*\)/.exec(style.backgroundImage)?.[0] ?? style.backgroundColor;
    const ink = luminance(getComputedStyle(card.querySelector("span:nth-of-type(2)")).color);
    const ground = luminance(painted);
    const [light, dark] = ink > ground ? [ink, ground] : [ground, ink];
    return {
      topLayer: stack.matches(":popover-open"),
      onTop: hit !== null && card.contains(hit),
      inTheViewport: box.left >= 0 && box.top >= 0 && box.right <= document.documentElement.clientWidth && box.bottom <= innerHeight,
      // The float surface, filled and cast: a gradient once, a flat fill since the design kit's revision 03.
      floatingPanel: (style.backgroundImage.includes("gradient") || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor)) && style.boxShadow !== "none",
      contrast: Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100,
      text: card.textContent,
    };
  }, kind === "toast" ? "notices-toasts" : "notices-banners");
}

/** Whether the toast stands over the popover that is open, laid over the middle of it. */
function toastOverThePopover(page, pane) {
  return page.evaluate((testId) => {
    const popover = document.querySelector(`[data-testid="${testId}"]`);
    const stack = document.querySelector('[data-testid="notices-toasts"]');
    if (!popover || !stack) return null;
    const at = popover.getBoundingClientRect();
    // Moved, not restacked: where it stands in the top layer is what is asked.
    stack.style.bottom = "auto";
    stack.style.top = `${Math.round(at.top + at.height / 2 - 10)}px`;
    // Centered on the pane, and kept on the screen: on a phone the pane hangs from the person at the bar's right (FR-131).
    stack.style.left = `${Math.max(4, Math.round(at.left + at.width / 2 - stack.getBoundingClientRect().width / 2))}px`;
    const card = stack.querySelector('[data-testid="notice"]').getBoundingClientRect();
    const hit = document.elementFromPoint(card.left + card.width / 2, card.top + Math.min(card.height / 2, 12));
    return stack.contains(hit);
  }, pane);
}

/** The host's notices, said through the handle: drawn, on top, aloud (two said in the same moment are both read out, in order), gone or kept, changed in place, over a popover opened after them. */
async function theHostsNotices(page) {
  const said = {};
  await page.evaluate(() => {
    window.__newer = window.__handle.notify({ kind: "banner", id: "newer", sentence: "A newer version is available — reload when convenient.", tone: "info", action: { label: "Reload", href: "#" } });
    window.__handle.notify({ kind: "toast", sentence: "The app was changed — now version 4", tone: "good" });
  });
  await page.waitForTimeout(250);
  said.banner = await noticeLooks(page, "banner");
  said.toast = await noticeLooks(page, "toast");
  said.aloud = await page.evaluate(() => document.querySelector('[data-testid="notices-said"]')?.textContent ?? null);
  /* A popover opened after the toast: the toast keeps the top rung. */
  await page.locator('[data-testid="app-menu-open"]:visible').first().click();
  await page.waitForTimeout(250);
  said.overTheProfile = await toastOverThePopover(page, "app-menu");
  await page.keyboard.press("Escape");
  /* A toast goes by itself; a banner stays, and changes in place. The toast is waited for until it goes, no longer than the time it was given before. */
  const toastFrom = Date.now();
  await page.waitForFunction(() => document.querySelector('[data-testid="notices-toasts"] [data-testid="notice"]') === null, null, { timeout: 6_500 }).catch(() => {});
  said.toastGone = await page.evaluate(() => document.querySelector('[data-testid="notices-toasts"] [data-testid="notice"]') === null);
  // Measured on purpose: the banner "stays" past the whole time the toast was given, so the rest of it is waited out.
  await page.waitForTimeout(Math.max(0, 6_500 - (Date.now() - toastFrom)));
  said.bannerStays = await page.evaluate(() => document.querySelector('[data-testid="notices-banners"] [data-testid="notice"]') !== null);
  await page.evaluate(() => window.__newer.update({ sentence: "Offline — changes will be sent when you reconnect.", tone: "warn" }));
  await page.waitForTimeout(200);
  said.changedInPlace = await page.evaluate(() => {
    const one = [...document.querySelectorAll('[data-testid="notices-banners"] [data-testid="notice"]')];
    return one.length === 1 && one[0].getAttribute("data-tone") === "warn" && one[0].textContent.includes("Offline");
  });
  /* A bad one is an alert. */
  await page.evaluate(() => window.__handle.notify({ kind: "toast", sentence: "That change was refused.", tone: "bad" }));
  await page.waitForTimeout(250);
  said.alarm = await page.evaluate(() => document.querySelector('[data-testid="notices-alarm"]')?.textContent ?? null);
  await page.evaluate(() => window.__newer.dismiss());
  await page.waitForTimeout(150);
  said.cleared = await page.evaluate(() => document.querySelector('[data-testid="notices-banners"]') === null);
  return said;
}

/** Whether every entry of a claim's record holds. */
const all = (said) => Object.keys(said).length > 0 && Object.values(said).every((one) => one.ok);

/** Waits for the one menu's items, opened from the mark as a person opens it. */
async function menuOpen(page) {
  await openAppMenu(page, { timeout: 20_000 });
  await page.waitForSelector('[data-testid="app-menu"]:not([hidden]) [data-testid="app-menu-activity"], [data-testid="app-menu"]:not([hidden]) [data-testid="app-menu-display"]', { timeout: 20_000 });
}

/** The banner as it stands in the open menu: where it is, what it says, its disclosure and its link. */
const bannerSaid = (page) =>
  page.evaluate(() => {
    const menu = document.querySelector('[data-testid="app-menu"]');
    const banner = menu?.querySelector('[data-testid="app-menu-banner"]');
    if (!banner) return null;
    const toggle = banner.querySelector('[data-testid="app-menu-banner-toggle"]');
    const said = banner.querySelector('[data-testid="app-menu-banner-said"]');
    const link = banner.querySelector('[data-testid="app-menu-banner-link"]');
    const parts = [...menu.querySelectorAll("[data-menu-part]")];
    const channel = (value) => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const luminance = (rgb) => {
      const [r, g, b] = rgb.match(/[\d.]+/g).map(Number);
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    const style = getComputedStyle(menu);
    const painted = /rgba?\([^)]*\)/.exec(style.backgroundImage)?.[0];
    const ground = luminance(style.backgroundColor === "rgba(0, 0, 0, 0)" && painted ? painted : style.backgroundColor);
    const contrast = (element) => {
      const ink = luminance(getComputedStyle(element).color);
      const [light, dark] = ink > ground ? [ink, ground] : [ground, ink];
      return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
    };
    const box = banner.getBoundingClientRect();
    const own = getComputedStyle(banner);
    return {
      first: parts.every((part) => banner.compareDocumentPosition(part) & Node.DOCUMENT_POSITION_FOLLOWING),
      title: toggle?.textContent?.trim() ?? null,
      expanded: toggle?.getAttribute("aria-expanded") ?? null,
      controls: toggle ? document.getElementById(toggle.getAttribute("aria-controls") ?? "") === said : false,
      saidShown: said ? !said.hidden && said.getBoundingClientRect().height > 0 : false,
      link: link ? { href: link.getAttribute("href"), target: link.getAttribute("target") } : null,
      // Type over the card, not a box: no fill of its own and no frame but the rule under it.
      boxed: own.backgroundColor !== "rgba(0, 0, 0, 0)" || own.borderTopWidth !== "0px" || own.borderLeftWidth !== "0px",
      inside: box.left >= menu.getBoundingClientRect().left - 1 && box.right <= menu.getBoundingClientRect().right + 1,
      contrast: { title: toggle ? contrast(toggle) : 0, body: said?.querySelector("p") ? contrast(said.querySelector("p")) : 0 },
    };
  });

/** The app part's items, by test id, in the order they are drawn. */
const itemOrder = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid="app-menu"] [data-testid="app-menu-items"] .graview-one-menu-item')].map((one) => one.getAttribute("data-testid")));

/**
 * THE HOST'S BANNER AND ACTIVITY IN THE ONE MENU (Graview HQ feature:f-menu-how-to-use-banner,
 * feature:f-menu-activity-flyout): the banner above every part, expanded first, folded by the keyboard and kept so across a
 * reload, its link opened in place unless the host names a target; Activity right after History on the embed's scene and
 * pages, the one face and the Shell, opening from the mark, an entry going to its record, what it holds fetched only once
 * pressed, and left out where the host omits it.
 */
async function bannerAndActivity(errors) {
  const first = {};
  const kept = {};
  const links = {};
  const order = {};
  const opens = {};
  const fetched = {};
  const omitted = {};
  const embed = (face, more = "") => `${at("chrome-host")}/?face=${face}&banner=1${more}`;
  const ready = (page) => page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
  for (const size of SIZES) {
    for (const colorScheme of ["light", "dark"]) {
      for (const face of ["graview", "pages"]) {
        const where = `the embed's ${face === "graview" ? "scene" : "pages"} ${size.width}×${size.height} ${colorScheme}`;
        const page = await browser.newPage({ viewport: size, colorScheme });
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(embed(face), { waitUntil: "load" });
        await ready(page);
        await settled(page, { most: 900 });
        await page.evaluate(() => localStorage.removeItem("graview:menu-banner:chrome-how-to"));
        await menuOpen(page);
        const before = await bannerSaid(page);
        // By the keyboard: the title is a button, Space folds it, and the menu stays open.
        await page.locator('[data-testid="app-menu-banner-toggle"]').focus();
        await page.keyboard.press("Space");
        await page.waitForTimeout(120);
        const folded = await bannerSaid(page);
        const stillOpen = await page.evaluate(() => document.querySelector('[data-testid="app-menu"]')?.hidden === false);
        first[where] = {
          before,
          folded: folded && { expanded: folded.expanded, saidShown: folded.saidShown },
          stillOpen,
          ok:
            before !== null &&
            before.first &&
            before.title === "How to use Graview" &&
            before.expanded === "true" &&
            before.controls &&
            before.saidShown &&
            !before.boxed &&
            before.inside &&
            before.contrast.title >= 4.5 &&
            before.contrast.body >= 4.5 &&
            folded?.expanded === "false" &&
            folded?.saidShown === false &&
            stillOpen,
        };
        // Another visit: the page loaded again, the banner as it was left.
        await page.reload({ waitUntil: "load" });
        await ready(page);
        await settled(page, { most: 900 });
        await menuOpen(page);
        const after = await bannerSaid(page);
        kept[where] = { expanded: after?.expanded ?? null, kept: await page.evaluate(() => localStorage.getItem("graview:menu-banner:chrome-how-to")), ok: after?.expanded === "false" };
        // Unfolded again by the keyboard (Enter), it forgets it was folded.
        await page.locator('[data-testid="app-menu-banner-toggle"]').focus();
        await page.keyboard.press("Enter");
        await page.waitForTimeout(120);
        const unfolded = await bannerSaid(page);
        kept[where].unfolded = { expanded: unfolded?.expanded ?? null, kept: await page.evaluate(() => localStorage.getItem("graview:menu-banner:chrome-how-to")) };
        kept[where].ok = kept[where].ok && unfolded?.expanded === "true" && kept[where].unfolded.kept === null;
        if (colorScheme === "light") {
          links[`${where} in place`] = { link: unfolded?.link ?? null, ok: unfolded?.link?.href === "#how-to-use" && unfolded.link.target === null };
          // The link pressed: it goes in place, the menu put away.
          await page.locator('[data-testid="app-menu-banner-link"]').click();
          await page.waitForTimeout(200);
          const went = await page.evaluate(() => ({ hash: location.hash, menuHidden: document.querySelector('[data-testid="app-menu"]')?.hidden }));
          links[`${where} in place`].went = went;
          links[`${where} in place`].ok = links[`${where} in place`].ok && went.hash === "#how-to-use" && went.menuHidden === true && page.context().pages().length === 1;
        }
        await page.close();
      }
    }
    // Where the host names a target, the link opens there.
    {
      const page = await browser.newPage({ viewport: size });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(embed("pages", "&bannerTarget=1"), { waitUntil: "load" });
      await ready(page);
      await settled(page, { most: 900 });
      await menuOpen(page);
      const said = await bannerSaid(page);
      links[`the embed's pages ${size.width}×${size.height} with a target`] = { link: said?.link ?? null, ok: said?.link?.target === "_blank" };
      await page.close();
    }
    /* Activity right after History, on the embed's scene and pages, the one face and the Shell; and left out where the host omits it. */
    const faces = [
      { where: "the embed's scene", url: embed("graview"), ready },
      { where: "the embed's pages", url: embed("pages"), ready },
      { where: "the one face", url: `${at("todo")}/tasks?today=2026-09-01&fresh=1`, ready: (page) => page.waitForFunction(() => !document.documentElement.hasAttribute("data-graview-one-face-arriving") && document.querySelector("[data-graview-one-place]") !== null, null, { timeout: 60_000 }) },
      { where: "the Shell", url: `${at("todo")}/scene/?today=2026-09-01&fresh=1`, ready: (page) => page.waitForFunction(() => "__todoReady" in window, null, { timeout: 60_000 }) },
    ];
    for (const one of faces) {
      const where = `${one.where} ${size.width}×${size.height}`;
      const page = await browser.newPage({ viewport: size });
      page.on("pageerror", (error) => errors.push(error.message));
      const asked = [];
      page.on("request", (request) => asked.push(request.url()));
      await page.goto(one.url, { waitUntil: "load" });
      await one.ready(page);
      await settled(page, { most: 900 });
      const embedded = one.url.startsWith(at("chrome-host"));
      // A change of the reader's own, for Activity to list: a task renamed.
      if (embedded) await page.evaluate(() => window.__handle.store.apply({ name: "rename", args: { id: "t-keys", label: "Hand the keys back" } }, { author: { kind: "human", id: "user-nora", roles: ["keeper"] } }));
      await menuOpen(page);
      const items = await itemOrder(page);
      const history = items.indexOf("app-menu-history");
      order[where] = { items, ok: history >= 0 && items[history + 1] === "app-menu-activity" };
      // The dev server serves each module by its own address, so what Activity holds is seen arriving: not before the press.
      const fetchedBefore = asked.filter((url) => /activity-pane/.test(url)).length;
      await pressInTheMenu(page, '[data-testid="app-menu-activity"]', { timeout: 20_000 });
      await page.waitForSelector('[data-testid="menu-activity"] h2', { timeout: 20_000 }).catch(() => undefined);
      const pane = await page.evaluate(() => {
        const pane = document.querySelector('[data-testid="menu-activity"]');
        if (!pane) return null;
        const box = pane.getBoundingClientRect();
        return {
          label: pane.getAttribute("aria-label"),
          menuHidden: document.querySelector('[data-testid="app-menu"]')?.hidden === true,
          inside: box.left >= -1 && box.right <= innerWidth + 1 && box.top >= -1,
          keyboardIn: pane.contains(document.activeElement),
          records: [...pane.querySelectorAll('[data-testid="activity-record"]')].map((chip) => chip.textContent?.trim()),
          history: pane.querySelector('[data-testid="menu-activity-history"]') !== null,
        };
      });
      if (!embedded) fetched[where] = { before: fetchedBefore, after: asked.filter((url) => /activity-pane/.test(url)).length, ok: fetchedBefore === 0 && asked.filter((url) => /activity-pane/.test(url)).length > 0 };
      const entry = { pane, ok: pane !== null && /(^|· )Activity$/.test(pane.label ?? "") && pane.menuHidden && pane.inside && pane.keyboardIn && pane.history };
      // An entry pressed goes to its record, Activity put away behind the reader.
      if (embedded && pane) {
        const before = await page.evaluate(() => location.href);
        const chip = page.locator('[data-testid="menu-activity"] [data-testid="activity-record"]', { hasText: "Hand the keys back" }).first();
        const there = (await chip.count()) > 0;
        if (there) await chip.click();
        await page.waitForTimeout(400);
        const went = await page.evaluate((before) => ({
          moved: location.href !== before,
          href: location.href,
          paneGone: document.querySelector('[data-testid="menu-activity"]') === null,
          // The record named where the reader now is: its page's heading, or the scene's selection.
          named: [...document.querySelectorAll('h1, [aria-selected="true"], [data-selected="true"], [aria-current="page"]')].some((one) => /Hand the keys back/.test(one.textContent ?? "")),
        }), before);
        entry.went = { there, ...went };
        entry.ok = entry.ok && there && pane.records.includes("Hand the keys back") && went.paneGone && (went.moved || went.named);
      }
      // Escape puts it away, the keyboard back on the mark.
      if (!embedded && pane) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(150);
        entry.escaped = await page.evaluate(() => ({ gone: document.querySelector('[data-testid="menu-activity"]') === null, onTheMark: document.activeElement?.getAttribute("data-testid") === "app-menu-open" }));
        entry.ok = entry.ok && entry.escaped.gone && entry.escaped.onTheMark;
      }
      opens[where] = entry;
      await page.close();
    }
    {
      const page = await browser.newPage({ viewport: size });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(embed("pages", "&omitActivity=1"), { waitUntil: "load" });
      await ready(page);
      await settled(page, { most: 900 });
      await menuOpen(page);
      const items = await itemOrder(page);
      omitted[`the embed's pages ${size.width}×${size.height}`] = { items, ok: items.includes("app-menu-history") && !items.includes("app-menu-activity") };
      await page.close();
    }
  }
  return { first, kept, links, order, opens, fetched, omitted };
}

let browser;
const todo = await serving("todo", portFor("todo"), repoRoot);
const host = await buildHost();
try {
  browser = await launchEngine(ENGINE, { headless: !process.argv.includes("--headed") });
  const errors = [];
  const seen = {};
  const faces = {};
  const hosts = {};
  for (const size of SIZES) {
    const page = await browser.newPage({ viewport: size });
    page.on("pageerror", (error) => errors.push(error.message));
    const places = [
      { where: "the embed's Graview", url: `${at("chrome-host")}/?face=graview&company=1&tidy=1`, ready: () => page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 }) },
      { where: "the embed's pages", url: `${at("chrome-host")}/?face=pages&company=1&tidy=1`, ready: () => page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 }) },
      { where: "the Shell", url: `${at("todo")}/scene/?today=2026-09-01&fresh=1`, ready: () => page.waitForFunction(() => "__todoReady" in window, null, { timeout: 60_000 }) },
    ];
    for (const place of places) {
      await page.goto(place.url, { waitUntil: "load" });
      await place.ready();
      await settled(page, { most: 900 });
      const askBox = await anAskBox(page);
      faces[`${place.where} ${size.width}×${size.height}`] = { askBox, popovers: await everyPopoverOn(page, place.where, size, seen) };
      /* ---- FR-72: the host's actions, by keyboard, in both schemes */
      if (place.url.startsWith(at("chrome-host"))) {
        for (const colorScheme of ["light", "dark"]) {
          await page.emulateMedia({ colorScheme });
          await page.waitForTimeout(250);
          hosts[`${place.where} ${size.width}×${size.height} ${colorScheme}`] = { colorScheme, ...(await hostActionsByKeyboard(page)) };
        }
        await page.emulateMedia({ colorScheme: null });
      }
    }
    await page.close();
  }

  /* ---- FR-76: every popover drawn stands over everything, middle and last row */
  const failures = Object.entries(faces).flatMap(([where, one]) =>
    Object.entries(one.popovers)
      .filter(([, said]) => said.drawn && !said.ok)
      .map(([name, said]) => `${name} on ${where}: ${JSON.stringify(said)}`),
  );
  report.checks.everyPopoverStandsOverEverythingWithTheSeatOpen = { faces, failures, ok: failures.length === 0 };
  /* ---- FR-77: every popover drawn keeps the family's habits */
  const strays = Object.entries(faces).flatMap(([where, one]) =>
    Object.entries(one.popovers)
      .filter(([, said]) => said.drawn && !said.familyOk)
      .map(([name, said]) => `${name} on ${where}: ${JSON.stringify({ family: said.family, closesTheOneBefore: said.closesTheOneBefore, opened: said.opened, escaped: said.escaped, away: said.away, hangs: said.hangs })}`),
  );
  report.checks.everyPopoverBehavesAsOneFamily = { strays, ok: strays.length === 0 };
  /* Every popover a face draws was opened somewhere: the registry is the list, so a new one is driven without anybody adding it here. */
  const unseen = Object.entries(POPOVERS)
    .filter(([name, entry]) => entry.drawn.some((face) => face === "shell" || face === "embed") && !seen[name])
    .map(([name]) => name);
  report.checks.everyPopoverAFaceDrawsWasOpened = { seen, unseen, quick: QUICK, ok: unseen.length === 0 || QUICK };
  /* ---- What tidying did and suggests, on both faces of the todo example: one digest row, and a tray that waits */
  {
    const tidying = {};
    for (const face of ["graview", "pages"]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${at("chrome-host")}/?face=${face}&tidy=1`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await page.waitForSelector('[data-testid="app-bar"] [data-testid="inbox-button"]', { state: "attached", timeout: 30_000 }).catch(() => {});
      // The inbox's For you: one suggestion, what it would do and what it was based on, waiting.
      const tray = await page.evaluate(async () => {
        const button = await window.__inbox("for-you");
        if (!button) return null;
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="suggestion"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        const rows = [...document.querySelectorAll('[data-testid="suggestion"]')].map((row) => row.querySelector("[data-graview-suggestion-words]")?.textContent ?? "");
        // Why it was suggested waits behind "Why?" (Roadmap f-suggestion-card-one-line): hidden until pressed, then the maker's words alone.
        const why = document.querySelector('[data-testid="suggestion-why"]');
        const because = document.getElementById(why?.getAttribute("aria-controls") ?? "");
        const hiddenAtFirst = because?.hidden ?? null;
        why?.click();
        await new Promise((done) => setTimeout(done, 50));
        return { count: document.querySelector('[data-testid="inbox-tab-for-you"] .graview-inbox-tab-count')?.textContent ?? null, rows, hiddenAtFirst, why: because && !because.hidden ? because.textContent : null, buttons: [...document.querySelectorAll('[data-testid="suggestion"] button')].map((one) => one.textContent), edges: window.__handle.store.graph.allEdges().length };
      });
      await page.keyboard.press("Escape");
      // Activity: the actor's two links, one digest row that opens to each with its lineage and its own undo.
      const digest = await page.evaluate(async () => {
        await window.__inbox("activity");
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="activity-digest"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        const row = document.querySelector('[data-testid="activity-digest"]');
        if (!row) return null;
        row.querySelector('[data-testid="digest-toggle"]')?.click();
        await new Promise((done) => setTimeout(done, 100));
        const each = [...document.querySelectorAll('[data-testid="digest-change"]')];
        return {
          said: row.querySelector("div")?.textContent ?? "",
          rows: document.querySelectorAll('[data-testid="diff-log"] > li').length,
          each: each.map((one) => one.querySelector("[data-graview-lineage]")?.textContent ?? ""),
          undoes: each.filter((one) => one.querySelector('[data-testid="undo-turn"]')).length,
        };
      });
      await page.keyboard.press("Escape");
      /*
       * Declined from the tray: it goes, nothing is made, and the log says it was declined — what the store reads to refuse the actor the
       * same suggestion next time (asked, not tried: a refusal here would be an act the watch saw refused).
       */
      const declined = await page.evaluate(async () => {
        await window.__inbox("for-you");
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="suggestion-decline"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        const before = window.__handle.store.graph.allEdges().length;
        document.querySelector('[data-testid="suggestion-decline"]')?.click();
        await new Promise((done) => setTimeout(done, 200));
        const declinedBy = window.__tidying.declined(window.__handle.store, [{ name: "wait-for", args: { taskId: "t-post", blockerId: "t-notice" } }])?.author.id ?? null;
        return { trayGone: document.querySelector('[data-testid="suggestion"]') === null, unchanged: window.__handle.store.graph.allEdges().length === before, declinedBy, keyboard: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName };
      });
      await page.close();
      const ok =
        tray !== null && tray.count === "2" && tray.rows.length === 1 && tray.rows[0] === "Should “Redirect the post” wait for Give notice on the flat?" &&
        tray.hiddenAtFirst === true && tray.why === "The post is redirected from the day notice is given." && JSON.stringify(tray.buttons.slice(-5)) === JSON.stringify(["Why?", "Yes", "No", "Don't suggest this kind of thing", "Later"]) &&
        digest !== null && /Graview, tidying/.test(digest.said) && /Tidied 2 things today/.test(digest.said) && digest.each.length === 2 && digest.each.every((one) => /\d+% sure/.test(one)) && digest.undoes === 2 &&
        declined.trayGone && declined.unchanged && declined.declinedBy === "user-nora" && declined.keyboard !== "BODY";
      tidying[face] = { tray, digest, declined, ok };
    }
    report.checks.whatTidyingDidAndSuggestsIsSaidOnTheTodoExample = { ...tidying, ok: Object.values(tidying).every((one) => one.ok) };
    // The suggestion card photographed at a desk's width and a phone's, where GRAVIEW_SHOTS names a folder: what a person reads, not a claim.
    const shots = process.env.GRAVIEW_SHOTS;
    if (shots) {
      mkdirSync(shots, { recursive: true });
      for (const [name, viewport, asked] of [["desk", { width: 1440, height: 900 }, "tidy=1"], ["phone", { width: 390, height: 844 }, "tidy=1"], ["crowded-desk", { width: 1440, height: 900 }, "crowd=1"], ["crowded-phone", { width: 390, height: 844 }, "crowd=1"]]) {
        const page = await browser.newPage({ viewport });
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`${at("chrome-host")}/?face=pages&${asked}`, { waitUntil: "load" });
        await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
        await page.evaluate(async () => {
          await window.__inbox("for-you");
          for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="suggestion"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        });
        await page.locator('[data-testid="inbox"]').screenshot({ path: join(shots, `suggestion-card-${name}.png`) });
        await page.close();
      }
    }
  }
  /*
   * ---- A suggestion takes a vote from someone who may not accept it (f-suggestion-votes), on both faces: a reader — the list's grant
   * to everybody dropped, a seat with no role — presses Accept in the tray and is not refused: the row says "Your vote was recorded"
   * and stays, nothing is made, the store counts the vote as theirs, and the keyboard never lands on <body>; and the keeper, with
   * that vote cast, reads "1 for, 0 against" beside Accept and is offered no vote of their own.
   */
  {
    const votes = {};
    for (const face of ["graview", "pages"]) {
      const asReader = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      asReader.on("pageerror", (error) => errors.push(error.message));
      await asReader.goto(`${at("chrome-host")}/?face=${face}&tidy=1&reader=1`, { waitUntil: "load" });
      await asReader.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await asReader.waitForSelector('[data-testid="app-bar"] [data-testid="inbox-button"]', { state: "attached", timeout: 30_000 }).catch(() => {});
      const reader = await asReader.evaluate(async () => {
        const button = await window.__inbox("for-you");
        if (!button) return null;
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="suggestion-accept"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        const store = window.__handle.store;
        const before = store.graph.allEdges().length;
        const accept = document.querySelector('[data-testid="suggestion-accept"]');
        const described = document.getElementById(accept?.getAttribute("aria-describedby") ?? "")?.textContent ?? null;
        accept?.focus();
        accept?.click();
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="suggestion-voted"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        const [waiting] = window.__tidying.suggestions(store, { kind: "human", id: "user-vis", roles: [] });
        return {
          described,
          said: document.querySelector('[data-testid="suggestion-voted"]')?.textContent ?? null,
          pressed: document.querySelector('[data-testid="suggestion-accept"]')?.getAttribute("aria-pressed") ?? null,
          rows: document.querySelectorAll('[data-testid="suggestion"]').length,
          refused: document.querySelector('[data-testid="suggestion-refused"]')?.textContent ?? null,
          unchanged: store.graph.allEdges().length === before,
          tally: waiting?.tally ?? null,
          keyboard: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
        };
      });
      await asReader.close();
      const asKeeper = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      asKeeper.on("pageerror", (error) => errors.push(error.message));
      await asKeeper.goto(`${at("chrome-host")}/?face=${face}&tidy=1&vote=1`, { waitUntil: "load" });
      await asKeeper.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await asKeeper.waitForSelector('[data-testid="app-bar"] [data-testid="inbox-button"]', { state: "attached", timeout: 30_000 }).catch(() => {});
      const keeper = await asKeeper.evaluate(async () => {
        const button = await window.__inbox("for-you");
        if (!button) return null;
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="suggestion-accept"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        return {
          tally: document.querySelector('[data-testid="suggestion-tally"]')?.textContent ?? null,
          votes: document.querySelector('[data-testid="suggestion-accept"]')?.hasAttribute("aria-pressed") ?? null,
          withdraw: document.querySelector('[data-testid="suggestion-withdraw-vote"]') !== null,
        };
      });
      await asKeeper.keyboard.press("Escape");
      await asKeeper.close();
      const ok =
        reader !== null && reader.described === "Counts as your vote; somebody who may make it decides." && reader.said === "Your vote was recorded." && reader.pressed === "true" && reader.rows === 1 && reader.refused === null && reader.unchanged &&
        reader.tally !== null && reader.tally.for === 1 && reader.tally.against === 0 && reader.tally.mine === "for" && reader.keyboard !== "BODY" &&
        keeper !== null && keeper.tally === "1 for, 0 against" && keeper.votes === false && keeper.withdraw === false;
      votes[face] = { reader, keeper, ok };
    }
    report.checks.aSuggestionTakesAVoteFromAReaderAndShowsTheTallyToWhoMayDecide = { ...votes, ok: Object.values(votes).every((one) => one.ok) };
  }
  /*
   * ---- A proposal waits for its reviewer (f-proposals-for-review), on the routed face: Pat, a helper the policy lets propose a
   * rename and not make one, opens a task's page, where Rename is offered rather than struck through and its form's button reads
   * "Propose"; pressed, the task keeps its name, the change waits in the Suggested tray as "Proposed by you" with Withdraw rather than
   * a vote; and the keeper's accept makes it as the keeper, its lineage naming the proposal and Pat.
   */
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${at("chrome-host")}/?face=pages&proposer=1&path=/tasks/t-paint`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
    const act = page.locator('[data-testid="record-actions"] button[data-graview-act="rename"]').first();
    await act.waitFor({ timeout: 30_000 }).catch(() => {});
    const offered = (await act.count()) > 0;
    let proposed = null;
    if (offered) {
      await act.click();
      const form = page.locator('form[data-testid="form-rename"]');
      await form.waitFor({ timeout: 10_000 }).catch(() => {});
      const button = (await form.locator('[data-graview-part="submit"]').textContent().catch(() => null))?.trim() ?? null;
      await form.locator("input").first().fill("Paint the hall");
      await form.locator('[data-graview-part="submit"]').click();
      await page.waitForFunction(() => window.__tidying.suggestions(window.__handle.store).length > 0, null, { timeout: 10_000 }).catch(() => {});
      await page.evaluate(() => window.__inbox("for-you")).catch(() => {});
      await page.waitForSelector('[data-testid="proposals"] [data-testid="suggestion"]', { timeout: 10_000 }).catch(() => {});
      proposed = await page.evaluate(() => {
        const store = window.__handle.store;
        const [waiting] = window.__tidying.suggestions(store);
        const row = document.querySelector('[data-testid="proposals"] [data-testid="suggestion"]');
        const unchanged = store.graph.getNode("t-paint")?.label !== "Paint the hall";
        const said = { by: row?.querySelector('[data-testid="proposed-by"]')?.textContent ?? null, withdraw: row?.querySelector('[data-testid="proposal-withdraw"]') !== null, vote: row?.querySelector('[data-testid="suggestion-accept"]') !== null };
        const keeper = { kind: "human", id: "user-nora", name: "Nora", roles: ["keeper"] };
        const made = waiting ? window.__tidying.acceptSuggestion(store, waiting.id, { author: keeper }) : null;
        const op = made?.ops[0];
        return { unchanged, proposedBy: waiting?.lineage?.proposedBy ?? null, said, accepted: { label: store.graph.getNode("t-paint")?.label ?? null, author: op?.author?.id ?? null, lineage: op?.lineage ?? null, waiting: window.__tidying.suggestions(store).length } };
      });
      proposed = { button, ...proposed };
    }
    await page.close();
    const ok =
      offered && proposed !== null && proposed.button === "Propose" && proposed.unchanged && proposed.proposedBy === "user-pat" &&
      proposed.said.by === "Proposed by you:" && proposed.said.withdraw && !proposed.said.vote &&
      proposed.accepted.label === "Paint the hall" && proposed.accepted.author === "user-nora" && proposed.accepted.lineage?.proposedBy === "user-pat" && typeof proposed.accepted.lineage?.suggestion === "string" && proposed.accepted.waiting === 0;
    report.checks.aProposalWaitsForItsReviewer = { offered, proposed, ok };
  }
  /*
   * ---- A workflow's run is one suggestion that lists its changes and takes them one at a time (f-job-approvals), on both faces:
   * the row says the run as one, "Accept all" stands where Accept does, the changes open each in its act's own sentence with its own
   * Accept, and one accepted is made while the rest still wait in the same row — the keyboard never on <body>.
   */
  {
    const runs = {};
    for (const face of ["graview", "pages"]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${at("chrome-host")}/?face=${face}&run=1`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await page.waitForSelector('[data-testid="app-bar"] [data-testid="inbox-button"]', { state: "attached", timeout: 30_000 }).catch(() => {});
      const run = await page.evaluate(async () => {
        const button = await window.__inbox("for-you");
        if (!button) return null;
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="suggestion-items"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        const words = document.querySelector("[data-graview-suggestion-words]")?.textContent ?? "";
        const all = document.querySelector('[data-testid="suggestion-accept"]')?.textContent ?? null;
        const summary = document.querySelector('[data-testid="suggestion-items"] summary');
        summary?.click();
        await new Promise((done) => setTimeout(done, 100));
        const items = [...document.querySelectorAll('[data-testid="suggestion-item"]')].map((item) => item.firstElementChild?.textContent ?? "");
        const second = document.querySelectorAll('[data-testid="suggestion-item-accept"]')[1];
        const label = second?.getAttribute("aria-label") ?? null;
        second?.focus();
        second?.click();
        for (let turn = 0; turn < 50 && document.querySelectorAll('[data-testid="suggestion-item"]').length !== 2; turn++) await new Promise((done) => setTimeout(done, 50));
        const store = window.__handle.store;
        return {
          words,
          all,
          items,
          label,
          left: document.querySelectorAll('[data-testid="suggestion-item"]').length,
          rows: document.querySelectorAll('[data-testid="suggestion"]').length,
          archived: store.graph.getNode("t-shelves")?.$archived === true,
          untouched: store.graph.getNode("t-paint")?.$archived !== true,
          heard: document.querySelector('[data-testid="suggestion-heard"]')?.textContent ?? null,
          keyboard: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
        };
      });
      await page.keyboard.press("Escape");
      await page.close();
      const ok =
        run !== null && /^Set aside finished tasks suggests 3 tasks to archive$/.test(run.words.trim()) && run.all === "Accept all" && run.items.length === 3 && run.items.every((one) => /^Archive /.test(one)) &&
        run.label === `Accept: ${run.items[1]}` && run.left === 2 && run.rows === 1 && run.archived && run.untouched && run.heard === "Accepted that change; the rest still wait." && run.keyboard !== "BODY";
      runs[face] = { run, ok };
    }
    report.checks.aRunsSuggestionListsItsChangesAndTakesOneAtATime = { ...runs, ok: Object.values(runs).every((one) => one.ok) };
  }
  /*
   * ---- Suggestions about one record stand under its name (f-suggestions-grouped-by-record), on both faces: the task named once, a
   * link heading a list the keyboard reaches, each row saying only what differs with its own Yes, No and Later, and one answered
   * leaving the others under the name — the keyboard never on <body>.
   */
  {
    const grouped = {};
    for (const face of ["graview", "pages"]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${at("chrome-host")}/?face=${face}&byrecord=1`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await page.waitForSelector('[data-testid="app-bar"] [data-testid="inbox-button"]', { state: "attached", timeout: 30_000 }).catch(() => {});
      const said = await page.evaluate(async () => {
        const button = await window.__inbox("for-you");
        if (!button) return null;
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="suggestion-record-group"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        const group = document.querySelector('[data-testid="suggestion-record-group"]');
        if (!group) return null;
        const heading = group.querySelector('[data-testid="suggestion-record-heading"]');
        const link = heading?.querySelector('[data-testid="suggestion-record"]');
        const list = group.querySelector("ol");
        const rows = [...group.querySelectorAll('[data-testid="suggestion"]')];
        return {
          heading: { role: heading?.getAttribute("role") ?? null, text: heading?.textContent ?? null, record: link?.getAttribute("data-record") ?? null, labels: list?.getAttribute("aria-labelledby") === heading?.id },
          rows: rows.map((row) => row.querySelector("[data-graview-suggestion-words]")?.textContent ?? ""),
          buttons: rows.map((row) => ["suggestion-accept", "suggestion-decline", "suggestion-not-now"].every((id) => row.querySelector(`[data-testid="${id}"]`))),
          named: group.textContent.split("Redirect the post").length - 1,
        };
      });
      // The heading's link is reached from the keyboard, and Tab goes on into the rows under it.
      await page.focus('[data-testid="suggestion-record-heading"] [data-testid="suggestion-record"]').catch(() => {});
      const linkFocused = await page.evaluate(() => document.activeElement?.closest('[data-testid="suggestion-record-heading"]') !== null);
      await page.keyboard.press("Tab");
      const tabbedInto = await page.evaluate(() => document.activeElement?.closest('[data-testid="suggestion-record-group"] [data-testid="suggestion"]') !== null);
      const answered = await page.evaluate(async () => {
        const store = window.__handle.store;
        const before = store.graph.allEdges().length;
        document.querySelector('[data-testid="suggestion-record-group"] [data-testid="suggestion-accept"]')?.click();
        for (let turn = 0; turn < 50 && document.querySelectorAll('[data-testid="suggestion-record-group"] [data-testid="suggestion"]').length !== 2; turn++) await new Promise((done) => setTimeout(done, 50));
        return {
          rows: [...document.querySelectorAll('[data-testid="suggestion-record-group"] [data-testid="suggestion"] [data-graview-suggestion-words]')].map((one) => one.textContent),
          made: store.graph.allEdges().length === before + 1,
          keyboard: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
        };
      });
      await page.keyboard.press("Escape");
      await page.close();
      const ok =
        said !== null && said.heading.role === "heading" && said.heading.text === "Redirect the post" && said.heading.record === "t-post" && said.heading.labels &&
        JSON.stringify(said.rows) === JSON.stringify(["Wait for Give notice on the flat?", "Wait for Take down the shelves?", "Set aside?"]) && said.buttons.every(Boolean) && said.named === 1 &&
        linkFocused && tabbedInto &&
        JSON.stringify(answered.rows) === JSON.stringify(["Wait for Take down the shelves?", "Set aside?"]) && answered.made && answered.keyboard !== "BODY";
      grouped[face] = { said, linkFocused, tabbedInto, answered, ok };
    }
    report.checks.suggestionsAboutOneRecordStandUnderItsName = { ...grouped, ok: Object.values(grouped).every((one) => one.ok) };
  }
  /*
   * ---- The inbox opens on what needs you (f-inbox-needs-you-first), on both faces: the bell counts what asks something of this
   * person and not what has happened; it opens on For you wherever it was left; For you is Needs you and Updates; a broken rule is a
   * sentence with its fix, and no dot of its own; and a kind of suggestion stopped stays stopped, with its way back.
   */
  {
    const needs = {};
    for (const face of ["graview", "pages"]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${at("chrome-host")}/?face=${face}&needs=1`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await page.waitForSelector('[data-testid="app-bar"] [data-testid="inbox-button"]', { state: "attached", timeout: 30_000 }).catch(() => {});
      await page.waitForFunction(() => Number(document.querySelector('[data-testid="app-bar"] [data-testid="inbox-button"]')?.getAttribute("data-count")) >= 5, null, { timeout: 15_000 }).catch(() => {});
      const said = await page.evaluate(async () => {
        const wait = async (holds) => {
          for (let turn = 0; turn < 100 && !holds(); turn++) await new Promise((done) => setTimeout(done, 50));
          return holds();
        };
        const $ = (selector) => document.querySelector(selector);
        const button = $('[data-testid="app-bar"] [data-testid="inbox-button"]');
        if (!button) return null;
        const tabOf = () => $('[data-testid="inbox"]')?.getAttribute("data-tab") ?? null;
        const bell = { count: button.getAttribute("data-count"), badge: $('[data-testid="inbox-count"]')?.textContent ?? null, label: button.getAttribute("aria-label"), changes: Number(button.getAttribute("data-changes")) };
        button.click();
        await wait(() => $('[data-testid="inbox-tab-activity"]') && $('[data-testid="inbox-problem"]') && $('[data-testid="suggestion"]'));
        const opened = tabOf();
        const activityTab = $('[data-testid="inbox-tab-activity"]')?.textContent ?? null;
        const needsYou = $('[data-testid="inbox-needs-you"]');
        const updates = $('[data-testid="inbox-updates"]');
        const parts = {
          heads: [needsYou?.querySelector("h3")?.textContent ?? null, updates?.querySelector("h3")?.textContent ?? null],
          suggestions: needsYou?.querySelectorAll('[data-testid="suggestion"]').length ?? 0,
          grouped: needsYou?.querySelectorAll('[data-testid="suggestion-record-group"], [data-testid="suggestion-group"]').length ?? 0,
          problems: needsYou?.querySelectorAll('[data-testid="inbox-problem"]').length ?? 0,
          needsNotice: needsYou?.textContent.includes("Ada proposed a change to review") ?? false,
          news: updates?.textContent.includes("The newsletter went out") ?? false,
          newsInNeeds: needsYou?.textContent.includes("The newsletter went out") ?? true,
        };
        const row = $('[data-testid="inbox-problem"]');
        const rule = {
          words: row?.querySelector('[data-testid="inbox-problem-words"]')?.textContent ?? null,
          fixes: [...(row?.querySelectorAll('[data-testid="inbox-problem-fix"]') ?? [])].map((one) => one.textContent),
          dot: $('[data-testid="app-bar"] [data-testid="standing"]') !== null,
        };
        /* Left on Activity and put away, it opens on For you again. */
        $('[data-testid="inbox-tab-activity"]')?.click();
        await wait(() => tabOf() === "activity");
        const left = tabOf();
        button.click();
        await wait(() => !$('[data-testid="inbox"]'));
        button.click();
        await wait(() => $('[data-testid="inbox-problem"]'));
        const reopened = tabOf();
        /* A fix a press takes: the rule goes, the count with it, and the keyboard stays in the inbox. */
        const fix = [...document.querySelectorAll('[data-testid="inbox-problem-fix"]')].find((one) => /finish/i.test(one.textContent)) ?? $('[data-testid="inbox-problem-fix"]');
        const before = document.querySelectorAll('[data-testid="inbox-problem"]').length;
        fix?.focus();
        fix?.click();
        await wait(() => document.querySelectorAll('[data-testid="inbox-problem"]').length < before);
        await new Promise((done) => setTimeout(done, 50));
        const fixed = { rows: document.querySelectorAll('[data-testid="inbox-problem"]').length, count: button.getAttribute("data-count"), keyboard: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName, broken: window.__handle.store.violations().length };
        /* Stopping a kind: every suggestion of it goes, the app's own actor is refused it, and one undo brings it back. */
        const store = window.__handle.store;
        const asked = [{ name: "wait-for", args: { taskId: "t-keys", blockerId: "t-notice" } }];
        const rowOf = [...document.querySelectorAll('[data-testid="suggestion"]')].find((one) => /notice|Give notice|waits?/i.test(one.textContent) && one.querySelector('[data-testid="suggestion-stop-kind"]') && !/set aside|archive/i.test(one.textContent));
        const stop = rowOf?.querySelector('[data-testid="suggestion-stop-kind"]');
        const offered = stop?.textContent ?? null;
        stop?.focus();
        stop?.click();
        await wait(() => window.__tidying.suggestions(store).length === 1);
        await new Promise((done) => setTimeout(done, 50));
        const stopped = {
          offered,
          left: window.__tidying.suggestions(store).map((one) => one.calls[0].name),
          held: Boolean(window.__tidying.stoppedKind(store, asked)),
          heard: $('[data-testid="suggestion-heard"]')?.textContent ?? null,
          keyboard: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
          listed: await wait(() => $('[data-testid="suggestions-stopped"]')) ? $('[data-testid="suggestions-stopped"]').textContent : null,
        };
        $('[data-testid="inbox-tab-activity"]')?.click();
        await wait(() => $('[data-testid="diff-log"]'));
        const stopRow = [...document.querySelectorAll('[data-testid="diff-log"] li')].find((one) => /Stopped suggesting/.test(one.textContent));
        const undo = stopRow?.querySelector('[data-testid="undo-turn"]');
        stopped.row = stopRow?.querySelector("[data-graview-activity-words]")?.textContent ?? null;
        stopped.undo = undo?.textContent ?? null;
        stopped.asItWas = $('[data-testid="show-past"]')?.textContent ?? null;
        undo?.click();
        await wait(() => window.__tidying.suggestions(store).length === 3);
        stopped.back = window.__tidying.suggestions(store).length;
        stopped.heldAfter = Boolean(window.__tidying.stoppedKind(store, asked));
        return { bell, opened, activityTab, parts, rule, left, reopened, fixed, stopped };
      });
      await page.close();
      // Three suggestions, one host notice marked as needing them, and the rules broken: the seed's own, and the one this page made.
      const whole = said === null ? "" : String(4 + said.parts.problems);
      const counted = said !== null && said.parts.problems >= 2 && said.bell.count === whole && said.bell.badge === whole && said.bell.changes > 0 && /^Inbox — \d+ need you: 1 rule broken/.test(said.bell.label ?? "") && !/change/.test(said.bell.label ?? "") && /^Activity\d/.test(said.activityTab ?? "");
      const opens = said !== null && said.opened === "for-you" && said.left === "activity" && said.reopened === "for-you";
      const split = said !== null && said.parts.heads[0] === "Needs you" && said.parts.heads[1] === "Updates" && said.parts.suggestions === 3 && said.parts.grouped >= 1 && said.parts.problems >= 2 && said.parts.needsNotice && said.parts.news && !said.parts.newsInNeeds;
      const words = said !== null && /is done, but it waits for/.test(said.rule.words ?? "") && !/[=≠≥≤]|t-keys|nothing-done/.test(said.rule.words ?? "") && said.rule.fixes.length > 0 && !said.rule.dot && said.fixed.rows === said.parts.problems - 1 && said.fixed.broken === said.parts.problems - 1 && said.fixed.count === String(Number(whole) - 1) && said.fixed.keyboard !== "BODY";
      const stops =
        said !== null &&
        said.stopped.offered === "Don't suggest this kind of thing" &&
        JSON.stringify(said.stopped.left) === JSON.stringify(["archive-task"]) &&
        said.stopped.held &&
        /will not be suggested again/.test(said.stopped.heard ?? "") &&
        said.stopped.keyboard !== "BODY" &&
        /Stopped suggesting /.test(said.stopped.listed ?? "") &&
        /Stopped suggesting /.test(said.stopped.row ?? "") &&
        said.stopped.undo === "Undo" &&
        said.stopped.asItWas === "As it was" &&
        said.stopped.back === 3 &&
        !said.stopped.heldAfter;
      needs[face] = { said, counted, opens, split, words, stops };
    }
    const all = (claim) => ({ faces: Object.fromEntries(Object.entries(needs).map(([face, one]) => [face, one[claim]])), ok: Object.values(needs).every((one) => one[claim]) });
    report.checks.theBellCountsWhatNeedsYouAndNotWhatHasHappened = all("counted");
    report.checks.theInboxOpensOnForYouWhereverItWasLeft = all("opens");
    report.checks.forYouIsNeedsYouAndUpdates = all("split");
    report.checks.aBrokenRuleIsSaidInWordsWithItsFixAndNoDotOfItsOwn = all("words");
    report.checks.aKindOfSuggestionIsStoppedRememberedAndTakenBack = all("stops");
    report.inboxNeedsYou = needs;
  }
  /*
   * ---- A visitor is offered Sign in rather than a vote (f-votes-shared-seat), on both faces: the host's one shared signed-out seat
   * opens the tray and finds the host's "Sign in to vote" — a native button — where Accept and Decline were, before pressing
   * anything; pressing it asks the host, nothing is kept in the log, and the keyboard never lands on <body>.
   */
  {
    const offered = {};
    for (const face of ["graview", "pages"]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${at("chrome-host")}/?face=${face}&tidy=1&signedOut=1`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await page.waitForSelector('[data-testid="app-bar"] [data-testid="inbox-button"]', { state: "attached", timeout: 30_000 }).catch(() => {});
      const visitor = await page.evaluate(async () => {
        const button = await window.__inbox("for-you");
        if (!button) return null;
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="suggestion"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        const store = window.__handle.store;
        const signIn = document.querySelector('[data-testid="suggestion-sign-in"]');
        const seen = { tag: signIn?.tagName ?? null, said: signIn?.textContent ?? null, accept: document.querySelector('[data-testid="suggestion-accept"]') !== null, decline: document.querySelector('[data-testid="suggestion-decline"]') !== null };
        signIn?.focus();
        signIn?.click();
        await new Promise((done) => setTimeout(done, 50));
        return {
          ...seen,
          asked: window.__signedIn ?? 0,
          votesKept: store.log.all().filter((op) => op.vote !== undefined).length,
          keyboard: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
        };
      });
      await page.close();
      const ok = visitor !== null && visitor.tag === "BUTTON" && visitor.said === "Sign in to vote" && !visitor.accept && !visitor.decline && visitor.asked === 1 && visitor.votesKept === 0 && visitor.keyboard !== "BODY";
      offered[face] = { visitor, ok };
    }
    report.checks.aVisitorIsOfferedSignInRatherThanAVote = { ...offered, ok: Object.values(offered).every((one) => one.ok) };
  }
  /*
   * ---- The one menu says a visitor is not signed in, and offers the host's sign-in first where the person is said (f-profile-pane-says-
   * signed-out, f-one-menu-as-drawn), on both faces: the host's one shared signed-out seat finds the menu's control named "Not signed
   * in", opens it from the keyboard with the keyboard in the card, and reads "Not signed in" — no "Signed in as", no role line, never its
   * id or "A visitor" as a name; the person's part, open for a visitor, begins with the host's sign-in, Tab reaches it, Enter on it asks
   * the host once, and the keyboard never lands on <body>.
   */
  {
    const told = {};
    for (const face of ["graview", "pages"]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${at("chrome-host")}/?face=${face}&signedOut=1`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await page.waitForSelector('[data-testid="app-menu-open"]', { timeout: 30_000 });
      const button = await page.evaluate(() => document.querySelector('[data-testid="app-menu-open"]')?.getAttribute("aria-label") ?? null);
      await page.focus('[data-testid="app-menu-open"]');
      await page.keyboard.press("Enter");
      await page.waitForSelector('[data-testid="app-menu"] [data-testid="profile-sign-in"]', { timeout: 10_000 }).catch(() => {});
      await page.waitForTimeout(150);
      const opened = await page.evaluate(() => ({ on: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName ?? null, inTheMenu: document.querySelector('[data-testid="app-menu"]')?.contains(document.activeElement) ?? false }));
      for (let presses = 0; presses < 40; presses++) {
        if ((await page.evaluate(() => document.activeElement?.getAttribute("data-testid"))) === "profile-sign-in") break;
        await page.keyboard.press("Tab");
      }
      const seen = await page.evaluate(() => {
        const pane = document.querySelector('[data-testid="app-menu"]');
        const person = pane?.querySelector('[data-testid="app-menu-person"]');
        const text = pane?.textContent ?? "";
        const first = person && !person.hidden ? person.querySelector("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])") : null;
        return {
          notSignedIn: text.includes("Not signed in"),
          signedInAs: text.includes("Signed in as"),
          roleLine: text.includes("No role in particular") || text.includes("This app has no sign-in"),
          // Neither the seat's id nor "A visitor" said as who they are, here or in "Others here see you as a visitor".
          namedAsSomebody: /anonymous|A visitor/.test(text),
          first: first?.getAttribute("data-testid") ?? first?.textContent ?? null,
          said: pane?.querySelector('[data-testid="profile-sign-in"]')?.textContent ?? null,
          keyboard: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName ?? null,
        };
      });
      await page.keyboard.press("Enter");
      await page.waitForTimeout(150);
      const after = await page.evaluate(() => ({ asked: window.__signedIn ?? 0, keyboard: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName ?? null }));
      await page.close();
      const ok =
        seen.notSignedIn && !seen.signedInAs && !seen.roleLine && seen.first === "profile-sign-in" && seen.said === "Sign in to make changes" &&
        opened.inTheMenu && seen.keyboard === "profile-sign-in" && after.asked === 1 && after.keyboard !== "BODY" && !seen.namedAsSomebody &&
        /^Not signed in/.test(button ?? "") && !/anonymous|A visitor/.test(button ?? "");
      told[face] = { button, opened, seen, after, ok };
    }
    report.checks.theOneMenuSaysAVisitorIsNotSignedInAndOffersTheHostsSignInFirstWhereThePersonIsSaid = { ...told, ok: Object.values(told).every((one) => one.ok) };
  }
  /*
   * ---- "Not now" is one person's, and the tray says what tidying did while they were away, on both faces: the host hands what
   * whileAway() worked out; the tray says it in a line; Not now, pressed from the keyboard, hides the suggestion from this reader
   * alone — kept in this browser, nothing in the log, still waiting for everyone else — and the keyboard never lands on <body>.
   */
  {
    const notNow = {};
    for (const face of ["graview", "pages"]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${at("chrome-host")}/?face=${face}&tidy=1&away=1`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await page.waitForSelector('[data-testid="app-bar"] [data-testid="inbox-button"]', { state: "attached", timeout: 30_000 }).catch(() => {});
      const said = await page.evaluate(async () => {
        const button = await window.__inbox("for-you");
        if (!button) return null;
        const label = button.getAttribute("aria-label");
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="suggestion-not-now"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        const away = document.querySelector('[data-testid="while-away"]')?.textContent ?? null;
        const later = document.querySelector('[data-testid="suggestion-not-now"]');
        const hint = later ? (document.getElementById(later.getAttribute("aria-describedby") ?? "")?.textContent ?? null) : null;
        later?.focus();
        return { label, away, hint, focused: document.activeElement?.getAttribute("data-testid") ?? null, ops: window.__handle.store.log.length };
      });
      // Pressed as a keyboard presses it.
      await page.keyboard.press("Enter");
      await settled(page, { most: 300 });
      const after = await page.evaluate(() => {
        const store = window.__handle.store;
        const key = Object.keys(localStorage).find((one) => one.startsWith("graview:not-now:"));
        return {
          ops: store.log.length,
          stillWaitsForEveryone: window.__tidying.suggestions(store).length,
          kept: key ? JSON.parse(localStorage.getItem(key) ?? "[]").length : 0,
          rows: document.querySelectorAll('[data-testid="suggestion"]').length,
          button: document.querySelector('[data-testid="app-bar"] [data-testid="inbox-button"]')?.getAttribute("aria-label") ?? null,
          keyboard: document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
        };
      });
      await page.close();
      const ok =
        said !== null &&
        /^Inbox — 2 need you\b/.test(said.label ?? "") &&
        said.away === "One suggestion waiting · tidied 2 things while you were away." &&
        /until tomorrow/.test(said.hint ?? "") &&
        said.focused === "suggestion-not-now" &&
        after.ops === said.ops &&
        after.stillWaitsForEveryone === 1 &&
        after.kept === 1 &&
        after.rows === 0 &&
        // Put out of this reader's sight, it no longer waits for them: the bell counts it no more.
        /^Inbox — 1 needs you\b/.test(after.button ?? "") &&
        after.keyboard !== "BODY";
      notNow[face] = { said, after, ok };
    }
    report.checks.notNowIsOnePersonsAndTheTraySaysWhatWasDoneWhileTheyWereAway = { ...notNow, ok: Object.values(notNow).every((one) => one.ok) };
  }
  /*
   * ---- The Suggested tray never scrolls sideways (f-suggested-tray-overflow), on both faces at 320 px: a dozen suggestions on a
   * task whose name is 120 characters with no space wrap their sentences and basis lines, wrap their chip rows and cut the long
   * chip with an ellipsis and its whole name in its title — the panel and every row no wider than they are drawn, and the panel
   * inside the page.
   */
  {
    const crowded = {};
    for (const face of ["graview", "pages"]) {
      const page = await browser.newPage({ viewport: { width: 320, height: 720 } });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${at("chrome-host")}/?face=${face}&crowd=1`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await page.waitForSelector('[data-testid="app-bar"] [data-testid="inbox-button"]', { state: "attached", timeout: 30_000 }).catch(() => {});
      const said = await page.evaluate(async () => {
        const button = await window.__inbox("for-you");
        if (!button) return null;
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="suggestion"]'); turn++) await new Promise((done) => setTimeout(done, 50));
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const panel = document.querySelector('[data-testid="suggested"]');
        if (!panel) return null;
        const wide = (one) => one.scrollWidth > one.clientWidth;
        const rows = [...panel.querySelectorAll('[data-testid="suggestion"]')];
        const box = panel.getBoundingClientRect();
        // The long name, cut where it stands in the sentence and whole in its title (Roadmap f-suggestion-card-one-line).
        const long = [...panel.querySelectorAll('[data-testid="suggestion-record"]')].find((one) => (one.textContent ?? "").startsWith("@tanstack/"));
        return {
          rows: rows.length,
          panel: { scrollWidth: panel.scrollWidth, clientWidth: panel.clientWidth, left: Math.round(box.left), right: Math.round(box.right), page: innerWidth },
          wideRows: rows.filter(wide).map((row) => ({ scrollWidth: row.scrollWidth, clientWidth: row.clientWidth })),
          chip: long ? { title: long.getAttribute("title"), whole: long.textContent, width: Math.round(long.getBoundingClientRect().width), cut: long.scrollWidth >= long.clientWidth } : null,
        };
      });
      await page.close();
      const ok =
        said !== null &&
        said.rows >= 10 &&
        said.panel.scrollWidth <= said.panel.clientWidth &&
        said.wideRows.length === 0 &&
        said.panel.left >= 0 &&
        said.panel.right <= said.panel.page &&
        said.chip !== null &&
        said.chip.whole?.length === 120 && said.chip.title === `Go to ${said.chip.whole}` &&
        said.chip.width <= said.panel.clientWidth;
      crowded[face] = { said, ok };
    }
    report.checks.theSuggestedTrayNeverScrollsSideways = { ...crowded, ok: Object.values(crowded).every((one) => one.ok) };
  }
  /*
   * ---- Activity never scrolls sideways (FR-226, f-activity-panel-no-sideways-scroll), on both faces at 320 px: the same crowded
   * page's rename of a task to 120 characters with no space is a row whose sentence wraps, whose As it was and Undo stay inside
   * the panel, and whose record's name, words in the sentence since f-activity-reads-as-sentences, breaks with it and has its
   * whole name in its title — the panel and every row no wider than they are drawn, and the panel inside the page.
   */
  {
    const crowded = {};
    for (const face of ["graview", "pages"]) {
      const page = await browser.newPage({ viewport: { width: 320, height: 720 } });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${at("chrome-host")}/?face=${face}&crowd=1`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await page.waitForSelector('[data-testid="app-bar"] [data-testid="inbox-button"]', { state: "attached", timeout: 30_000 }).catch(() => {});
      const said = await page.evaluate(async () => {
        const button = await window.__inbox("activity");
        if (!button) return null;
        for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="diff-log"] > li'); turn++) await new Promise((done) => setTimeout(done, 50));
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const panel = document.querySelector('[data-testid="activity"]');
        if (!panel) return null;
        const wide = (one) => one.scrollWidth > one.clientWidth;
        const rows = [...panel.querySelectorAll('[data-testid="diff-log"] > li')];
        const box = panel.getBoundingClientRect();
        const inside = (one) => {
          const at = one.getBoundingClientRect();
          return at.left >= box.left - 1 && at.right <= box.right + 1;
        };
        const long = rows.find((row) => (row.textContent ?? "").includes("@tanstack/"));
        const chip = long ? [...long.querySelectorAll('[data-testid="activity-record"]')].find((one) => (one.textContent ?? "").startsWith("@tanstack/")) : null;
        return {
          rows: rows.length,
          panel: { scrollWidth: panel.scrollWidth, clientWidth: panel.clientWidth, left: Math.round(box.left), right: Math.round(box.right), page: innerWidth },
          wideRows: rows.filter(wide).map((row) => ({ scrollWidth: row.scrollWidth, clientWidth: row.clientWidth })),
          // The long row's words to press, each inside the panel: As it was and Undo (the record's name, a link in its sentence, is read as chip below).
          buttons: long ? [...long.querySelectorAll("button")].map((one) => ({ name: one.getAttribute("data-testid") ?? one.textContent, inside: inside(one) })) : [],
          chip: chip ? { title: chip.getAttribute("title"), whole: chip.textContent, width: Math.round(chip.getBoundingClientRect().width), inside: inside(chip) } : null,
          chips: long ? long.querySelectorAll('[data-graview-primitive="chip"]').length : null,
        };
      });
      await page.close();
      const ok =
        said !== null &&
        said.rows >= 1 &&
        said.panel.scrollWidth <= said.panel.clientWidth &&
        said.wideRows.length === 0 &&
        said.panel.left >= 0 &&
        said.panel.right <= said.panel.page &&
        said.buttons.length >= 2 &&
        said.buttons.every((one) => one.inside) &&
        said.chip !== null &&
        said.chip.whole?.length === 120 &&
        said.chip.title === `Go to ${said.chip.whole}` &&
        said.chips === 0 &&
        said.chip.inside &&
        said.chip.width <= said.panel.clientWidth;
      crowded[face] = { said, ok };
    }
    report.checks.activityNeverScrollsSideways = { ...crowded, ok: Object.values(crowded).every((one) => one.ok) };
  }
  /* ---- FR-75: a host speaks in the app's own notices */
  {
    const notices = {};
    for (const size of SIZES) {
      for (const colorScheme of ["light", "dark"]) {
        const page = await browser.newPage({ viewport: size, colorScheme });
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`${at("chrome-host")}/?face=graview`, { waitUntil: "load" });
        await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
        await settled(page, { most: 900 });
        const said = await theHostsNotices(page);
        await page.close();
        const drawn = (one) => one !== null && one.topLayer && one.onTop && one.inTheViewport && one.floatingPanel && one.contrast >= 4.5;
        notices[`${size.width}×${size.height} ${colorScheme}`] = {
          ...said,
          ok: drawn(said.banner) && drawn(said.toast) && said.aloud === "A newer version is available — reload when convenient. The app was changed — now version 4" && said.overTheProfile === true && said.toastGone && said.bannerStays && said.changedInPlace && said.alarm === "That change was refused." && said.cleared,
        };
      }
    }
    report.checks.aHostSpeaksInTheAppsOwnNotices = { ...notices, ok: Object.values(notices).every((one) => one.ok) };
  }
  /* ---- FR-236: no notice carries a side accent; FR-237: an error toast the framework raised offers the host's Report this */
  {
    const accents = {};
    const reporting = {};
    /* The framework's own error toast: a tidying the host refused — Hide on the list's place, with a host that refuses every change to the declaration. */
    const refused = async (page) => {
      const standing = page.locator('[data-testid="app-places-standing"] [aria-current="page"]');
      const stands = (await standing.count()) > 0 && (await standing.first().isVisible());
      await (stands ? standing.first() : page.locator('[data-testid="app-places-open"]').first()).click({ button: "right" });
      const row = page.locator('[data-testid="context-menu"] [data-menu-item="hide-list"]');
      // The face's own rows wait behind More…, as a person finds them.
      await page.locator('[data-testid="context-menu"]').waitFor({ timeout: 10_000 }).catch(() => {});
      await unfold(page);
      const offered = await row.waitFor({ timeout: 10_000 }).then(() => true, () => false);
      if (offered) await row.click();
      const toast = page.locator('[data-testid="notices-toasts"] [data-testid="notice"][data-tone="bad"]');
      const said = await toast.first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
      return { offered, said };
    };
    for (const colorScheme of ["light", "dark"]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${at("chrome-host")}/?face=pages&path=/tasks&refuse=1&report=1`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await settled(page, { most: 600 });
      /* The host's banner and a toast of every tone, beside the framework's own error toast. */
      await page.evaluate(() => {
        window.__handle.notify({ kind: "banner", tone: "warn", sentence: "Offline — changes will be sent when you reconnect.", action: { label: "Retry", onSelect: () => {} } });
        for (const tone of ["info", "good", "warn", "bad"]) window.__handle.notify({ kind: "toast", tone, sentence: `A ${tone} toast from the host.`, timeout: false });
      });
      const raised = await refused(page);
      await settled(page, { most: 300 });
      /* FR-236: no element in a toast or a banner has a border on its left wider than its other sides. */
      const sides = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('[data-testid="notice"]')];
        const wide = [];
        for (const card of cards) {
          for (const element of [card, ...card.querySelectorAll("*")]) {
            const style = getComputedStyle(element);
            const [left, right, top, bottom] = [style.borderLeftWidth, style.borderRightWidth, style.borderTopWidth, style.borderBottomWidth].map((one) => parseFloat(one) || 0);
            if (left > Math.max(right, top, bottom)) wide.push(`${element.tagName.toLowerCase()}${element.getAttribute("data-testid") ? `[${element.getAttribute("data-testid")}]` : ""} ${left}px left, ${right}/${top}/${bottom}`);
          }
        }
        const chips = cards.map((card) => card.querySelector('[data-testid="notice-chip"]')).filter(Boolean);
        return { cards: cards.length, tones: cards.map((card) => card.getAttribute("data-tone")).sort(), chips: chips.length, chipsHidden: chips.every((chip) => chip.getAttribute("aria-hidden") === "true"), wide };
      });
      const readable = await noticeLooks(page, "toast");
      accents[colorScheme] = { ...raised, ...sides, contrast: readable?.contrast ?? null, ok: raised.offered && raised.said && sides.cards === 6 && sides.chips === 6 && sides.chipsHidden && sides.wide.length === 0 && (readable?.contrast ?? 0) >= 4.5 };
      if (colorScheme === "light") {
        /* FR-237: a native button named for the toast, the toast held while it has focus, the report handed to the host, and the toast gone once focus has moved on and its time runs out. */
        const button = page.locator('[data-testid="notice-report"]');
        const drawn = await button.first().waitFor({ timeout: 5_000 }).then(() => true, () => false);
        const named = drawn ? await button.first().evaluate((one) => ({ tag: one.tagName, label: one.getAttribute("aria-label"), text: one.textContent })) : null;
        if (drawn) await button.first().focus();
        // Measured on purpose: the claim is that the toast outlasts its time while it has focus, so the whole time is waited out.
        await page.waitForTimeout(7_500);
        const held = await page.evaluate(() => document.querySelector('[data-testid="notice-report"]') !== null && document.activeElement?.getAttribute("data-testid") === "notice-report");
        if (drawn) await page.keyboard.press("Enter");
        await page.waitForTimeout(200);
        const handed = await page.evaluate(() => ({ reports: window.__reports ?? [], version: window.__version, stillThere: document.querySelector('[data-testid="notice-report"]') !== null }));
        await page.evaluate(() => document.querySelector('[data-testid="app-menu-open"]')?.focus());
        // Gone once its time runs out: waited for, no longer than the time it was given before.
        await page.waitForFunction(() => document.querySelector('[data-testid="notice-report"]') === null, null, { timeout: 7_500 }).catch(() => {});
        const gone = await page.evaluate(() => document.querySelector('[data-testid="notice-report"]') === null);
        const report0 = handed.reports[0] ?? null;
        reporting.withTheHook = {
          drawn, named, held, handed: report0, stillThere: handed.stillThere, gone,
          ok: drawn && named?.tag === "BUTTON" && named.label === "Report this: The app could not be changed: the host is holding it while a repair is checked." && named.text === "Report this" && held && handed.reports.length === 1 && report0.message === "The app could not be changed: the host is holding it while a repair is checked." && report0.place === "tasks" && report0.record === undefined && report0.version === handed.version && handed.stillThere && gone,
        };
      }
      await page.close();
    }
    /* Without the hook, the same toast carries no button; and the host's own error toast never does. */
    {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${at("chrome-host")}/?face=pages&path=/tasks&refuse=1`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
      await settled(page, { most: 600 });
      const raised = await refused(page);
      await settled(page, { most: 300 });
      const without = await page.evaluate(() => ({ toasts: document.querySelectorAll('[data-testid="notices-toasts"] [data-testid="notice"]').length, buttons: document.querySelectorAll('[data-testid="notice-report"]').length }));
      reporting.withoutTheHook = { ...raised, ...without, ok: raised.offered && raised.said && without.toasts >= 1 && without.buttons === 0 };
      await page.close();
    }
    report.checks.noticesCarryNoSideAccent = { ...accents, ok: Object.values(accents).every((one) => one.ok) };
    report.checks.anErrorToastOffersTheHostsReport = { ...reporting, ok: Object.values(reporting).every((one) => one.ok) };
  }
  /* ---- One bar on the scene, the whole-page Shell's and the embed's: the same parts under the same ids, one row */
  {
    const bars = {};
    const readBar = (page) =>
      page.evaluate(() => {
        const bar = document.querySelector('[data-testid="app-bar"]');
        if (!bar) return null;
        // The bar's own parts: not what its panes hold (the one menu holds what the host and the app put there) nor what Activity holds.
        const ids = [...bar.querySelectorAll("[data-testid]")].filter((el) => !el.closest('[data-testid="app-menu"], .graview-bar-own')).map((el) => el.getAttribute("data-testid"));
        const row = bar.getBoundingClientRect();
        const parts = [...bar.querySelectorAll(".graview-bar-row > *, .graview-bar-tools > *, .graview-bar-own > *")].filter((el) => el.getBoundingClientRect().width > 0);
        return {
          // The places stand or fold by the room and by the one you are on; the rest of the bar is the same bar.
          // And the ways past the bar (`skip-*`) are the face's, not the bar's: the Shell's scene says where they go, an embed's host page has its own.
          // Nor are the host's own buttons (FR-227): this host gives the embed two, and the Shell's todo none.
          // Nor is a host's Share (f-app-bar-calm): this host gives one, the Shell's todo none.
          ids: ids.filter((id) => !id.startsWith("app-place") && !id.startsWith("inbox-") && !id.startsWith("skip-") && !id.startsWith("host-bar-action") && !id.startsWith("app-share")),
          places: [...document.querySelectorAll('[data-testid^="app-place-scene:"]')].map((el) => el.getAttribute("data-place-path")).sort(),
          inbox: bar.querySelector('[data-testid="inbox-button"]') !== null,
          // One inbox, and none of the two words it took the place of (f-app-bar-calm).
          noSuggestedOrActivity: bar.querySelector('[data-testid="suggested-button"], [data-testid="activity-button"]') === null,
          inboxBeforeStanding: (() => {
            const all = [...bar.querySelectorAll("[data-testid]")].map((el) => el.getAttribute("data-testid"));
            return !all.includes("inbox-button") || !all.includes("standing") || all.indexOf("inbox-button") < all.indexOf("standing");
          })(),
          height: Math.round(row.height),
          oneRow: parts.every((el) => { const box = el.getBoundingClientRect(); return box.top >= row.top - 1 && box.bottom <= row.bottom + 1; }),
          oldBar: ["wordmark", "backtrack", "pages-link", "places"].filter((id) => document.querySelector(`[data-testid="${id}"]`) !== null),
        };
      });
    for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      for (const colorScheme of ["light", "dark"]) {
        const page = await browser.newPage({ viewport: size, colorScheme });
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`${at("todo")}/scene/?today=2026-09-01&fresh=1`, { waitUntil: "load" });
        await page.waitForFunction(() => "__todoReady" in window, null, { timeout: 60_000 });
        await settled(page, { most: 900 });
        const shell = await readBar(page);
        await page.goto(`${at("chrome-host")}/?face=graview`, { waitUntil: "load" });
        await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
        await settled(page, { most: 900 });
        const embed = await readBar(page);
        await page.close();
        // The places are each app's registry's (the Shell's todo registers its own lenses), so they are said, not compared.
        const same = shell !== null && embed !== null && JSON.stringify(shell.ids) === JSON.stringify(embed.ids);
        bars[`${size.width}×${size.height} ${colorScheme}`] = {
          shell,
          embed,
          ok: same && [shell, embed].every((one) => one.height <= 48 && one.oneRow && one.oldBar.length === 0 && one.inboxBeforeStanding && one.noSuggestedOrActivity && one.places.length > 0),
        };
      }
    }
    report.checks.theShellAndAnEmbedWearOneBarOnTheScene = { ...bars, ok: Object.values(bars).every((one) => one.ok) };
  }
  /*
   * ---- The bar, calmer (f-app-bar-calm), on both faces of the hosted todo — filled as Graview Cloud fills it (`calm=1`) — and on the
   * whole-page Shell and the routed face of the todo example, at a desk's, a laptop's, a tablet's and a phone's width, in both schemes:
   * the app's name opens an app menu that holds the scene and the pages, the host's rows and the scheme choice; one inbox, a bell with
   * one count, opens on three tabs; the host's Share says in a sentence who can open the app, with the way to change it; a host's
   * button drawn as its mark alone is named by its label; Find is a box where there is room and the magnifier sooner; and the bar
   * holds still, one row, nothing on it over anything else and nothing past its end.
   */
  {
    const WIDTHS = QUICK ? [1440, 390] : [1440, 1024, 768, 390];
    const SCHEMES = QUICK ? ["light"] : ["light", "dark"];
    /** The bar as drawn: each control on its row, where it is, and whether any stands over another or past the bar's end. */
    const geometry = (page) =>
      page.evaluate(() => {
        const bar = document.querySelector('[data-testid="app-bar"]');
        if (!bar) return null;
        const box = bar.getBoundingClientRect();
        const row = bar.querySelector(".graview-bar-row").getBoundingClientRect();
        const away = '[data-testid="app-menu"], [data-testid="app-places"], [data-testid="here-list"], [data-testid="host-bar-actions"], [data-testid="app-share"], [data-testid="inbox"], [data-testid="problems"], .graview-bar-ruler, [hidden]';
        const controls = [...bar.querySelectorAll(".graview-bar-row :is(button, a, input)")].filter((el) => {
          if (el.closest(away) || (el.getAttribute("data-testid") ?? "").startsWith("skip-")) return false;
          const at = el.getBoundingClientRect();
          return at.width > 1 && at.height > 1 && getComputedStyle(el).visibility !== "hidden";
        });
        const named = (el) => el.getAttribute("data-testid") ?? el.getAttribute("aria-label") ?? el.tagName.toLowerCase();
        const rects = controls.map((el) => ({ el, at: el.getBoundingClientRect() }));
        const overlaps = [];
        for (let a = 0; a < rects.length; a++)
          for (let b = a + 1; b < rects.length; b++) {
            const [one, two] = [rects[a], rects[b]];
            if (one.el.contains(two.el) || two.el.contains(one.el)) continue;
            const x = Math.min(one.at.right, two.at.right) - Math.max(one.at.left, two.at.left);
            const y = Math.min(one.at.bottom, two.at.bottom) - Math.max(one.at.top, two.at.top);
            if (x > 1 && y > 1) overlaps.push(`${named(one.el)} × ${named(two.el)}`);
          }
        // The person's indicator may stand just outside a pill that stops short of it (f-one-menu-as-drawn): inside the window, on the row's line.
        const outside = rects.filter(({ el, at }) => at.top < row.top - 1 || at.bottom > row.bottom + 1 || at.left < box.left - 1 || at.right > (el.getAttribute("data-testid") === "app-menu-open" ? document.documentElement.clientWidth : box.right) + 1).map(({ el }) => named(el));
        const shown = (id) => {
          const el = bar.querySelector(`[data-testid="${id}"]`);
          return el !== null && el.getBoundingClientRect().width > 1;
        };
        return {
          height: Math.round(bar.getBoundingClientRect().height),
          controls: rects.map(({ el, at }) => `${named(el)}@${Math.round(at.left)},${Math.round(at.width)}`),
          overlaps,
          outside,
          findBox: shown("app-find"),
          inbox: shown("inbox-button"),
          appMenu: shown("app-menu-open"),
        };
      });
    /** A popover's pane, said against the viewport: inside it, and whether the keyboard went in. */
    const paneSaid = (page, testid) =>
      page.evaluate((id) => {
        const pane = document.querySelector(`[data-testid="${id}"]`);
        if (!pane || pane.hidden) return null;
        const at = pane.getBoundingClientRect();
        return { inTheViewport: at.left >= -1 && at.top >= -1 && at.right <= document.documentElement.clientWidth + 1 && at.bottom <= innerHeight + 1, keyboardIn: pane.contains(document.activeElement), width: Math.round(at.width) };
      }, testid);
    const stillness = {};
    const menus = {};
    const schemes = {};
    const inboxes = {};
    const shares = {};
    const iconOnly = {};
    const finds = {};
    const typings = {};
    const indicators = {};
    for (const width of WIDTHS) {
      const height = width < 500 ? 844 : 900;
      for (const colorScheme of SCHEMES) {
        const where = [
          ...["graview", "pages"].map((face) => ({ name: `the embed's ${face === "graview" ? "Graview" : "pages"}`, hosted: true, face, url: `${at("chrome-host")}/?face=${face}&calm=1&tidy=1&company=1`, ready: (page) => page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 }) })),
          { name: "the Shell", hosted: false, url: `${at("todo")}/scene/?today=2026-09-01&fresh=1&theme=${colorScheme}`, ready: (page) => page.waitForFunction(() => "__todoReady" in window, null, { timeout: 60_000 }) },
          { name: "the routed face", hosted: false, url: `${at("todo")}/?today=2026-09-01&fresh=1&theme=${colorScheme}`, ready: (page) => page.waitForSelector('[data-testid="app-bar"]', { timeout: 60_000 }) },
        ];
        for (const place of where) {
          const key = `${place.name} ${width} ${colorScheme}`;
          const page = await browser.newPage({ viewport: { width, height }, colorScheme });
          page.on("pageerror", (error) => errors.push(error.message));
          await page.goto(place.url, { waitUntil: "load" });
          await place.ready(page);
          await settled(page, { most: 1200 });
          /* The bar holds still: drawn the same a moment later, one row of at most 48 px, nothing over anything, nothing past its end. */
          const first = await geometry(page);
          // Measured on purpose: "holds still" is the same geometry read twice, a moment apart.
          await page.waitForTimeout(700);
          const again = await geometry(page);
          stillness[key] = {
            first,
            still: first !== null && again !== null && JSON.stringify(first.controls) === JSON.stringify(again.controls),
            ok: first !== null && again !== null && JSON.stringify(first.controls) === JSON.stringify(again.controls) && first.height <= 48 && first.overlaps.length === 0 && first.outside.length === 0,
          };
          /* The person's indicator (Graview HQ feature:f-indicator-bigger-tile-no-dot): shape B's tile alone, no dot, about 26px tall and filling the drawing, its control a tool's size and pressed across 44 by 44 around it. */
          const shape = await page.evaluate(indicatorShape, '[data-testid="app-bar"] [data-testid="app-menu-open"]');
          indicators[key] = { shape, ok: isTheTileAlone(shape) };
          /*
           * SEARCH, THEN CHAT, STAND IN THE BAR JUST LEFT OF THE PERSON'S INDICATOR (Graview HQ feature:f-search-box-beside-the-indicator, feature:f-chat-beside-the-indicator), on
           * every face and at every width: a box 30px tall where the bar has room, a magnifier a tool's size pressed across 44 by 44
           * below 900px; on the row's middle beside the indicator, Chat alone between them, a tool's size, and none of the app's nav around it.
           */
          const beside = await page.evaluate(() => {
            const bar = document.querySelector('[data-testid="app-bar"]');
            const mark = bar?.querySelector('[data-testid="app-menu-open"]');
            if (!bar || !mark) return null;
            const visible = (el) => el && el.getBoundingClientRect().width > 1 && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden";
            const box = bar.querySelector('[data-testid="app-find"] input');
            const magnifier = bar.querySelector('[data-testid="app-find-open"]');
            const search = visible(box) ? box : visible(magnifier) ? magnifier : null;
            if (!search) return { search: null };
            const at = search.getBoundingClientRect();
            const them = mark.getBoundingClientRect();
            const middle = (r) => r.top + r.height / 2;
            const between = [...bar.querySelectorAll(".graview-bar-row :is(a, button, input)")].filter((el) => el !== search && el !== mark && visible(el) && !el.closest('[data-testid="app-menu"], [hidden], .graview-bar-ruler') && el.getBoundingClientRect().left >= at.right - 1 && el.getBoundingClientRect().right <= them.left + 1).map((el) => el.getAttribute("data-testid") ?? el.getAttribute("aria-label"));
            const talk = bar.querySelector('[data-testid="talk-open"]')?.getBoundingClientRect() ?? null;
            // A finger's 44 by 44 around the magnifier lands on it.
            const cx = at.left + at.width / 2;
            const cy = middle(at);
            const reach = search === magnifier ? [[0, -20], [0, 20], [-20, 0], [18, 0]].every(([dx, dy]) => magnifier.contains(document.elementFromPoint(cx + dx, cy + dy))) : null;
            return {
              search: search === box ? "box" : "magnifier",
              label: search.getAttribute("aria-label"),
              role: search === box ? (box.getAttribute("role") ?? (box.type === "search" ? "searchbox" : box.type)) : "button",
              height: Math.round(at.height),
              width: Math.round(at.width),
              chat: talk ? { gap: Math.round(talk.left - at.right), toTheMark: Math.round(them.left - talk.right), width: Math.round(talk.width), height: Math.round(talk.height), offMiddle: Math.round(Math.abs(middle(talk) - middle(them))) } : null,
              gap: Math.round(them.left - at.right),
              markLeft: them.left,
              offMiddle: Math.round(Math.abs(middle(at) - middle(them))),
              fromTheTop: Math.round(at.top - bar.getBoundingClientRect().top),
              between,
              inTheNav: Boolean(search.closest(".graview-bar-mid, .graview-bar-app, .graview-nav-side, .graview-bar-views, [data-testid=app-places-standing]")),
              reach,
            };
          });
          /* Typed into as a person reaches it — the box pressed, or the magnifier and then the box — it finds a record; Escape twice empties it and gives the keyboard back. */
          let typed = null;
          if (beside?.search) {
            if (beside.search === "magnifier") await page.locator('[data-testid="app-bar"] [data-testid="app-find-open"]').click();
            else await page.locator('[data-testid="app-bar"] [data-testid="app-find"] input').click();
            await settled(page, { most: 300 });
            const opened = await page.evaluate((was) => ({
              // The indicator stands where it stood, whole in the bar, as the box is used.
              markMoved: Math.round(Math.abs(document.querySelector('[data-testid="app-bar"] [data-testid="app-menu-open"]').getBoundingClientRect().left - was)),
              markInTheBar: document.querySelector('[data-testid="app-bar"] [data-testid="app-menu-open"]').getBoundingClientRect().right <= document.querySelector('[data-testid="app-bar"]').getBoundingClientRect().right,
              finding: document.querySelector('[data-testid="app-bar"]')?.hasAttribute("data-finding") ?? false,
              typing: Boolean(document.activeElement?.closest('[data-testid="app-find"]')),
              wide: Math.round(document.querySelector('[data-testid="app-find"]')?.getBoundingClientRect().width ?? 0),
            }), beside.markLeft);
            const over = await geometry(page);
            await page.keyboard.type("deposit", { delay: 30 });
            const found = await page
              .waitForFunction(
                () => [...document.querySelectorAll('[data-testid="search-hit"][data-about="node"], [data-testid="find-list"] [role="option"]')].some((one) => /deposit/i.test(one.textContent ?? "")),
                undefined,
                { timeout: 8_000 },
              )
              .then(() => true, () => false);
            await page.keyboard.press("Escape");
            await page.keyboard.press("Escape");
            await settled(page, { most: 300 });
            typed = {
              ...opened,
              overlaps: over?.overlaps ?? null,
              found,
              emptied: await page.evaluate(() => (document.querySelector('[data-testid="app-find"] input')?.value ?? "") === ""),
              back: await page.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName),
              closed: await page.evaluate(() => !document.querySelector('[data-testid="app-bar"]')?.hasAttribute("data-finding")),
            };
          }
          const wide = width >= 900;
          // Chat is the routed face's: the scene drawn on its own offers none, and the search stands beside the indicator there.
          const talks = place.face === "pages" || place.name === "the routed face";
          finds[key] = {
            beside,
            typed,
            ok:
              beside !== null &&
              beside.search === (wide ? "box" : "magnifier") &&
              Boolean(beside.label) &&
              (beside.search === "magnifier" ? beside.reach === true : beside.role === "searchbox" || beside.role === "combobox") &&
              beside.height >= 28 &&
              beside.height <= 32 &&
              beside.fromTheTop >= 4 &&
              beside.offMiddle <= 2 &&
              (talks
                ? beside.chat !== null &&
                  [beside.chat.gap, beside.chat.toTheMark].every((gap) => gap >= 0 && gap <= 16) &&
                  [beside.chat.width, beside.chat.height].every((size) => size >= 28 && size <= 32) &&
                  beside.chat.offMiddle <= 2 &&
                  beside.between.join() === "talk-open"
                : beside.chat === null && beside.gap >= 0 && beside.gap <= 16 && beside.between.length === 0) &&
              !beside.inTheNav,
          };
          typings[key] = {
            typed,
            ok:
              typed !== null &&
              typed.typing &&
              typed.markMoved <= 1 &&
              typed.markInTheBar &&
              typed.finding === !wide &&
              typed.wide >= Math.min(160, width - 120) &&
              typed.overlaps?.length === 0 &&
              typed.found &&
              typed.emptied &&
              typed.closed &&
              typed.back !== "BODY" &&
              (wide || typed.back === "app-find-open"),
          };
          if (place.hosted) {
            /*
             * The one menu (f-one-menu-as-drawn), a card reached by the keyboard from the one control at the bar's right end, the
             * person's indicator: the keyboard goes into it, on its first control; the app's part (Scene and Pages, the one drawn
             * pressed; the host's items about the app; the scheme, System chosen) and then the host's part, headed by the host's name
             * (its card, This workspace's items, then its own), each named by its head; Search and the host's search beyond in the
             * host's part; no second menu anywhere on the bar; and on a phone the same card, as a sheet.
             */
            const control = await page.evaluate(() => {
              const bar = document.querySelector('[data-testid="app-bar"]');
              const row = bar.querySelector(".graview-bar-row");
              const shown = [...row.querySelectorAll("button, a, input")].filter((el) => el.getBoundingClientRect().width > 1 && !el.closest('[data-testid="app-menu"], [hidden]'));
              const last = shown.at(-1);
              return {
                controls: bar.querySelectorAll('[data-testid="app-menu-open"]').length,
                atTheEnd: last?.getAttribute("data-testid") === "app-menu-open",
                // The person's indicator, the same on every page whatever the host: the host's mark heads its part of the card instead.
                mark: bar.querySelector('[data-testid="app-menu-open"] [data-testid="profile-mark"] svg[data-graview-indicator]') !== null,
                // The menus it took the place of: the chevron beside the name and the person's own button.
                second: document.querySelectorAll('[data-testid="profile-button"], [data-testid="profile"], .graview-bar-app [aria-haspopup]').length,
                expanded: bar.querySelector('[data-testid="app-menu-open"]')?.getAttribute("aria-expanded") ?? null,
              };
            });
            await page.locator('[data-testid="app-menu-open"]').focus();
            await page.keyboard.press("Enter");
            await page.waitForSelector('[data-testid="app-menu"] [data-testid="app-face-scene"]', { timeout: 10_000 }).catch(() => {});
            const menu = await page.evaluate(() => {
              const pane = document.querySelector('[data-testid="app-menu"]');
              if (!pane || pane.hidden) return null;
              const named = (el) => el.getAttribute("aria-label") ?? (el.getAttribute("aria-labelledby") ? document.getElementById(el.getAttribute("aria-labelledby"))?.textContent?.trim() : null) ?? null;
              return {
                name: document.querySelector('[data-testid="app-menu-open"]')?.getAttribute("aria-label") ?? null,
                paneName: named(pane),
                parts: [...pane.querySelectorAll("[data-menu-part]")].map((one) => `${one.getAttribute("data-menu-part")}: ${named(one)}`),
                keyboard: document.activeElement?.getAttribute("data-testid") ?? null,
                firstControl: pane.querySelector("button, a[href], input")?.getAttribute("data-testid") ?? null,
                sheet: pane.hasAttribute("data-sheet"),
                faces: [...pane.querySelectorAll('[data-testid^="app-face-"]')].map((one) => `${one.textContent}${one.getAttribute("aria-pressed") === "true" ? " (pressed)" : ""}`),
                rows: [...pane.querySelectorAll('[data-testid="app-menu-host-items"] [data-testid="app-menu-item"]')].map((one) => one.textContent),
                card: [...pane.querySelectorAll('[data-testid="app-menu-card"] [data-testid="app-menu-item"]')].map((one) => one.textContent),
                elsewhere: [...pane.querySelectorAll('[data-testid="app-menu-part-host"] [data-testid="app-menu-item"]')].map((one) => one.textContent),
                searches: [...pane.querySelectorAll('[data-testid="app-menu-part-host"] [data-testid^="app-menu-search-"]')].map((one) => one.textContent),
                scheme: [...pane.querySelectorAll('[data-testid^="app-menu-scheme-"]')].map((one) => `${one.textContent}${one.getAttribute("aria-pressed") === "true" ? " (pressed)" : ""}`),
              };
            });
            const pane = await paneSaid(page, "app-menu");
            /* The host's search beyond this app, one press away: handed to the host, which opens its own. */
            let searched = null;
            const beyond = page.locator('[data-testid="app-menu"] [data-testid="app-menu-search-beyond"]');
            if (await beyond.count()) {
              await beyond.focus();
              await page.keyboard.press("Enter");
              await page.waitForTimeout(100);
              searched = await page.evaluate(() => ({ handed: window.__searched ?? [] }));
              // A row pressed puts the menu away, as the host's search does: open it again by the keyboard, onto its search.
              await closeAll(page);
              await page.locator('[data-testid="app-menu-open"]').focus();
              await page.keyboard.press("Enter");
              await page.waitForSelector('[data-testid="app-menu"] [data-testid="app-menu-display"]', { timeout: 10_000 }).catch(() => {});
            }
            /*
             * The scheme, picked by the keyboard alone (f-scheme-choice-mount): Tab from where the menu put the keyboard to Display,
             * Enter to open it in place, Tab on to Dark, then Enter, and the host's onChoose hears "dark". The host keeps the choice, so System stays pressed until the host hands the
             * embed the new one with `setSchemeChoice`, and then Dark is the one pressed.
             */
            const reached = [];
            for (let step = 0; step < 30; step++) {
              const on = await page.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? null);
              reached.push(on);
              if (on === "app-menu-scheme-dark") break;
              if (on === "app-menu-display" && (await page.evaluate(() => document.activeElement?.getAttribute("aria-expanded"))) === "false") await page.keyboard.press("Enter");
              await page.keyboard.press("Tab");
            }
            const byKeyboard = reached.at(-1) === "app-menu-scheme-dark";
            if (byKeyboard) await page.keyboard.press("Enter");
            const chosen = await page.evaluate(() => window.__schemeChosen ?? null);
            const pressedNow = () =>
              page.evaluate(() => [...document.querySelectorAll('[data-testid="app-menu"] [data-testid^="app-menu-scheme-"]')].map((one) => `${one.textContent}${one.getAttribute("aria-pressed") === "true" ? " (pressed)" : ""}`));
            const beforeTheHost = await pressedNow();
            await page.evaluate(() => window.__handle.setSchemeChoice({ value: window.__schemeChosen, onChoose: (value) => { window.__schemeChosen = value; } }));
            await page.waitForTimeout(100);
            const afterTheHost = await pressedNow();
            schemes[key] = {
              byKeyboard,
              chosen,
              beforeTheHost,
              afterTheHost,
              ok:
                byKeyboard && chosen === "dark" &&
                JSON.stringify(beforeTheHost) === JSON.stringify(["System (pressed)", "Light", "Dark"]) &&
                JSON.stringify(afterTheHost) === JSON.stringify(["System", "Light", "Dark (pressed)"]),
            };
            /* And the other face is one press from it. */
            let switched = null;
            if (width === 1440 && colorScheme === "light") {
              const other = place.face === "pages" ? "scene" : "pages";
              if (!(await page.locator('[data-testid="app-menu"]:not([hidden])').count())) await page.locator('[data-testid="app-menu-open"]').click();
              await page.waitForSelector(`[data-testid="app-face-${other}"]`, { timeout: 10_000 }).catch(() => {});
              await page.locator(`[data-testid="app-face-${other}"]`).click().catch(() => {});
              await settled(page, { most: 1500 });
              await page.locator('[data-testid="app-menu-open"]').click();
              await page.waitForSelector(`[data-testid="app-face-${other}"]`, { timeout: 10_000 }).catch(() => {});
              switched = await page.evaluate((one) => document.querySelector(`[data-testid="app-face-${one}"]`)?.getAttribute("aria-pressed") === "true", other);
            }
            await closeAll(page);
            const current = place.face === "pages" ? "Pages (pressed)" : "Scene (pressed)";
            menus[key] = {
              control,
              menu,
              pane,
              searched,
              chosen,
              switched,
              ok:
                control.controls === 1 && control.atTheEnd && control.mark && control.second === 0 && control.expanded === "false" &&
                menu !== null && /menu: Things and Graview Cloud$/.test(menu.name ?? "") && menu.paneName === "Things — menu" &&
                menu.parts.length === 3 && menu.parts[0] === "app: Things" && /^card: (.* · )?Okafor household$/.test(menu.parts[1]) && /^host: (.* · )?Graview Cloud$/.test(menu.parts[2]) &&
                menu.keyboard !== null && menu.keyboard === menu.firstControl && menu.sheet === (width < 500) &&
                JSON.stringify(menu.searches) === JSON.stringify(["Search", "Search everywhere"]) &&
                JSON.stringify(searched?.handed) === JSON.stringify([""]) &&
                menu.faces.length === 2 && menu.faces.includes(current) &&
                JSON.stringify(menu.rows) === JSON.stringify(["App settings", "Connections"]) &&
                JSON.stringify(menu.card) === JSON.stringify(["Switch workspace"]) &&
                JSON.stringify(menu.elsewhere) === JSON.stringify(["Account settings", "Sign out"]) &&
                JSON.stringify(menu.scheme) === JSON.stringify(["System (pressed)", "Light", "Dark"]) &&
                pane !== null && pane.inTheViewport && pane.keyboardIn && chosen === "dark" && switched !== false,
            };
            if (switched !== null) {
              // Back where the rest of this place's claims were read.
              await page.goto(place.url, { waitUntil: "load" });
              await place.ready(page);
              await settled(page, { most: 1200 });
            }
            /* One inbox: one bell, one count, three tabs, landing on what waits for you — the host's notification and the suggestion. */
            const inbox = await page.evaluate(async () => {
              const bar = document.querySelector('[data-testid="app-bar"]');
              const before = {
                bells: bar.querySelectorAll('[data-testid="inbox-button"]').length,
                badges: bar.querySelectorAll('[data-testid="inbox-button"] .graview-bar-badge').length,
                old: bar.querySelectorAll('[data-testid="suggested-button"], [data-testid="activity-button"]').length,
              };
              const bell = await window.__inbox("for-you");
              if (!bell) return { before };
              const count = Number(bell.getAttribute("data-count"));
              const label = bell.getAttribute("aria-label");
              const tabs = [...document.querySelectorAll('[data-testid="inbox"] [role="tab"]')];
              const tabCount = (tab) => Number(tab?.querySelector(".graview-inbox-tab-count")?.textContent ?? 0);
              const forYou = document.querySelector('[data-testid="inbox-tab-for-you"]');
              const activity = document.querySelector('[data-testid="inbox-tab-activity"]');
              for (let turn = 0; turn < 50 && !document.querySelector('[data-testid="inbox"] [data-testid="suggestion"]'); turn++) await new Promise((done) => setTimeout(done, 50));
              return {
                before,
                label,
                count,
                tabs: tabs.map((tab) => `${tab.textContent}${tab.getAttribute("aria-selected") === "true" ? " (selected)" : ""}`),
                sum: tabCount(forYou),
                notifications: [...document.querySelectorAll('[data-testid="inbox-notification"]')].map((one) => `${one.textContent}${one.hasAttribute("data-unread") ? " (unread)" : ""}`),
                suggestions: document.querySelectorAll('[data-testid="inbox"] [data-testid="suggestion"]').length,
                seen: window.__seen ?? [],
              };
            });
            const inboxPane = await paneSaid(page, "inbox");
            await closeAll(page);
            inboxes[key] = {
              inbox,
              pane: inboxPane,
              ok:
                inbox.before.bells === 1 && inbox.before.badges === 1 && inbox.before.old === 0 &&
                inbox.count > 0 && inbox.count === inbox.sum && /^Inbox — \d+ needs? you/.test(inbox.label ?? "") &&
                inbox.tabs.length === 3 && /^For you/.test(inbox.tabs[0]) && inbox.tabs[0].endsWith("(selected)") && /^Activity/.test(inbox.tabs[1]) && /^Your asks/.test(inbox.tabs[2]) &&
                inbox.notifications.length === 2 && inbox.notifications[0].endsWith("(unread)") && inbox.suggestions === 1 && inbox.seen.includes("n-invite") &&
                inboxPane !== null && inboxPane.inTheViewport && inboxPane.keyboardIn,
            };
            /*
             * Sharing (f-one-menu-as-drawn): the app part's first item, its sentence its description; pressed, the sentence and the way
             * to change it open in place in the card, and the keyboard stays on it.
             */
            await openAppMenu(page);
            const share = await page.evaluate(() => {
              const button = document.querySelector('[data-testid="app-menu"] [data-testid="app-share-open"]');
              if (!button) return null;
              const at = button.getBoundingClientRect();
              const items = [...document.querySelectorAll('[data-testid="app-menu-part-app"] .graview-one-menu-item')].filter((one) => one.getBoundingClientRect().width > 1);
              return {
                name: (button.getAttribute("aria-label") ?? button.textContent ?? "").trim(),
                description: document.getElementById(button.getAttribute("aria-describedby") ?? "")?.textContent ?? null,
                drawn: at.width > 1,
                first: items[0] === button,
              };
            });
            await page.locator('[data-testid="app-menu"] [data-testid="app-share-open"]').focus();
            await page.keyboard.press("Enter");
            await page.waitForSelector('[data-testid="app-share"]:not([hidden])', { timeout: 5000 }).catch(() => {});
            const sharePane = await page.evaluate(() => {
              const pane = document.querySelector('[data-testid="app-share"]');
              if (!pane || pane.hidden) return null;
              const at = pane.getBoundingClientRect();
              return { inTheViewport: at.left >= -1 && at.top >= -1 && at.right <= document.documentElement.clientWidth + 1 && at.bottom <= innerHeight + 1, inTheMenu: pane.closest('[data-testid="app-menu"]') !== null, keyboardOn: document.activeElement?.getAttribute("data-testid") ?? null, expanded: document.querySelector('[data-testid="app-share-open"]')?.getAttribute("aria-expanded") ?? null };
            });
            const said = await page.evaluate(() => ({
              sentence: document.querySelector('[data-testid="app-share-said"]')?.textContent ?? null,
              link: document.querySelector('[data-testid="app-share-link"]')?.getAttribute("href") ?? null,
              linkWords: document.querySelector('[data-testid="app-share-link"]')?.textContent ?? null,
            }));
            await closeAll(page);
            const sentence = "Only people in the Okafor household can open this app.";
            shares[key] = {
              share,
              said,
              pane: sharePane,
              ok: share !== null && share.drawn && share.name === "Sharing" && share.description === sentence && share.first && said.sentence === sentence && said.link === "#people-and-sharing" && said.linkWords === "People & sharing" && sharePane !== null && sharePane.inTheViewport && sharePane.inTheMenu && sharePane.keyboardOn === "app-share-open" && sharePane.expanded === "true",
            };
            /* "Send feedback", given as its mark alone: an item of the one menu at every width, its mark beside its label, named by it. */
            await openAppMenu(page);
            const named = page.locator('[data-testid="app-menu"]').getByRole("button", { name: "Send feedback", exact: true });
            const mark = await page.evaluate(() => {
              const button = document.querySelector('[data-testid="app-menu"] [data-testid="host-bar-action"]');
              if (!button) return null;
              return { words: button.textContent.trim(), marked: button.querySelector("svg") !== null, onTheRow: [...document.querySelectorAll('[data-testid="app-bar"] .graview-bar-row [data-testid^="host-bar-action"]')].some((one) => !one.closest('[data-testid="app-menu"]') && one.getBoundingClientRect().width > 0) };
            });
            const reachable = (await named.count()) > 0 && (await named.first().isVisible());
            if (reachable) {
              await named.first().focus();
              await page.keyboard.press("Enter");
              await page.waitForTimeout(150);
            }
            const ran = await page.evaluate(() => window.__feedback ?? 0);
            iconOnly[key] = { mark, reachable, ran, ok: mark !== null && mark.words === "Send feedback" && mark.marked && !mark.onTheRow && reachable && ran === 1 };
          }
          await page.close();
        }
      }
    }
    const all = (one) => Object.values(one).every((said) => said.ok);
    report.checks.theBarHoldsStillAndNothingOnItOverlapsAtEveryWidth = { ...stillness, ok: all(stillness) };
    report.checks.searchThenChatStandJustLeftOfThePersonsIndicatorAtEveryWidth = { ...finds, ok: all(finds) };
    report.checks.typingInTheBarsSearchFindsARecordAndEscapeGivesTheKeyboardBack = { ...typings, ok: all(typings) };
    report.checks.thePersonsIndicatorIsTheTileAloneAToolsSizeInAFortyFourPixelControl = { ...indicators, ok: all(indicators) };
    report.checks.oneMenuAtTheTopRightIsACardOfTheAppsPartThenTheHostsPart = { ...menus, ok: all(menus) };
    report.checks.aPersonPicksTheSchemeByKeyboardAndTheHostsChoiceMovesThePress = { ...schemes, ok: all(schemes) };
    report.checks.oneInboxIsOneBellWithOneCountAndThreeTabs = { ...inboxes, ok: all(inboxes) };
    report.checks.aHostsShareSaysInASentenceWhoCanOpenTheAppInTheMenu = { ...shares, ok: all(shares) };
    report.checks.aHostsButtonGivenAsItsMarkIsAMenuItemNamedByItsLabel = { ...iconOnly, ok: all(iconOnly) };
  }
  /*
   * ---- A host's buttons are items of the one menu (FR-227, Graview HQ feature:f-one-menu-as-drawn): on both faces, at every width,
   * the host's "Send feedback" and "Print" are items of the card, each named by its label, and none stands on the bar's row. "Send
   * feedback", reached by the keyboard, runs the host's onSelect once, the menu is put away, and the keyboard is not left on the body.
   */
  {
    const buttons = {};
    for (const size of SIZES) {
      for (const face of ["graview", "pages"]) {
        const page = await browser.newPage({ viewport: size });
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`${at("chrome-host")}/?face=${face}`, { waitUntil: "load" });
        await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
        await settled(page, { most: 900 });
        await openAppMenu(page);
        const drawn = await page.evaluate(() => {
          const bar = document.querySelector('[data-testid="app-bar"]');
          const visible = (el) => el !== null && el.getBoundingClientRect().width > 0;
          return {
            inTheMenu: [...bar.querySelectorAll('[data-testid="app-menu"] [data-testid="host-bar-action"]')].filter(visible).map((el) => el.textContent.trim()),
            onTheRow: [...bar.querySelectorAll('[data-testid^="host-bar-action"]')].filter((el) => visible(el) && !el.closest('[data-testid="app-menu"]')).length,
          };
        });
        /* "Send feedback" by the keyboard, in the menu: it runs once, and the menu is put away with the keyboard back on the mark. */
        const button = page.locator('[data-testid="app-menu"] [data-testid="host-bar-action"]:visible', { hasText: "Send feedback" }).first();
        const reached = (await button.count()) > 0;
        if (reached) {
          await button.focus();
          await page.keyboard.press("Enter");
          await page.waitForTimeout(150);
        }
        const after = await page.evaluate(() => ({
          ran: window.__feedback ?? 0,
          menuClosed: document.querySelector('[data-testid="app-menu"]')?.hidden ?? true,
          keyboard: document.activeElement === document.body ? "body" : document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName,
        }));
        await page.close();
        const ok = reached && after.ran === 1 && after.menuClosed && after.keyboard !== "body" && drawn.onTheRow === 0 && JSON.stringify(drawn.inTheMenu) === JSON.stringify(["✉Send feedback", "Print"]);
        buttons[`${face} ${size.width}×${size.height}`] = { ...drawn, reached, after, ok };
      }
    }
    report.checks.aHostsButtonsAreItemsOfTheOneMenuAtEveryWidth = { ...buttons, ok: Object.values(buttons).every((one) => one.ok) };
  }
  /* ---- A day said as the glance says it, and a choice as it is declared: in the problems, and on a record's page.
     The day is in the page's locale (FR-178): "Aug 28, 2026" in en-US, "28 Aug 2026" in en-GB, never 2026-08-28. */
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${at("todo")}/scene/?today=2026-09-01&fresh=1`, { waitUntil: "load" });
    await page.waitForFunction(() => "__todoReady" in window, null, { timeout: 60_000 });
    await settled(page, { most: 900 });
    await openProblems(page);
    await settled(page, { most: 400 });
    const problems = await page.evaluate(() => document.querySelector('[data-testid="problems"]')?.innerText ?? "");
    await page.goto(`${at("todo")}/tasks/t-deposit?today=2026-09-01`, { waitUntil: "load" });
    await settled(page, { most: 1200 });
    const record = await page.evaluate(() => {
      const main = document.querySelector("main") ?? document.body;
      // What is read, not what is edited: the values as drawn, outside any edit control.
      const said = [...main.querySelectorAll("dd")].map((dd) => dd.innerText.trim());
      return { said, text: main.innerText };
    });
    await page.close();
    const iso = /(?<![\w-])\d{4}-\d{2}-\d{2}(?![\w-])/;
    const raw = /^(mon|tue|wed|thu|fri|sat|sun)$/;
    report.checks.aSentenceSaysADayAndAChoiceAsAPersonReadsThem = {
      problems: problems.slice(0, 400),
      record,
      ok: problems.length > 0 && !iso.test(problems) && /\b(?:\d{1,2} [A-Z][a-z]{2} \d{4}|[A-Z][a-z]{2} \d{1,2}, \d{4})\b/.test(problems) && !iso.test(record.text) && record.said.length > 0 && !record.said.some((one) => raw.test(one)) && record.said.includes("Tue"),
    };
  }
  /* ---- FR-78, restated: the picture keeps its width, no Ask box stands on it, and the quick ask can be left out */
  const seat = await thePictureKeepsItsWidth(
    async (viewport) => {
      const page = await browser.newPage({ viewport });
      page.on("pageerror", (error) => errors.push(error.message));
      return page;
    },
    {
      embed: (page) => page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 }),
      shell: (page) => page.waitForFunction(() => "__todoReady" in window, null, { timeout: 60_000 }),
    },
  );
  report.checks.thePictureKeepsItsWidthWithNoAskBox = { ...seat, ok: Object.values(seat).every((one) => one.ok) };
  /* ---- FR-72: a host's own items are in the one menu, the app's in the app's part and the host's (its card, then its own) under the divider, in that order, reached by the keyboard, readable in both schemes, with nothing of the host's over the scene */
  const wanted = ["Change the app", "Report this app", "Your apps", "Account settings"];
  const astray = Object.entries(hosts)
    .filter(([, said]) => JSON.stringify(said.reached) !== JSON.stringify(wanted) || said.scheme !== said.colorScheme || said.contrast < 4.5 || said.overTheScene.length > 0)
    .map(([where, said]) => `${where}: ${JSON.stringify(said)}`);
  report.checks.aHostsItemsAreInTheOneMenuInPartOrderByKeyboardInBothSchemes = { hosts, astray, ok: Object.keys(hosts).length > 0 && astray.length === 0 };
  /* ---- Graview HQ feature:f-menu-how-to-use-banner and feature:f-menu-activity-flyout: the host's banner, and Activity after History */
  {
    const said = await bannerAndActivity(errors);
    report.checks.aHostsBannerStandsAboveTheMenuExpandedFirstAndFoldsByKeyboard = { ...said.first, ok: all(said.first) };
    report.checks.aFoldedBannerStaysFoldedAfterAReload = { ...said.kept, ok: all(said.kept) };
    report.checks.theBannersLinkOpensInPlaceUnlessTheHostNamesATarget = { ...said.links, ok: all(said.links) };
    report.checks.activityStandsRightAfterHistoryOnEveryFace = { ...said.order, ok: all(said.order) };
    report.checks.activityOpensFromTheMenuAndAnEntryOpensItsRecord = { ...said.opens, ok: all(said.opens) };
    report.checks.whatActivityHoldsIsFetchedOnlyWhenItIsPressed = { ...said.fetched, ok: all(said.fetched) };
    report.checks.aHostLeavesActivityOutWithOmit = { ...said.omitted, ok: all(said.omitted) };
  }
  report.checks.noPageThrew = { errors, ok: errors.length === 0 };
  report.passed = Object.values(report.checks).every((check) => check.ok);
} catch (error) {
  report.error = String(error?.stack ?? error);
  report.passed = false;
} finally {
  await browser?.close();
  todo.stop();
  host.stop();
}

mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
writeFileSync(resolve(repoRoot, "docs/chrome.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const [name, check] of Object.entries(report.checks)) process.stdout.write(`${check.ok ? "ok  " : "FAIL"} ${name}\n`);
if (report.error) process.stdout.write(`${report.error}\n`);
process.stdout.write("wrote docs/chrome.json\n");
process.exit(report.passed ? 0 : 1);
