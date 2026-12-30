#!/usr/bin/env node
/**
 * ONE KIND THROUGH THE STORAGE PORT, IN A BROWSER (Graview HQ
 * feature:f-tracer-bullet-one-kind-at-a-million; docs/larger-apps.md, D1,
 * D3, D5 and D7, 0.4.0's tracer bullet).
 *
 * The large-app suite's app, its tasks committed through a node:sqlite
 * storage port, is served as a host serves an app it says is large
 * (`openPortStore`): a seat's list window over the wire, a page at a time,
 * an act by another seat reaching the window, and a catch-up from the seq a
 * page held after it was gone. A small server here is the wire: the page
 * opens a window (`/window`, server-sent events), asks the next page by its
 * cursor (`/page`), and after a reload asks what it missed (`/catch-up`).
 * The live protocol onto windows is 0.4.2's; this is the shape it carries.
 *
 * The claims, each asked of staff seat A (whose sight is its own tasks and
 * those it is assigned, a union C and E lead), of the admin (the kind
 * whole, K) and of the reader (the open tasks, a `where` F leads):
 *
 *   the first page is the port's first page for the seat, and says its count;
 *   the next page, by the cursor, is the port's next page;
 *   another seat's act on a record the window draws changes it in place;
 *   another seat's act that makes a record the seat's own raises its count;
 *   an act on a record the seat is not shown tells its window nothing;
 *   an act that moves a task out of what a `where` shows takes it off the
 *   window and lowers its count;
 *   a page gone and come back catches up from the seq it held;
 *   no page error.
 *
 *   node scripts/verify-tracer.mjs [--tasks=20000] [--quick]
 *
 * Writes docs/tracer.json. `--quick` asks staff seat A alone.
 */
import { createServer } from "node:http";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { portFor } from "./lib/ports.mjs";
import { watched } from "./lib/watch.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const quick = process.argv.includes("--quick");
const TASKS = Number(process.argv.find((one) => one.startsWith("--tasks="))?.slice(8) ?? 20_000);
const LIMIT = 25;
const NOW = "2026-12-01T12:00:00.000Z";

const storage = await import("../packages/core/dist/storage/index.js");
const { portWindows } = await import("../packages/core/dist/storage/windows.js");
const { compileDocument } = await import("../packages/core/dist/check.js");
const large = await import("./lib/large-app.mjs");
const { DatabaseSync } = await import("node:sqlite");

const compiled = compileDocument(large.largeAppDocument());
if (!compiled.ok) throw new Error("The large app does not compile.");
const app = compiled.app;
const seats = large.largeAppSeats();

let records = Math.ceil(TASKS / 0.66);
while (large.census(records).task < TASKS) records += 100;
const began = performance.now();
const port = storage.sqlitePort({ database: new DatabaseSync(":memory:") });
let n = 90_000_000;
const store = storage.openPortStore({ port, app, now: () => NOW, sightClock: () => Date.parse(NOW), ids: () => `op${++n}`, seatMarks: (me) => `m${me.length}` });
let group = [];
for (const op of large.largeAppOps({ records, ops: records + 1_000 })) {
  group.push(op);
  if (group.length === 1_000) (store.commitOps(group), (group = []));
}
store.commitOps(group);
console.log(`committed ${records} records (${TASKS} tasks) through node:sqlite in ${Math.round(performance.now() - began)} ms`);

/** The page: a list of one kind, a count, a next page, and a window kept live. */
const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Tasks through the port</title>
<style>body{font:15px system-ui;margin:2rem;max-width:40rem}li{padding:.2rem 0}#count{font-weight:600}</style></head>
<body><main><h1>Tasks</h1><p id="count" aria-live="polite"></p><ol id="list"></ol><button id="next" type="button">Next page</button></main>
<script type="module">
const params = new URLSearchParams(location.search);
const seat = params.get("seat");
const list = document.getElementById("list");
const count = document.getElementById("count");
const next = document.getElementById("next");
let cursor;
const said = (c) => (c.exact ? "" : "at least ") + c.count.toLocaleString("en-US") + " tasks";
const item = (node) => { const li = document.createElement("li"); li.dataset.record = node.id; li.textContent = node.title + " (" + node.status + ")"; return li; };
const draw = (page) => { list.replaceChildren(...page.items.map(item)); count.textContent = said(page.count); cursor = page.cursor; next.disabled = !cursor; keep(page.asOf); };
const keep = (asOf) => sessionStorage.setItem("held:" + seat, JSON.stringify({ asOf, held: [...list.children].map((li) => li.dataset.record) }));
const apply = (update) => {
  for (const node of update.changed) list.querySelector('[data-record="' + node.id + '"]')?.replaceWith(item(node));
  for (const id of update.left) list.querySelector('[data-record="' + id + '"]')?.remove();
  for (const node of update.entered) if (!list.querySelector('[data-record="' + node.id + '"]')) list.append(item(node));
  count.textContent = said(update.count);
  window.__updates = (window.__updates ?? 0) + 1;
  keep(update.asOf);
};
next.addEventListener("click", async () => {
  const page = await (await fetch("/page?seat=" + seat + "&after=" + encodeURIComponent(JSON.stringify(cursor)))).json();
  draw(page);
  window.__paged = (window.__paged ?? 0) + 1;
});
const held = JSON.parse(sessionStorage.getItem("held:" + seat) ?? "null");
if (params.has("resume") && held) {
  const caught = await (await fetch("/catch-up?seat=" + seat + "&from=" + held.asOf + "&held=" + encodeURIComponent(held.held.join(",")))).json();
  window.__caught = caught;
}
const events = new EventSource("/window?seat=" + seat);
events.addEventListener("opened", (event) => { draw(JSON.parse(event.data)); if (window.__caught) apply(window.__caught); window.__opened = true; });
events.addEventListener("update", (event) => apply(JSON.parse(event.data)));
</script></body></html>`;

const streams = new Set();
const server = createServer((request, response) => {
  const url = new URL(request.url, "http://localhost");
  const seat = seats[url.searchParams.get("seat") ?? ""];
  const json = (value) => (response.writeHead(200, { "content-type": "application/json" }), response.end(JSON.stringify(value)));
  if (url.pathname === "/") return response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(PAGE);
  if (!seat) return response.writeHead(404).end();
  if (url.pathname === "/page") {
    const after = JSON.parse(url.searchParams.get("after") ?? "null") ?? undefined;
    return json(store.listPage(seat, { kind: "task", limit: LIMIT, ...(after ? { after } : {}) }));
  }
  if (url.pathname === "/catch-up") {
    const held = (url.searchParams.get("held") ?? "").split(",").filter(Boolean);
    return json(portWindows(store).catchUp(seat, { kind: "task", limit: LIMIT }, { from: Number(url.searchParams.get("from")), held }));
  }
  if (url.pathname === "/window") {
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
    const window = portWindows(store).openWindow(seat, { kind: "task", limit: LIMIT });
    const stop = portWindows(store).onWindow((update) => update.window === window.id && response.write(`event: update\ndata: ${JSON.stringify(update)}\n\n`));
    response.write(`event: opened\ndata: ${JSON.stringify(window.page)}\n\n`);
    const stream = { response, window, seat };
    streams.add(stream);
    request.on("close", () => (stop(), portWindows(store).closeWindow(window.id), streams.delete(stream)));
    return undefined;
  }
  return response.writeHead(404).end();
});
const listening = portFor("tracer");
await new Promise((done) => server.listen(listening, "127.0.0.1", done));
const address = `http://127.0.0.1:${listening}`;

const checks = {};
const claim = (name, ok, measured) => {
  checks[name] = { ok: Boolean(ok), ...(measured !== undefined ? { measured } : {}) };
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${measured !== undefined ? `: ${JSON.stringify(measured)}` : ""}`);
};
const errors = [];
const browser = watched(await chromium.launch({ headless: true }), "chromium");

const idsOn = (page) => page.$$eval("#list li", (items) => items.map((li) => li.dataset.record));
const countOn = (page) => page.textContent("#count");
const said = (count) => `${count.exact ? "" : "at least "}${count.count.toLocaleString("en-US")} tasks`;
const asAdmin = (name, args) => {
  const done = store.apply({ name, args }, { author: seats.admin });
  if (!done.ok) throw done.error;
  return done;
};

for (const name of quick ? ["staffA"] : ["staffA", "admin", "reader"]) {
  const seat = seats[name];
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${name}: ${error.message}`));
  await page.goto(`${address}/?seat=${name}`);
  await page.waitForFunction(() => window.__opened === true, null, { timeout: 15_000 });

  // The first page, and its count.
  const first = store.listPage(seat, { kind: "task", limit: LIMIT });
  const drawn = await idsOn(page);
  claim(`${name}: the first page is the port's first page for the seat, and says its count`, JSON.stringify(drawn) === JSON.stringify(first.items.map((node) => node.id)) && (await countOn(page)) === said(first.count), { drawn: drawn.length, count: await countOn(page), led: first.led });

  // The next page, by the cursor.
  await page.click("#next");
  await page.waitForFunction(() => window.__paged === 1, null, { timeout: 10_000 });
  const second = store.listPage(seat, { kind: "task", limit: LIMIT, after: first.cursor });
  const nextDrawn = await idsOn(page);
  claim(`${name}: the next page, by the cursor, is the port's next page`, JSON.stringify(nextDrawn) === JSON.stringify(second.items.map((node) => node.id)) && !nextDrawn.some((id) => drawn.includes(id)), { drawn: nextDrawn.length });

  // Back to the first page: a fresh window.
  await page.goto(`${address}/?seat=${name}`);
  await page.waitForFunction(() => window.__opened === true, null, { timeout: 15_000 });

  // Another seat's act on a record the window draws: changed in place.
  const target = (await idsOn(page))[2];
  const title = `Renamed by the admin while ${name} watched`;
  asAdmin("rename-task", { id: target, title });
  await page.waitForFunction(([id, wanted]) => document.querySelector(`[data-record="${id}"]`)?.textContent?.startsWith(wanted), [target, title], { timeout: 5_000 }).catch(() => undefined);
  claim(`${name}: another seat's act on a record the window draws changes it in place`, ((await page.textContent(`[data-record="${target}"]`)) ?? "").startsWith(title));

  // Another seat's act that makes a record the seat's own: its count rises.
  if (name === "staffA") {
    const countBefore = store.countSeen(seat, "task");
    const shown = new Set(store.listPage(seat, { kind: "task", limit: 100_000 }).items.map((node) => node.id));
    let unseen;
    for (let i = 3; !unseen && i < TASKS; i++) {
      const id = `t_${((i * 7_919) % TASKS).toString(36)}`;
      if (store.node(id) && !shown.has(id)) unseen = id;
    }
    asAdmin("assign", { id: unseen, to: seat.id });
    const wanted = said({ ...countBefore, count: countBefore.count + 1 });
    await page.waitForFunction((text) => document.getElementById("count")?.textContent === text, wanted, { timeout: 5_000 }).catch(() => undefined);
    claim(`${name}: another seat's act that makes a record the seat's own raises its count`, (await countOn(page)) === wanted, { count: await countOn(page), wanted });

    // An act on a record the seat is not shown: its window hears nothing.
    const quiet = await page.evaluate(() => window.__updates ?? 0);
    const hidden = [...Array(200).keys()].map((i) => `t_${((i * 104_729 + 11) % TASKS).toString(36)}`).find((id) => store.node(id) && !store.seesRecord(seat, store.node(id)));
    asAdmin("rename-task", { id: hidden, title: "Renamed where staff seat A cannot see" });
    await page.waitForTimeout(500);
    claim(`${name}: an act on a record the seat is not shown tells its window nothing`, (await page.evaluate(() => window.__updates ?? 0)) === quiet, { updates: (await page.evaluate(() => window.__updates ?? 0)) - quiet });
  }

  // Another seat's act that moves a task out of the values a `where` shows: it leaves the window, and the count falls.
  if (name === "reader") {
    const countBefore = store.countSeen(seat, "task");
    const leaving = (await idsOn(page))[0];
    asAdmin("set-status", { id: leaving, status: "done" });
    const wanted = said({ ...countBefore, count: countBefore.count - 1 });
    await page.waitForFunction(([id, text]) => !document.querySelector(`[data-record="${id}"]`) && document.getElementById("count")?.textContent === text, [leaving, wanted], { timeout: 5_000 }).catch(() => undefined);
    claim(`${name}: an act that moves a task out of what its \`where\` shows takes it off the window and lowers its count`, !(await idsOn(page)).includes(leaving) && (await countOn(page)) === wanted, { count: await countOn(page), wanted, led: first.led });
  }

  // Gone, then back: the page catches up from the seq it held.
  await page.goto("about:blank");
  const missed = store.listPage(seat, { kind: "task", limit: LIMIT }).items[4].id;
  const missedTitle = `Renamed while ${name} was away`;
  asAdmin("rename-task", { id: missed, title: missedTitle });
  await page.goto(`${address}/?seat=${name}&resume=1`);
  await page.waitForFunction(() => window.__opened === true, null, { timeout: 15_000 });
  const caught = await page.evaluate(() => window.__caught);
  claim(`${name}: a page gone and come back catches up from the seq it held`, Boolean(caught) && caught.changed.some((node) => node.id === missed && node.title === missedTitle) && ((await page.textContent(`[data-record="${missed}"]`)) ?? "").startsWith(missedTitle), { changed: caught?.changed?.length ?? null });

  await context.close();
}

claim("no page error", errors.length === 0, errors.length === 0 ? undefined : errors);
await browser.close();
for (const stream of streams) stream.response.end();
server.close();

const report = {
  about: "0.4.0's tracer bullet in a browser: the large app's tasks served through a node:sqlite storage port, a seat's list window paged, reached by another seat's act and caught up after a reload (scripts/verify-tracer.mjs).",
  tasks: TASKS,
  quick,
  checks,
};
writeFileSync(resolve(repoRoot, "docs/tracer.json"), `${JSON.stringify(report, null, 2)}\n`);
process.exitCode = Object.values(checks).every((one) => one.ok) ? 0 : 1;
