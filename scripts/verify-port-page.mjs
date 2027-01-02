#!/usr/bin/env node
/**
 * THE WINDOWED SOCKET HOLDS IN A REAL BROWSER, THREE SEATS (Graview HQ
 * feature:f-page-opens-on-windows, the first half of piece 11).
 *
 * `graview preview --port-store memory --trust-seat-headers`, built, serves
 * the large-app suite's app (scripts/lib/large-app.mjs, about three thousand
 * records) through its storage port, on windows. A small page that bundles
 * `openWindowed` from `@graview/ship/browser`, and nothing else of the
 * framework, is opened in each engine as three seats at once: the keeper
 * (the admin, who sees every kind whole), a reader (who sees the open tasks
 * alone, a `where`) and the visitor every signed-out reader shares. What
 * each is served is held to what `windowAskOf` answers for the same seat
 * over the same store, opened in this process the way the preview opens it.
 *
 * The claims, in each engine:
 *
 *   no request for /graview/state, /since or a poll is ever made (the
 *   network log: nothing over HTTP but the page and its script, and every
 *   socket on the live path);
 *   each seat's first page and count match what windowAskOf answers for
 *   that seat, computed in Node (a kind it sees, and one it does not);
 *   the next page follows its cursor;
 *   another seat's act reaches the open window;
 *   a task the keeper closes leaves the reader's and the visitor's caches;
 *   a hidden id is answered exactly like a missing one (on the wire and in
 *   the cache);
 *   a dropped socket and a resubscribe catch up only what changed;
 *   the cache holds at most what its windows hold;
 *   no page errors.
 *
 * And once: the preview that believes seat headers listens on loopback
 * alone.
 *
 *   node scripts/verify-port-page.mjs [--quick] [--engine=chromium|webkit|firefox]
 *
 * Writes docs/port-page.json. `--quick` runs Chromium alone.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { connect } from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINES, launchEngine } from "./lib/engine.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";
import { largeAppDocument, largeAppSnapshot } from "./lib/large-app.mjs";
import { portFor } from "./lib/ports.mjs";
import { vacant } from "./lib/serve.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const QUICK = process.argv.includes("--quick") || process.env["GRAVIEW_QUICK"] === "1";
const asked = process.argv.find((arg) => arg.startsWith("--engine="))?.slice("--engine=".length);
const engines = asked ? [asked] : QUICK ? ["chromium"] : ENGINES;
const CLI = resolve(repoRoot, "packages/graview/dist/cli.js");
const PREVIEW_PAGE = resolve(repoRoot, "packages/graview/dist/preview");
/** The suite's app at about three thousand records: nearly two thousand tasks, a page of them far from all of them. */
const RECORDS = 3_000;
/** A list window's page. */
const LIMIT = 50;
/** The window a dropped socket catches up. */
const WATCH_LIMIT = 40;
const WAIT = 20_000;

if (!existsSync(CLI) || !existsSync(resolve(PREVIEW_PAGE, "index.html"))) {
  process.stderr.write("verify-port-page: packages/graview/dist is not built. Run pnpm build first.\n");
  process.exit(1);
}

const { seatHeaders, seatFromHeaders } = await import("../packages/ship/dist/index.js");
const { servePortPreview } = await import("../packages/ship/dist/serve-port-preview.js");
const { windowAskOf } = await import("../packages/core/dist/storage/windows.js");
const { readSnapshot } = await import("../packages/core/dist/snapshot.js");
const { unseatedSnapshot } = await import("../packages/core/dist/index.js");

/* ------------------------------------------------------------------ */
/* The app, its seed, and the seats.                                  */
/* ------------------------------------------------------------------ */

const scratch = mkdtempSync(join(tmpdir(), "graview-port-page-"));
const DOCUMENT_FILE = join(scratch, "large-app.gdd.json");
const SEED_FILE = join(scratch, "large-app.seed.json");
const document = largeAppDocument();
const snapshot = largeAppSnapshot({ records: RECORDS });
const seed = { nodes: snapshot.nodes, edges: snapshot.edges.map((edge, at) => ({ id: `l_${at.toString(36)}`, ...edge })) };
writeFileSync(DOCUMENT_FILE, JSON.stringify(document));
writeFileSync(SEED_FILE, JSON.stringify(seed));

const SEATS = {
  keeper: { kind: "human", id: "seat-admin", name: "Admin seat", roles: ["admin"] },
  reader: { kind: "human", id: "seat-reader", name: "Reader seat", roles: ["reader"] },
  visitor: { kind: "human", id: "anonymous", name: "Visitor", roles: ["reader"], shared: true },
};
/** Each seat as the preview reads it from the socket's address: the seat headers, said and read back. */
const served = Object.fromEntries(Object.entries(SEATS).map(([name, seat]) => [name, seatFromHeaders(new Request("http://localhost/", { headers: seatHeaders(seat) }))]));

/**
 * THE SAME APP OPENED IN THIS PROCESS, as the preview opens it
 * (`servePortPreview`, on a port of its own nobody connects to), and a door
 * on it (`windowAskOf`): what each seat should be served. Every act the
 * keeper's page makes is made here too, by the same seat.
 */
async function replica() {
  const opened = await servePortPreview({ document, seed: unseatedSnapshot(readSnapshot(JSON.stringify(seed)).snapshot), page: PREVIEW_PAGE, port: 0, key: "verify-port-page-replica-key-nobody-connects-with" });
  const door = windowAskOf(opened.store);
  const sockets = Object.fromEntries(Object.entries(served).map(([name, seat]) => [name, door.connect(seat)]));
  return {
    page: (name, ask) => {
      const answer = sockets[name].page(ask);
      if (!answer.ok) throw new Error(`windowAskOf refused ${name}'s page: ${answer.words}`);
      return answer;
    },
    count: (name, kind) => sockets[name].count(kind),
    act: (name, args) => {
      const done = opened.store.apply({ name, args }, { author: served.keeper });
      if (!done.ok) throw new Error(`the replica refused ${name}: ${done.error?.message ?? JSON.stringify(done)}`);
    },
    close: async () => {
      door.close();
      await opened.close();
    },
  };
}

/* ------------------------------------------------------------------ */
/* The page: openWindowed, bundled, and nothing else.                 */
/* ------------------------------------------------------------------ */

const ENTRY = `
import { openWindowed } from "@graview/ship/browser";
const seat = JSON.parse(new URLSearchParams(location.search).get("seat"));
const frames = [];
const changes = [];
const sockets = [];
let raw;
let down = false;
/* The platform's socket, kept so the harness can drop it, with every message it hears logged. */
const socket = (url, _headers, protocols) => {
  if (down) throw new Error("The network is down.");
  const made = protocols.length > 0 ? new WebSocket(url, [...protocols]) : new WebSocket(url);
  made.addEventListener("message", (event) => {
    try { frames.push(JSON.parse(String(event.data))); } catch {}
  });
  sockets.push(new URL(url).pathname);
  raw = made;
  return made;
};
window.__wireErrors = [];
const remote = openWindowed({ url: location.origin, principal: seat, socket, backoff: { min: 100, max: 400 }, idleMs: 0, onError: (sentence) => window.__wireErrors.push(sentence) });
remote.cache.subscribe((change) => changes.push(change));
const handles = {};
const list = document.getElementById("list");
const count = document.getElementById("count");
const draw = () => {
  const state = handles.tasks?.state();
  if (!state) return;
  count.textContent = state.count ? (state.count.exact ? "" : "at least ") + state.count.count.toLocaleString("en-US") + " tasks" : "";
  list.replaceChildren(...state.items.map((node) => { const li = document.createElement("li"); li.dataset.record = node.id; li.textContent = node.title; return li; }));
};
const said = (state) => ({
  loading: state.loading,
  loadingMore: state.loadingMore,
  ids: state.items.map((node) => node.id),
  count: state.count ?? null,
  cursor: state.cursor !== undefined,
  missing: state.missing === true,
  record: state.record?.id ?? null,
  links: state.links ?? null,
  closed: state.closed ?? null,
  partly: state.partly === true,
});
window.__port = {
  status: () => remote.status(),
  limits: () => remote.limits(),
  open(name, asked) {
    handles[name] = remote.open(asked);
    if (name === "tasks") handles[name].subscribe(draw);
    return handles[name].wid;
  },
  wid: (name) => handles[name].wid,
  state: (name) => said(handles[name].state()),
  /* The window as the cache holds it, all of it but what was asked: what a hidden and a missing record are compared by. */
  held(name) { const { asked: _asked, ...rest } = handles[name].state(); return JSON.parse(JSON.stringify(rest)); },
  more: (name) => handles[name].more(),
  release(name) { handles[name].release(); delete handles[name]; },
  record: (id) => remote.record(id) ?? null,
  cacheIds: () => remote.cache.ids(),
  size: () => remote.cache.size(),
  windowIds() {
    const ids = new Set();
    for (const handle of Object.values(handles)) for (const node of handle.state().items) ids.add(node.id);
    return [...ids];
  },
  async send(calls) {
    try { return { ok: true, ...(await remote.send(calls)) }; } catch (error) { return { ok: false, sentence: error.message, reason: error.reason }; }
  },
  frames: (from = 0) => frames.slice(from),
  framesSeen: () => frames.length,
  changes: (from = 0) => changes.slice(from),
  changesSeen: () => changes.length,
  sockets: () => [...sockets],
  /* The network goes away: the socket closes, and none opens until it is back. */
  drop() { down = true; raw.close(); },
  back() { down = false; },
  /* The server says it holds none of this socket's windows, as a host that slept and woke does. */
  resubscribe() { raw.onmessage({ data: JSON.stringify({ t: "resubscribe" }) }); },
};
remote.onStatus((status) => { if (status === "online") window.__online = (window.__online ?? 0) + 1; });
`;

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Tasks on windows</title>
<style>body{font:15px system-ui;margin:2rem;max-width:40rem}li{padding:.2rem 0}#count{font-weight:600}</style></head>
<body><main><h1>Tasks</h1><p id="count" aria-live="polite"></p><ol id="list"></ol></main>
<script type="module" src="/port-page.js"></script></body></html>`;

async function bundle() {
  const esbuild = createRequire(import.meta.url)("esbuild");
  const built = await esbuild.build({
    stdin: { contents: ENTRY, resolveDir: resolve(repoRoot, "packages/ship"), loader: "js" },
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    target: "es2022",
    logLevel: "silent",
    plugins: [graviewSources(repoRoot)],
  });
  return built.outputFiles[0].text;
}

/* ------------------------------------------------------------------ */
/* The preview, started as a person starts it.                        */
/* ------------------------------------------------------------------ */

const PORT = portFor("port-page");
const BASE = `http://127.0.0.1:${PORT}`;

async function startPreview() {
  await vacant(PORT);
  const server = spawn(process.execPath, [CLI, "preview", DOCUMENT_FILE, "--seed", SEED_FILE, "--port-store", "memory", "--trust-seat-headers", "--port", String(PORT)], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
  let said = "";
  server.stdout.on("data", (chunk) => (said += chunk));
  server.stderr.on("data", (chunk) => (said += chunk));
  const began = Date.now();
  for (;;) {
    try {
      if ((await fetch(`${BASE}/graview/health`)).ok) break;
    } catch {
      // Not listening yet.
    }
    if (Date.now() - began > 60_000 || server.exitCode !== null || server.signalCode !== null) {
      server.kill();
      throw new Error(`graview preview --port-store did not start:\n${said}`);
    }
    await new Promise((done) => setTimeout(done, 200));
  }
  // Said once it listens: where it listens is in its first line.
  while (!/ on http:\/\//.test(said) && Date.now() - began < 10_000) await new Promise((done) => setTimeout(done, 50));
  return {
    said: () => said,
    stop: () =>
      new Promise((done) => {
        if (server.exitCode !== null || server.signalCode !== null) return done();
        server.once("exit", () => done());
        server.kill("SIGTERM");
        setTimeout(() => server.exitCode === null && server.kill("SIGKILL"), 5_000).unref();
      }),
  };
}

/** Whether anything answers a connection at `host`:`port`. */
const answers = (host, port) =>
  new Promise((done) => {
    const socket = connect({ port, host });
    const end = (yes) => (socket.destroy(), done(yes));
    socket.setTimeout(1_500, () => end(false));
    socket.once("connect", () => end(true));
    socket.once("error", () => end(false));
  });
/** This machine's own addresses that another machine could reach it at. */
const outward = () =>
  Object.values(networkInterfaces())
    .flat()
    .filter((one) => one && !one.internal && one.family === "IPv4")
    .map((one) => one.address);

/* ------------------------------------------------------------------ */
/* The run.                                                           */
/* ------------------------------------------------------------------ */

const checks = {};
const claim = (name, ok, measured) => {
  checks[name] = { ok: Boolean(ok), ...(measured !== undefined ? { measured } : {}) };
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${measured !== undefined ? `: ${JSON.stringify(measured)}` : ""}`);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const countOf = (count) => (count ? { count: count.count, exact: count.exact } : null);
/** A frame as the wire said it, but for the window id the page chose for it. */
const unnamed = (frame) => {
  if (!frame) return null;
  const { wid: _wid, ...rest } = frame;
  return rest;
};

let loopbackJudged = false;

try {
  const script = await bundle();
  for (const engine of engines) {
    const preview = await startPreview();
    let mirror;
    let browser;
    const errors = [];
    /** Every request each page made over HTTP, and every socket it opened. */
    const requests = [];
    const sockets = [];
    const pages = {};
    const label = (text) => `${engine}: ${text}`;
    try {
      mirror = await replica();
      browser = await launchEngine(engine, { headless: true });
      if (!loopbackJudged) {
        loopbackJudged = true;
        const first = preview.said().split("\n").find((line) => line.startsWith("graview preview:")) ?? "";
        const elsewhere = [];
        for (const address of outward()) if (await answers(address, PORT)) elsewhere.push(address);
        // On a runner, an address of its own other machines reach must be there to try, or the claim would hold by trying nothing.
        const tried = outward().length > 0 || !process.env["CI"];
        claim("the preview that believes seat headers listens on loopback alone", first.includes(`on ${BASE},`) && elsewhere.length === 0 && tried && (await answers("127.0.0.1", PORT)), { said: first.replace(/\s+$/, ""), reachedElsewhere: elsewhere.length, triedElsewhere: outward().length });
      }

      for (const name of Object.keys(SEATS)) {
        const context = await browser.newContext({ viewport: { width: 1024, height: 800 } });
        await context.route(`${BASE}/port-page.html*`, (route) => route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: PAGE }));
        await context.route(`${BASE}/port-page.js`, (route) => route.fulfill({ status: 200, contentType: "text/javascript; charset=utf-8", body: script }));
        const page = await context.newPage();
        page.on("pageerror", (error) => errors.push(`${name}: ${error.message}`));
        page.on("request", (request) => requests.push({ seat: name, url: request.url() }));
        page.on("websocket", (socket) => sockets.push({ seat: name, url: socket.url() }));
        await page.goto(`${BASE}/port-page.html?seat=${encodeURIComponent(JSON.stringify(SEATS[name]))}`, { waitUntil: "load" });
        await page.waitForFunction(() => (window.__online ?? 0) >= 1, null, { timeout: WAIT });
        pages[name] = page;
      }
      const on = (name, fn, arg) => pages[name].evaluate(fn, arg);
      const settled = (name, named) => pages[name].waitForFunction((one) => !window.__port.state(one).loading && !window.__port.state(one).loadingMore, named, { timeout: WAIT });

      // THE FIRST PAGE AND ITS COUNT, of a kind each seat sees and of one the reader and the visitor do not.
      {
        const measured = {};
        let ok = true;
        for (const name of Object.keys(SEATS)) {
          for (const kind of ["task", "comment"]) {
            const named = `${kind}s`;
            await on(name, ([one, asked]) => window.__port.open(one, asked), [named, { window: "list", kind, limit: LIMIT }]);
            await settled(name, named);
            const drawn = await on(name, (one) => window.__port.state(one), named);
            const wanted = mirror.page(name, { kind, limit: LIMIT });
            const matches = same(drawn.ids, wanted.items.map((node) => node.id)) && same(countOf(drawn.count), countOf(wanted.count)) && drawn.cursor === (wanted.cursor !== undefined);
            ok &&= matches && (kind === "task" ? drawn.ids.length > 0 : true);
            measured[`${name} ${kind}`] = { drawn: drawn.ids.length, count: countOf(drawn.count), wanted: countOf(wanted.count), ...(matches ? {} : { first: drawn.ids.slice(0, 3), wantedFirst: wanted.items.slice(0, 3).map((node) => node.id) }) };
          }
        }
        // The reader's sight is narrower than the keeper's, or nothing here tells them apart.
        ok &&= measured["reader task"].count.count < measured["keeper task"].count.count && measured["reader comment"].count.count === 0 && measured["keeper comment"].count.count > 0;
        claim(label("each seat's first page and count match what windowAskOf answers for that seat"), ok, measured);
      }

      // THE NEXT PAGE, past the cursor the first ended at.
      {
        const measured = {};
        let ok = true;
        for (const name of Object.keys(SEATS)) {
          const first = mirror.page(name, { kind: "task", limit: LIMIT });
          const second = mirror.page(name, { kind: "task", limit: LIMIT, after: first.cursor });
          const asked = await on(name, () => window.__port.more("tasks"));
          await settled(name, "tasks");
          const drawn = (await on(name, () => window.__port.state("tasks"))).ids;
          const wanted = [...first.items, ...second.items].map((node) => node.id);
          const matches = asked && same(drawn, wanted) && new Set(drawn).size === drawn.length;
          ok &&= matches;
          measured[name] = { drawn: drawn.length, wanted: wanted.length, ...(matches ? {} : { at: drawn.findIndex((id, at) => id !== wanted[at]) }) };
        }
        claim(label("the next page follows its cursor"), ok, measured);
      }

      // ANOTHER SEAT'S ACT REACHES THE OPEN WINDOW: the keeper renames a task the reader's first page draws.
      const readerFirst = (await on("reader", () => window.__port.state("tasks"))).ids;
      {
        const target = readerFirst[2];
        const title = `Renamed by the keeper while the others watched (${engine})`;
        const acked = await on("keeper", (args) => window.__port.send([{ name: "rename-task", args }]), { id: target, title });
        if (acked.ok) mirror.act("rename-task", { id: target, title });
        const reached = {};
        for (const name of Object.keys(SEATS)) {
          reached[name] = await pages[name]
            .waitForFunction(([id, wanted]) => window.__port.record(id)?.title === wanted && document.querySelector(`[data-record="${id}"]`)?.textContent === wanted, [target, title], { timeout: WAIT })
            .then(() => true, () => false);
        }
        claim(label("another seat's act reaches the open window"), acked.ok && Object.values(reached).every(Boolean), { acked: acked.ok ? true : acked.sentence, reached });
      }

      // A TASK THE KEEPER CLOSES leaves the reader's and the visitor's windows and caches; the keeper still holds it, done.
      const closed = readerFirst[5];
      {
        const before = {};
        for (const name of ["reader", "visitor"]) before[name] = (await on(name, () => window.__port.state("tasks"))).count.count;
        const acked = await on("keeper", (args) => window.__port.send([{ name: "set-status", args }]), { id: closed, status: "done" });
        if (acked.ok) mirror.act("set-status", { id: closed, status: "done" });
        const measured = { acked: acked.ok ? true : acked.sentence };
        let ok = acked.ok;
        for (const name of ["reader", "visitor"]) {
          const left = await pages[name]
            .waitForFunction((id) => window.__port.record(id) === null && !window.__port.cacheIds().includes(id) && !window.__port.windowIds().includes(id) && !document.querySelector(`[data-record="${id}"]`), closed, { timeout: WAIT })
            .then(() => true, () => false);
          const count = (await on(name, () => window.__port.state("tasks"))).count.count;
          const purged = (await on(name, () => window.__port.changes())).some((change) => change.purged.includes(closed));
          ok &&= left && purged && count === before[name] - 1;
          measured[name] = { left, purged, count, was: before[name] };
        }
        const kept = await pages.keeper.waitForFunction((id) => window.__port.record(id)?.status === "done", closed, { timeout: WAIT }).then(() => true, () => false);
        measured.keeper = { holdsItDone: kept };
        claim(label("a task the keeper closes leaves the reader's and the visitor's caches"), ok && kept, measured);
      }

      // A HIDDEN ID IS ANSWERED EXACTLY LIKE A MISSING ONE: the task just closed, and a comment, beside an id nothing has.
      {
        const measured = {};
        let ok = true;
        for (const name of ["reader", "visitor"]) {
          const opened = {};
          for (const [named, id] of [["missing", "t_nothing-has-this-id"], ["hidden", closed], ["hiddenKind", "c_1"]]) {
            const mark = await on(name, () => window.__port.framesSeen());
            const wid = await on(name, ([one, asked]) => window.__port.open(one, asked), [named, { window: "record", id, neighbors: 5 }]);
            await settled(name, named);
            const frames = (await on(name, (from) => window.__port.frames(from), mark)).filter((frame) => frame.wid === wid);
            // The id the page asked for, said back in the frame, is the page's own: it stands as one placeholder, so only what the server chose to say is compared.
            opened[named] = { frames: frames.map(unnamed).map((frame) => JSON.parse(JSON.stringify(frame).split(JSON.stringify(id)).join('"<the id asked>"'))), held: await on(name, (one) => window.__port.held(one), named) };
          }
          const wire = same(opened.hidden.frames, opened.missing.frames) && same(opened.hiddenKind.frames, opened.missing.frames) && opened.missing.frames.length > 0;
          const cached = same(opened.hidden.held, opened.missing.held) && same(opened.hiddenKind.held, opened.missing.held) && opened.missing.held.missing === true;
          ok &&= wire && cached;
          measured[name] = { wire, cached, said: opened.missing.frames.map((frame) => frame.t) };
          if (!wire) measured[name].frames = { missing: opened.missing.frames, hidden: opened.hidden.frames, hiddenKind: opened.hiddenKind.frames };
          for (const named of ["missing", "hidden", "hiddenKind"]) await on(name, (one) => window.__port.release(one), named);
        }
        claim(label("a hidden id is answered exactly like a missing one"), ok, measured);
      }

      // A DROPPED SOCKET AND A RESUBSCRIBE CATCH UP ONLY WHAT CHANGED.
      {
        const measured = {};
        await on("reader", (asked) => window.__port.open("watch", asked), { window: "list", kind: "task", limit: WATCH_LIMIT });
        await settled("reader", "watch");
        const wid = await on("reader", () => window.__port.wid("watch"));
        const held = (await on("reader", () => window.__port.state("watch"))).ids;
        // Dropped: the network goes, the keeper renames one task the window holds and closes another, and the network comes back.
        const renamed = held[3];
        const shut = held[7];
        const title = `Renamed while the reader was away (${engine})`;
        const mark = await on("reader", () => window.__port.framesSeen());
        const changesMark = await on("reader", () => window.__port.changesSeen());
        const onlineBefore = await on("reader", () => window.__online);
        await on("reader", () => window.__port.drop());
        await pages.reader.waitForFunction(() => window.__port.status() !== "online", null, { timeout: WAIT });
        const acts = [
          await on("keeper", (args) => window.__port.send([{ name: "rename-task", args }]), { id: renamed, title }),
          await on("keeper", (args) => window.__port.send([{ name: "set-status", args }]), { id: shut, status: "done" }),
        ];
        if (acts[0].ok) mirror.act("rename-task", { id: renamed, title });
        if (acts[1].ok) mirror.act("set-status", { id: shut, status: "done" });
        // Nothing reached the page while it was away.
        const heardAway = (await on("reader", (from) => window.__port.frames(from), mark)).filter((frame) => frame.t === "window").length;
        await on("reader", () => window.__port.back());
        await pages.reader.waitForFunction((was) => window.__online > was && window.__port.status() === "online", onlineBefore, { timeout: WAIT });
        await settled("reader", "watch");
        const wanted = mirror.page("reader", { kind: "task", limit: WATCH_LIMIT }).items.map((node) => node.id);
        const caught = (await on("reader", (from) => window.__port.frames(from), mark)).filter((frame) => frame.t === "window" && frame.wid === wid);
        const frame = caught.at(-1);
        const enteredWanted = wanted.filter((id) => !held.includes(id));
        const leftWanted = held.filter((id) => !wanted.includes(id));
        const purged = (await on("reader", (from) => window.__port.changes(from), changesMark)).flatMap((change) => change.purged);
        const drawn = (await on("reader", () => window.__port.state("watch"))).ids;
        const value = await on("reader", (id) => window.__port.record(id)?.title ?? null, renamed);
        const dropped =
          acts.every((one) => one.ok) &&
          heardAway === 0 &&
          caught.length === 1 &&
          same(frame.entered.map((node) => node.id), enteredWanted) &&
          same(frame.left, leftWanted) &&
          same(leftWanted, [shut]) &&
          // A catch-up sends again every record it held that is still on the page, as it is served now: never which of them changed, which would say what a seat may not see changed.
          same(frame.changed.map((node) => node.id), held.filter((id) => wanted.includes(id))) &&
          purged.every((id) => id === shut) &&
          purged.includes(shut) &&
          same(drawn, wanted) &&
          value === title;
        measured.dropped = { entersAndLeaves: "only what changed; every record still held is sent again as it is served now, by design", heardAway, frames: caught.length, entered: frame?.entered.length ?? null, enteredWanted: enteredWanted.length, left: frame?.left ?? null, resent: frame?.changed.length ?? null, purged: [...new Set(purged)].length, renamed: value === title };
        // A resubscribe: the server says it holds none of the socket's windows; nothing changed meanwhile, so nothing enters, leaves or is let go of.
        const again = await on("reader", () => window.__port.framesSeen());
        const againChanges = await on("reader", () => window.__port.changesSeen());
        const heldNow = (await on("reader", () => window.__port.state("watch"))).ids;
        const cacheBefore = (await on("reader", () => window.__port.cacheIds())).sort();
        await on("reader", () => window.__port.resubscribe());
        await pages.reader.waitForFunction(([from, one]) => window.__port.frames(from).some((frame) => frame.t === "window" && frame.wid === one), [again, wid], { timeout: WAIT });
        await settled("reader", "watch");
        const resaid = (await on("reader", (from) => window.__port.frames(from), again)).filter((frame) => frame.t === "window" && frame.wid === wid);
        const purgedAgain = (await on("reader", (from) => window.__port.changes(from), againChanges)).flatMap((change) => change.purged);
        const cacheAfter = (await on("reader", () => window.__port.cacheIds())).sort();
        const resubscribed =
          resaid.length === 1 &&
          resaid[0].entered.length === 0 &&
          resaid[0].left.length === 0 &&
          same(resaid[0].changed.map((node) => node.id), heldNow) &&
          purgedAgain.length === 0 &&
          same(cacheAfter, cacheBefore) &&
          same((await on("reader", () => window.__port.state("watch"))).ids, heldNow);
        measured.resubscribed = { told: "by the page's own socket while the server still held its windows: a preview never sleeps, so the server's wake is held by the unit tests", frames: resaid.length, entered: resaid[0]?.entered.length ?? null, left: resaid[0]?.left.length ?? null, resent: resaid[0]?.changed.length ?? null, purged: purgedAgain.length, cacheKept: same(cacheAfter, cacheBefore) };
        claim(label("a dropped socket and a resubscribe catch up only what changed"), dropped && resubscribed, measured);
      }

      // THE CACHE HOLDS AT MOST WHAT ITS WINDOWS HOLD: now, and once the two-page window is let go of.
      {
        const measured = {};
        let ok = true;
        for (const name of Object.keys(SEATS)) {
          const judge = async () => {
            const cached = (await on(name, () => window.__port.cacheIds())).sort();
            const windows = (await on(name, () => window.__port.windowIds())).sort();
            return { cached, windows, holds: same(cached, windows) };
          };
          const now = await judge();
          await on(name, () => window.__port.release("tasks"));
          const after = await judge();
          const letGo = after.cached.length < now.cached.length;
          ok &&= now.holds && after.holds && letGo;
          measured[name] = { records: now.cached.length, windowsHold: now.windows.length, afterRelease: after.cached.length, windowsHoldAfter: after.windows.length };
        }
        claim(label("the cache holds at most what its windows hold"), ok, measured);
      }

      // NOTHING OF THE APP ASKED WHOLE: the network log.
      {
        const paths = requests.map((one) => new URL(one.url).pathname);
        const whole = requests.filter((one) => /\/graview\/(state|since|log|poll|document)\b|\/api\/|[?&](since|poll)=/.test(one.url));
        const otherThanThePage = paths.filter((path) => path !== "/port-page.html" && path !== "/port-page.js");
        const socketsOff = sockets.filter((one) => new URL(one.url).pathname !== "/graview/live");
        claim(label("no request for /graview/state, /since or a poll is ever made"), whole.length === 0 && otherThanThePage.length === 0 && socketsOff.length === 0 && sockets.length >= 3, { requests: requests.length, whole: whole.map((one) => one.url), other: otherThanThePage, sockets: sockets.length, socketsOff: socketsOff.map((one) => one.url) });
      }

      // What the server said went wrong, or the page could not read, with nobody waiting on it: an error too.
      for (const name of Object.keys(pages)) for (const sentence of await pages[name].evaluate(() => window.__wireErrors)) errors.push(`${name}, on the wire: ${sentence}`);
      claim(label("no page errors"), errors.length === 0, errors.length === 0 ? undefined : errors);
    } catch (error) {
      claim(label("the run reached its end"), false, String(error?.stack ?? error).split("\n").slice(0, 4).join(" | "));
    } finally {
      await browser?.close().catch(() => undefined);
      await mirror?.close().catch(() => undefined);
      await preview.stop();
    }
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

const report = {
  about: "The windowed socket in a real browser, three seats: graview preview --port-store memory --trust-seat-headers serves the large-app suite's app through its storage port, and a page bundling openWindowed alone is opened as a keeper, a reader and the visitor, each held to what windowAskOf answers the same seat in Node (scripts/verify-port-page.mjs).",
  records: RECORDS,
  engines,
  quick: QUICK,
  checks,
};
writeFileSync(resolve(repoRoot, "docs/port-page.json"), `${JSON.stringify(report, null, 2)}\n`);
process.exitCode = Object.values(checks).every((one) => one.ok) ? 0 : 1;
