#!/usr/bin/env node
/**
 * THE APP'S HISTORY, PLAYED BACK (Roadmap f-playback), in a real browser on
 * the todo example. Six changes are made — tasks added to Today, one by an
 * agent, a link drawn, a task renamed and one finished — and then, from a
 * row of Activity, "Show the app as it was here" opens the timeline. The
 * claims: the timeline has a tick per change marked by who made it;
 * scrubbing from the start to now shows the app grow on the scene; every
 * stop shows the app exactly as `pastOf` says it stood, on the scene and
 * on the routed face's list; nothing is offered to change while the past is
 * shown; the player walks to now at its speed; and "Back to now" is now.
 * Then the store is compacted behind its fourth change (FR-196): with the
 * host's archive (`history.archived`) the scrubber reaches seq 1 and draws
 * it as the uncompacted store stood, reading the archive once rather than
 * per tick and offering no restore behind the horizon; a host that refuses
 * is said on the timeline with the present untouched; and without an
 * archive the timeline begins at the horizon and says so. Then a host that
 * keeps a plan's window of history (FR-213, FR-214): its archive begins at
 * the epoch made at the second change (`archiveFrom`), answered for the
 * seat by `archivedSeenBy`, and the scrubber's first stop is that moment,
 * drawn as it stood, with the plan's sentence and link in a quiet line and
 * no alert; and a host whose history is kept since a time after every
 * archived change is never asked for the archive at all. And "History",
 * one row in the app menu beside the app's name, reached by the keyboard,
 * opens the same timeline at now on both faces, and says "No changes yet"
 * before anything has happened (Roadmap f-host-opens-history). And a sync
 * that patched every record, kept in the log as every record's id joined,
 * is captioned in two lines at most at 1280 and 390 wide, with no record's
 * id or field's key, and what it did kind by kind behind "Details".
 *
 *   node scripts/verify-playback.mjs [--engine=chromium|webkit|firefox] [--quick] [--headed]
 *
 * Writes docs/playback.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { arriveWithoutWebfonts, ENGINES, launchEngine } from "./lib/engine.mjs";
import { serving } from "./lib/serve.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { oneFaceArrived, openActivity } from "./lib/bar.mjs";
import { partPath } from "./lib/parts.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const asked = process.argv.find((arg) => arg.startsWith("--engine="))?.slice("--engine=".length);
const QUICK = process.argv.includes("--quick") || process.env["GRAVIEW_QUICK"] === "1";
const engines = asked ? [asked] : QUICK ? ["chromium"] : ENGINES;
const SCENE = (search = "") => `${at("todo")}/scene/?today=2026-09-01&remember=1${search}`;
const PAGES = `${at("todo")}/tasks?today=2026-09-01&remember=1`;
/** `--shots=<dir>`: the scene and the list stopped part way, for a person to look at. */
const SHOTS = process.argv.find((arg) => arg.startsWith("--shots="))?.slice("--shots=".length);
const shot = async (page, name) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: resolve(SHOTS, `${name}.png`) });
};
const ADDED = ["Measure the hallway", "Label the boxes", "Defrost the freezer"];
/** `@graview/core/past` as the todo example's dev server serves it (its alias is the source), so the page's own store classes fold it. */
const TOUCHED = `/@fs${resolve(repoRoot, "packages/core/src/graph/touched.ts")}`;
const PAST = `/@fs${resolve(repoRoot, "packages/core/src/past.ts")}`;
/** `@graview/core/seat` the same way: what a host answers the archive with for a seat (`archivedSeenBy`), and the archive from an epoch it keeps (`archiveFrom`). */
const SEAT = `/@fs${resolve(repoRoot, "packages/core/src/seat.ts")}`;
/** What a plan says of the history it keeps (FR-213). */
const KEPT_SENTENCE = "The Free plan keeps 30 days of history.";

/*
 * THE STORE ITSELF, for the claims that compare a screen with what
 * `pastOf` (`@graview/core/past`) says: the watch is handed every store as it opens (as the
 * journeys keep it), and the first that holds tasks is the app's.
 */
const KEEP_THE_STORE = () => {
  const keep = (store) => (window.__playbackStores ??= []).push(store);
  const watch = (window.__graviewWatch ??= {});
  const handed = watch.store;
  watch.store = (store) => {
    handed?.(store);
    keep(store);
  };
};

const ready = async (page) => {
  await page.waitForFunction(() => "__todoReady" in window && (window.__playbackStores ?? []).some((store) => store.schema.kinds.includes("task")), undefined, { timeout: 120_000 });
  // The routed page's bar is pressed next: where it stays, once the one face has come.
  await oneFaceArrived(page);
  await page.waitForTimeout(600);
};

/** The six changes, made through the store as the person at the keyboard (and one as an agent). */
const grow = (page) =>
  page.evaluate((added) => {
    const store = window.__playbackStores.find((one) => one.schema.kinds.includes("task"));
    const me = { kind: "human" };
    const agent = { kind: "agent", id: "claude", name: "Claude" };
    const ids = [];
    for (const [index, label] of added.entries()) {
      const result = store.apply({ name: "add-task", args: { listId: "today", label } }, { author: index === 1 ? agent : me });
      ids.push(result.ops[0].writes.find((id) => id !== "today"));
    }
    store.apply({ name: "wait-for", args: { taskId: ids[2], blockerId: ids[0] } }, { author: me });
    store.apply({ name: "rename", args: { id: "t-deposit", label: "Pay the deposit early" } }, { author: me });
    store.apply({ name: "finish", args: { taskId: ids[0] } }, { author: me });
    return { ids, length: store.log.length, batches: store.batches().length };
  }, ADDED);

/** What `pastOf(store, seq)` says stood then: the added tasks, the deposit's label, which are done, and the links. */
const asItWas = (page, seq) =>
  page.evaluate(
    async ([seq, added, module]) => {
      const { pastOf } = await import(module);
      const store = window.__playbackStores.find((one) => one.schema.kinds.includes("task"));
      const past = pastOf(store, seq);
      const tasks = past.graph.nodesOfKind("task");
      return {
        added: added.filter((label) => tasks.some((task) => task.label === label)),
        deposit: past.graph.getNode("t-deposit")?.label ?? null,
        done: tasks.filter((task) => added.includes(task.label) && task.done).map((task) => task.label),
        // What a list of what is still to do draws: the routed face leaves a finished task off it.
        open: added.filter((label) => tasks.some((task) => task.label === label && !task.done)),
        waits: past.graph.allEdges().filter((edge) => edge.kind === "waitsOn" || edge.kind === "blockedBy" || edge.kind === "waitingOn").length,
        edges: past.graph.allEdges().length,
      };
    },
    [seq, ADDED, PAST],
  );

/** What a face draws now: which added tasks, the deposit's label, and the timeline's state. */
const drawn = (page, scope) =>
  page.evaluate(
    ([added, scope]) => {
      const root = scope ? document.querySelector(scope) ?? document.body : document.body;
      // The timeline, Activity and what is announced (the bar's and the notices' status lines, which still say the last change made now) say what changed; the app is what is drawn outside them.
      const text = [...root.querySelectorAll("main, [data-graview-pick], [data-testid='record-row'], li, a, h1, h2, h3, p, span")]
        .filter((el) => !el.closest('[data-testid="timeline"], [data-testid="activity"], [data-graview-offstage], [role="status"]'))
        .map((el) => el.textContent ?? "")
        .join(" \n ");
      const timeline = document.querySelector('[data-testid="timeline"]');
      return {
        added: added.filter((label) => text.includes(label)),
        early: text.includes("Pay the deposit early"),
        deposit: text.includes("Pay the deposit"),
        timeline: timeline !== null,
        past: timeline?.getAttribute("data-graview-past") ?? null,
        asOf: timeline?.querySelector('[data-testid="as-of"]')?.textContent?.trim() ?? null,
        caption: timeline?.querySelector('[data-testid="timeline-caption"]')?.textContent?.trim() ?? null,
        ticks: [...(timeline?.querySelectorAll("[data-graview-tick]") ?? [])].map((tick) => ({ seq: Number(tick.getAttribute("data-graview-tick")), maker: tick.getAttribute("data-maker"), declaration: tick.hasAttribute("data-declaration") })),
        index: Number(timeline?.querySelector('[data-testid="scrubber"]')?.value ?? -1),
        max: Number(timeline?.querySelector('[data-testid="scrubber"]')?.max ?? -1),
        playing: timeline?.querySelector('[data-testid="play"]')?.getAttribute("aria-pressed") === "true",
        undo: document.querySelectorAll('[data-testid="undo-turn"]').length,
        restore: document.querySelector('[data-testid="restore-here"]') !== null,
        // An act offered on the page: the strip's, the menu's, the list's "Add a task".
        acts: [...document.querySelectorAll("button, a")].filter((el) => !el.closest('[data-testid="timeline"]') && /^(Add a task|Mark it done|Rename|Wait for|Drop|Take back|Undo)\b/.test((el.textContent ?? "").trim())).length,
        // A control of the app's own design that would change something: the routed face's tick beside each task.
        pressable: document.querySelectorAll("button.th-tick:not([disabled])").length,
        seat: document.querySelector('[data-graview-quick-ask], [data-testid="quick-ask"], [data-testid="seat-field"]') !== null,
      };
    },
    [ADDED, scope ?? null],
  );

/** Move the scrubber to stop `index`, as a person dragging it would. */
const scrub = async (page, index) => {
  await page.evaluate((index) => {
    const scrubber = document.querySelector('[data-testid="scrubber"]');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(scrubber, String(index));
    scrubber.dispatchEvent(new Event("input", { bubbles: true }));
    scrubber.dispatchEvent(new Event("change", { bubbles: true }));
  }, index);
  await page.waitForTimeout(350);
};

/** Open Activity and press "Show the app as it was here" on its oldest row. */
const showOldest = async (page) => {
  await openActivity(page, { timeout: 20_000 });
  await page.waitForSelector('[data-testid="show-past"]', { timeout: 20_000 });
  const rows = await page.locator('[data-testid="show-past"]').count();
  await page.locator('[data-testid="show-past"]').nth(rows - 1).click();
  await page.waitForSelector('[data-testid="timeline"]', { timeout: 20_000 });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  return rows;
};

/*
 * HISTORY, FROM THE APP MENU (Roadmap f-host-opens-history), as a keyboard
 * reaches it: the menu's control beside the app's name pressed with Enter,
 * Tab walked until the keyboard is on the row named "History", and Enter.
 * What it opens is read once the timeline is drawn: where it stands, what
 * it says, where the keyboard went, and whether the menu put itself away.
 */
const historyFromTheAppMenu = async (page) => {
  await page.locator('[data-testid="app-menu-open"]').locator("visible=true").first().focus();
  await page.keyboard.press("Enter");
  await page.waitForSelector('[data-testid="app-menu"] [data-testid="app-menu-history"]', { timeout: 20_000 });
  const named = await page.locator('[data-testid="app-menu"]').getByRole("button", { name: "History", exact: true }).count();
  let tabs = 0;
  for (; tabs < 40; tabs++) {
    if (await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "app-menu-history")) break;
    await page.keyboard.press("Tab");
  }
  const reached = await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "app-menu-history");
  if (reached) await page.keyboard.press("Enter");
  else await page.click('[data-testid="app-menu-history"]');
  await page.waitForSelector('[data-testid="timeline"]', { timeout: 20_000 }).catch(() => {});
  await page.waitForFunction(() => document.activeElement?.getAttribute("data-testid") === "scrubber", undefined, { timeout: 5_000 }).catch(() => {});
  const keyboard = await page.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName ?? null);
  const menuOpen = await page.locator('[data-testid="app-menu"]:not([hidden])').count() > 0;
  return { named, reached, tabs, keyboard, menuOpen, shown: await drawn(page) };
};

/*
 * THE ARCHIVE A HOST KEEPS (FR-196): Things keeps none, so the harness hands
 * one as `__todoHistory` before the page loads — the ops and epochs the
 * harness's own compaction moved out, served a range at a time. `?archive=`
 * says which host: `kept` hands them, `refuses` refuses, `none` keeps no
 * archive at all; `window` keeps a plan's window, its archive beginning at
 * an epoch and answered for the seat by `archivedSeenBy` (FR-214), and
 * `before` keeps its history since a time after every archived change
 * (FR-213).
 */
const HAND_THE_ARCHIVE = (sentence) => {
  const which = new URLSearchParams(window.location.search).get("archive");
  if (!["kept", "refuses", "window", "before"].includes(which)) return;
  const kept = { sentence, action: { label: "See plans", href: "#plans" } };
  window.__todoHistory = {
    ...(which === "window" ? { kept: { since: "2000-01-01T00:00:00.000Z", ...kept } } : which === "before" ? { kept: { since: "2999-01-01T00:00:00.000Z", ...kept } } : {}),
    archived: async (from, to) => {
      (window.__archiveAsked ??= []).push([from, to]);
      if (which === "refuses") throw new Error("Forbidden: this seat may not read the archive");
      if (which === "window") {
        const store = window.__playbackStores.find((one) => one.schema.kinds.includes("task"));
        return window.__playbackSeat.archivedSeenBy(store, window.__playbackWindow, { kind: "human" }, { from, to });
      }
      const archive = window.__playbackArchive ?? { ops: [], epochs: [] };
      return { ops: archive.ops.filter((op) => op.seq >= from && op.seq < to), epochs: archive.epochs.filter((epoch) => epoch.seq >= from && epoch.seq < to) };
    },
  };
};

/**
 * The grown store compacted behind its fourth gesture, as Cloud's rooms
 * compact: the graph at every seq as the whole log said it before, and the
 * archive kept where the host hands it from — whole, and as a plan's window
 * keeps it, from the epoch made at the second gesture (`archiveFrom`).
 */
const compact = (page) =>
  page.evaluate(
    async ([module, added, seat]) => {
      const { pastOf } = await import(module);
      window.__playbackSeat = await import(seat);
      const store = window.__playbackStores.find((one) => one.schema.kinds.includes("task"));
      const key = (snapshot) => JSON.stringify([[...snapshot.nodes].map((node) => JSON.stringify(node)).sort(), [...snapshot.edges].map((edge) => `${edge.kind}:${edge.from}->${edge.to}`).sort()]);
      const whole = [];
      for (let seq = 0; seq <= store.log.length; seq++) {
        const past = pastOf(store, seq);
        const tasks = past.graph.nodesOfKind("task");
        whole.push({ key: key(past.graph.snapshot()), added: added.filter((label) => tasks.some((task) => task.label === label)), deposit: past.graph.getNode("t-deposit")?.label ?? null });
      }
      const at = store.batches()[3].ops[0].seq;
      const second = store.batches()[1].ops[0].seq;
      window.__playbackArchive = store.compact(store.checkpoint({ seq: at }));
      window.__playbackWindow = window.__playbackSeat.archiveFrom(store, window.__playbackArchive, second);
      window.__playbackNow = key(store.graph.snapshot());
      return { horizon: store.log.horizon, length: store.log.length, archived: window.__playbackArchive.ops.length, keptFrom: window.__playbackWindow.epochs[0].seq, whole };
    },
    [PAST, ADDED, SEAT],
  );

/**
 * The moment behind the horizon as `pastAt` folds it from the host's archive
 * (`@graview/core/past`, the module the face folds with), what the archive
 * was asked before it, and whether the present is as it was.
 */
const drawnBehind = (page, seq) =>
  page.evaluate(async ([seq, module]) => {
    const key = (snapshot) => JSON.stringify([[...snapshot.nodes].map((node) => JSON.stringify(node)).sort(), [...snapshot.edges].map((edge) => `${edge.kind}:${edge.from}->${edge.to}`).sort()]);
    const store = window.__playbackStores.find((one) => one.schema.kinds.includes("task"));
    const asked = [...(window.__archiveAsked ?? [])];
    const { askArchived, pastAt } = await import(module);
    let past = null;
    try {
      for (let turn = 0, answer; turn < 10 && (answer = askArchived(store, seq, window.__todoHistory)) && "waiting" in answer; turn++) await answer.waiting;
      past = pastAt(store, seq, window.__todoHistory ?? {});
    } catch {
      // Refused, or no moment there: no key.
    }
    return {
      key: past ? key(past.graph.snapshot()) : null,
      asked,
      present: key(store.graph.snapshot()) === window.__playbackNow,
      horizon: store.log.horizon,
      length: store.log.length,
      refused: document.querySelector('[data-testid="archive-refused"]')?.textContent?.trim() ?? null,
      alerts: document.querySelectorAll('[data-testid="timeline"] [role="alert"]').length,
      kept: document.querySelector('[data-testid="timeline-kept"]')?.textContent?.trim() ?? null,
      keptHref: document.querySelector('[data-testid="timeline-kept-action"]')?.getAttribute("href") ?? null,
      saysArchived: document.querySelector('[data-testid="timeline-horizon"]')?.textContent?.trim() ?? null,
      band: document.querySelector('[data-testid="timeline-archived"]') !== null,
    };
  }, [seq, PAST]);

/*
 * A SYNC THAT PATCHED EVERY RECORD, AS A LOG KEPT IT BEFORE (the BLT
 * Navigator's timeline): one op by the app itself, its intent every
 * record's id and every field's key joined — "t-deposit is patched: due;
 * …" — as `graview sync-seed` wrote it. The timeline is opened at now on
 * it and read: the caption's lines as drawn, whether it holds a record's id
 * or a field's key, and what "Details" lists once opened.
 */
const AN_OLD_SYNC = (page) =>
  page.evaluate(() => {
    const store = window.__playbackStores.find((one) => one.schema.kinds.includes("task"));
    const records = store.graph.allNodes().filter((node) => node.kind === "task" || node.kind === "list");
    const primitives = records.map((node) =>
      node.kind === "task"
        ? { op: "patch-node", id: node.id, before: { due: node.due ?? "\u0000graview:unset" }, after: { due: "2026-09-30" } }
        : { op: "patch-node", id: node.id, before: { order: node.order }, after: { order: node.order + 100 } },
    );
    const intent = `seed sync: ${primitives.map((one) => `${one.id} is patched: ${Object.keys(one.after).join(", ")}`).join("; ")}`;
    const at = new Date().toISOString();
    store.receive([{ id: `sync:${at}`, seq: -1, batch: `sync:${at}`, author: { kind: "system", id: "ship:sync-seed" }, intent, mutation: null, primitives, reads: [], writes: records.map((node) => node.id), at }]);
    return { records: records.length, kinds: [...new Set(records.map((node) => node.kind))].length, intent: intent.length };
  });

/** The timeline's caption as drawn: its lines, whether it is cut, and any record id or field key it or its details show. */
const captionRead = (page) =>
  page.evaluate(async () => {
    const store = window.__playbackStores.find((one) => one.schema.kinds.includes("task"));
    const caption = document.querySelector('[data-testid="timeline-caption"]');
    const style = getComputedStyle(caption);
    const lineHeight = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2;
    const details = document.querySelector('[data-testid="timeline-details"]');
    if (details && !details.open) details.querySelector("summary").click();
    await new Promise((done) => setTimeout(done, 150));
    const lines = [...(details?.querySelectorAll("li") ?? [])].map((li) => li.textContent ?? "");
    // What the watch calls a declared id: a record's id (not a plain word), a field's key, a kind's name.
    const ids = new Set(store.graph.allNodes().map((node) => node.id).filter((id) => !/^\p{L}+$/u.test(id)));
    const keys = new Set(store.schema.definitions.flatMap((definition) => [definition.kind, ...Object.keys(definition.fields?.shape ?? {}).filter((key) => /[A-Z_-]/.test(key))]));
    const said = (text) => text.split(/[^\p{L}\p{N}:_-]+/u).filter((word) => ids.has(word) || keys.has(word));
    return {
      text: caption.textContent ?? "",
      lines: Math.round(caption.getBoundingClientRect().height / lineHeight),
      cut: caption.scrollHeight > caption.clientHeight + 1,
      ids: said(caption.textContent ?? ""),
      details: { present: details !== null, open: details?.open ?? false, lines, ids: lines.flatMap(said) },
      timelineHeight: document.querySelector('[data-testid="timeline"]').getBoundingClientRect().height,
    };
  });

/** A fresh page grown and compacted under the host `archive` names, with the timeline open on its oldest kept change. */
const compactedUnder = async (page, archive) => {
  await arriveWithoutWebfonts(page, SCENE(`&fresh=1&archive=${archive}`));
  await ready(page);
  await grow(page);
  await page.waitForTimeout(300);
  const compacted = await compact(page);
  await showOldest(page);
  return { compacted, opened: await drawn(page) };
};

const report = { at: new Date().toISOString(), quick: QUICK, engines, runs: [] };
let vite;
try {
  vite = await serving("todo", portFor("todo"), repoRoot);
  for (const engine of engines) {
    const run = { engine, errors: [] };
    report.runs.push(run);
    const browser = await launchEngine(engine, { headless: !process.argv.includes("--headed") });
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await context.addInitScript(KEEP_THE_STORE);
      const page = await context.newPage();
      page.on("pageerror", (error) => run.errors.push(String(error).slice(0, 200)));
      // A fresh start, remembered from here so the pages face opens on the same history.
      await arriveWithoutWebfonts(page, SCENE("&fresh=1"));
      await ready(page);
      run.before = await drawn(page);
      // Before anything has happened, History is in the app menu all the same, and its timeline says so.
      run.historyEmpty = await historyFromTheAppMenu(page);
      run.historyEmptyLog = await page.evaluate(() => window.__playbackStores.find((one) => one.schema.kinds.includes("task")).log.length);
      await page.click('[data-testid="back-to-now"]');
      await page.waitForTimeout(400);
      run.grown = await grow(page);
      await page.waitForTimeout(500);
      run.now = await drawn(page);

      // From Activity, the app as it was after its first change.
      run.rows = await showOldest(page);
      run.opened = await drawn(page);
      run.stops = [];
      const stops = run.opened.max + 1;
      for (let index = 0; index < stops; index++) {
        await scrub(page, index);
        const shown = await drawn(page);
        const seq = shown.past === "now" ? run.grown.length : Number(shown.past);
        run.stops.push({ index, seq, shown, was: await asItWas(page, seq) });
      }
      // Stopped part way: exactly as it was there, with nothing to change.
      await scrub(page, 2);
      run.stopped = await drawn(page);
      await shot(page, `${engine}-scene-stopped`);
      run.stoppedWas = await asItWas(page, Number(run.stopped.past));
      // The player, from the start at 8×, walks to now and stops.
      await scrub(page, 0);
      await page.selectOption('[data-testid="speed"]', "8");
      await page.click('[data-testid="play"]');
      await page.waitForTimeout(400);
      run.playing = await drawn(page);
      await page.waitForFunction(() => document.querySelector('[data-testid="play"]')?.getAttribute("aria-pressed") === "false", undefined, { timeout: 20_000 }).catch(() => {});
      run.played = await drawn(page);
      await page.click('[data-testid="back-to-now"]');
      await page.waitForTimeout(400);
      run.backToNow = await drawn(page);
      // History, from the app menu, by the keyboard: the same timeline, at now.
      run.historyScene = await historyFromTheAppMenu(page);
      await page.click('[data-testid="back-to-now"]');
      await page.waitForTimeout(400);

      // The routed face, on the same history: the list of tasks as it was.
      await arriveWithoutWebfonts(page, PAGES);
      await ready(page);
      run.pagesNow = await drawn(page);
      await showOldest(page);
      await scrub(page, 0);
      run.pagesStart = await drawn(page);
      run.pagesStartWas = await asItWas(page, Number(run.pagesStart.past));
      await scrub(page, 3);
      run.pagesStopped = await drawn(page);
      await shot(page, `${engine}-pages-stopped`);
      run.pagesStoppedWas = await asItWas(page, Number(run.pagesStopped.past));
      await page.click('[data-testid="back-to-now"]');
      await page.waitForTimeout(400);
      run.pagesBack = await drawn(page);
      run.historyPages = await historyFromTheAppMenu(page);
      await page.click('[data-testid="back-to-now"]');
      await page.waitForTimeout(400);
      // "Restore to here": every change since taken back as one, which is undone as one.
      await showOldest(page);
      await scrub(page, 2);
      const restoredTo = Number((await drawn(page)).past);
      run.restoreOffered = (await drawn(page)).restore;
      await page.click('[data-testid="restore-here"]');
      await page.waitForTimeout(500);
      run.restored = await drawn(page);
      run.restoredStore = await page.evaluate(async ([seq, module, touchedModule]) => {
        const { pastOf } = await import(module);
        const { untouched, touchedOf, toucherOf } = await import(touchedModule);
        const store = window.__playbackStores.find((one) => one.schema.kinds.includes("task"));
        // The app's own fields and links, as they stood. When a record was last touched is the framework's, and an undo
        // stamps its own time (core's `touched.ts`): the records the restore wrote say it, every other says what it said
        // before it, and none is made at another time.
        const key = (snapshot) => JSON.stringify([[...snapshot.nodes].map((node) => JSON.stringify(untouched(node))).sort(), [...snapshot.edges].map((edge) => `${edge.kind}:${edge.from}->${edge.to}`).sort()]);
        const last = store.batches().at(-1);
        const now = store.graph.snapshot();
        const was = pastOf(store, seq).graph.snapshot();
        const justBefore = pastOf(store, store.log.length - last.ops.length).graph.snapshot();
        const said = (snapshot, id) => touchedOf(snapshot.nodes.find((one) => one.id === id) ?? {});
        const wrote = new Set(last.ops.flatMap((op) => [...op.writes]));
        const toucher = (id) => last.ops.filter((op) => [...op.writes].includes(id)).at(-1);
        const wrong = [...now.nodes].flatMap((node) => {
          const [then, before, after] = [said(was, node.id), said(justBefore, node.id), touchedOf(node)];
          const made = after.createdAt === then.createdAt && after.createdBy === then.createdBy;
          const touched = wrote.has(node.id) ? after.updatedAt === toucher(node.id).at && after.updatedBy === toucherOf(toucher(node.id).author) : after.updatedAt === before.updatedAt && after.updatedBy === before.updatedBy;
          return made && touched ? [] : [{ id: node.id, wrote: wrote.has(node.id), then, before, after }];
        });
        const unlike = [...now.nodes].flatMap((node) => {
          const then = was.nodes.find((one) => one.id === node.id);
          return then && JSON.stringify(untouched(node)) === JSON.stringify(untouched(then)) ? [] : [{ now: node, then: then ?? null }];
        });
        return { same: key(now) === key(was), unlike, touched: { wrote: [...wrote], wrong }, oneUndo: last.ops.every((op) => op.undoes !== undefined), intent: last.intent };
      }, [restoredTo, PAST, TOUCHED]);
      await context.close();

      // A sync's tick from a log kept before, every record's id in its intent: one line or two, no id, the rest behind "Details" — wide and on a phone.
      run.oldSync = [];
      for (const width of [1280, 390]) {
        const syncContext = await browser.newContext({ viewport: { width, height: 844 } });
        await syncContext.addInitScript(KEEP_THE_STORE);
        const synced = await syncContext.newPage();
        synced.on("pageerror", (error) => run.errors.push(String(error).slice(0, 200)));
        await arriveWithoutWebfonts(synced, SCENE("&fresh=1"));
        await ready(synced);
        const sync = await AN_OLD_SYNC(synced);
        await synced.waitForTimeout(300);
        const opened = await historyFromTheAppMenu(synced);
        await synced.waitForTimeout(300);
        await shot(synced, `${engine}-history-one-line-${width}`);
        const read = await captionRead(synced);
        await shot(synced, `${engine}-history-details-${width}`);
        run.oldSync.push({ width, sync, opened: opened.shown.timeline, read });
        await syncContext.close();
      }

      // FR-196: a compacted store, its archive handed back by the host; then a host that refuses, and one that keeps none.
      const behindContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await behindContext.addInitScript(KEEP_THE_STORE);
      await behindContext.addInitScript(HAND_THE_ARCHIVE, KEPT_SENTENCE);
      const behind = await behindContext.newPage();
      behind.on("pageerror", (error) => run.errors.push(String(error).slice(0, 200)));
      const kept = await compactedUnder(behind, "kept");
      run.compacted = { horizon: kept.compacted.horizon, length: kept.compacted.length, archived: kept.compacted.archived };
      run.archiveOpened = { max: kept.opened.max, index: kept.opened.index };
      await scrub(behind, 1);
      await behind.waitForFunction(() => document.querySelector('[data-testid="timeline"]')?.getAttribute("data-graview-past") === "1", undefined, { timeout: 20_000 }).catch(() => {});
      run.atOne = { shown: await drawn(behind), store: await drawnBehind(behind, 1), was: kept.compacted.whole[1] };
      await shot(behind, `${engine}-scene-behind-the-horizon`);
      const last = kept.compacted.horizon - 1;
      await scrub(behind, last);
      await behind.waitForFunction((seq) => document.querySelector('[data-testid="timeline"]')?.getAttribute("data-graview-past") === String(seq), last, { timeout: 20_000 }).catch(() => {});
      run.atLastArchived = { shown: await drawn(behind), store: await drawnBehind(behind, last), was: kept.compacted.whole[last] };
      await scrub(behind, 0);
      run.atStart = { shown: await drawn(behind), store: await drawnBehind(behind, 0), was: kept.compacted.whole[0] };

      const refusing = await compactedUnder(behind, "refuses");
      await scrub(behind, 1);
      await behind.waitForSelector('[data-testid="archive-refused"]', { timeout: 20_000 }).catch(() => {});
      run.refused = { opened: refusing.opened.past, shown: await drawn(behind), store: await drawnBehind(behind, 1) };

      const none = await compactedUnder(behind, "none");
      await scrub(behind, 0);
      run.noArchive = { horizon: none.compacted.horizon, opened: none.opened, shown: await drawn(behind), store: await drawnBehind(behind, none.compacted.horizon) };

      // FR-213, FR-214: a plan's window, its archive beginning at an epoch and answered for the seat; then a host whose history is kept since after every archived change.
      const windowed = await compactedUnder(behind, "window");
      const keptFrom = windowed.compacted.keptFrom;
      // Every seq behind the horizon is a stop until the archive is read; once it is, the epoch it begins at is the first.
      await scrub(behind, keptFrom);
      await behind.waitForFunction((seq) => document.querySelector('[data-testid="timeline"]')?.getAttribute("data-graview-past") === String(seq), keptFrom, { timeout: 20_000 }).catch(() => {});
      await behind.waitForTimeout(300);
      run.window = { keptFrom, horizon: windowed.compacted.horizon, shown: await drawn(behind), store: await drawnBehind(behind, keptFrom), was: windowed.compacted.whole[keptFrom] };
      await shot(behind, `${engine}-scene-kept-window`);
      await scrub(behind, 1);
      run.window.after = { shown: await drawn(behind), store: await drawnBehind(behind, keptFrom + 1), was: windowed.compacted.whole[keptFrom + 1] };

      const before = await compactedUnder(behind, "before");
      await scrub(behind, 0);
      run.before = { horizon: before.compacted.horizon, opened: before.opened, shown: await drawn(behind), store: await drawnBehind(behind, before.compacted.horizon) };
      await behindContext.close();
    } catch (error) {
      run.error = String(error).slice(0, 1200);
    } finally {
      await browser.close();
    }
  }
} catch (error) {
  report.error = String(error).slice(0, 1200);
} finally {
  vite?.stop();
}

const every = (holds) => report.runs.length > 0 && report.runs.every((run) => !run.error && holds(run));
/** A face shows a moment exactly as it was: the added tasks `pastOf` holds and no other, and the deposit as it was called. */
const exactly = (shown, was, which = "added") => shown && was && JSON.stringify([...shown.added].sort()) === JSON.stringify([...was[which]].sort()) && shown.early === (was.deposit === "Pay the deposit early") && shown.deposit === (was.deposit !== null);
report.checks = {
  // Activity lists the latest changes, newest first: its oldest row opens the app as it stood just after that change.
  theTimelineOpensFromARowOfActivity: every((run) => run.rows > 0 && run.opened.timeline && /^As of /.test(run.opened.asOf ?? "") && run.opened.past === String(run.grown.batches - run.rows + 1)),
  aTickPerChangeMarkedByWhoMadeIt: every((run) => run.opened.ticks.length === 6 && run.opened.ticks.filter((tick) => tick.maker === "agent").length === 1 && run.opened.ticks.filter((tick) => tick.maker === "you").length === 5),
  scrubbingFromTheStartShowsTheAppGrow: every((run) => {
    const counts = run.stops.map((stop) => stop.shown.added.length);
    return counts[0] === 0 && counts.at(-1) === ADDED.length && counts.every((count, at) => at === 0 || count >= counts[at - 1]);
  }),
  everyStopShowsTheAppExactlyAsItWas: every((run) => run.stops.every((stop) => exactly(stop.shown, stop.was))),
  stoppingPartWayShowsItExactlyAsItWas: every((run) => run.stopped.past !== "now" && exactly(run.stopped, run.stoppedWas) && run.stopped.caption?.length > 0),
  nothingIsOfferedToChangeInThePast: every((run) => run.stops.filter((stop) => stop.shown.past !== "now").every((stop) => stop.shown.undo === 0 && stop.shown.acts === 0 && !stop.shown.seat) && run.pagesStopped.acts === 0 && run.pagesStopped.pressable === 0 && run.pagesNow.pressable > 0),
  thePlayerWalksToNowAtItsSpeed: every((run) => run.playing.playing && !run.played.playing && run.played.index === run.played.max && run.played.past === "now"),
  backToNowIsNow: every((run) => !run.backToNow.timeline && run.backToNow.added.length === ADDED.length && run.backToNow.early),
  theRoutedFaceRedrawsThePlaceAsItWas: every((run) => run.pagesNow.added.length === ADDED.length - 1 && /^As of /.test(run.pagesStart.asOf ?? "") && exactly(run.pagesStart, run.pagesStartWas, "open") && exactly(run.pagesStopped, run.pagesStoppedWas, "open") && run.pagesBack.added.length === ADDED.length - 1 && !run.pagesBack.timeline),
  // Roadmap f-host-opens-history: one row in the app menu, named "History", reached by the keyboard, opens the timeline at now on both faces, puts the menu away and hands the keyboard to its scrubber.
  historyInTheAppMenuOpensTheTimelineAtNowOnBothFaces: every((run) =>
    [run.historyScene, run.historyPages].every(
      (at) => at && at.named === 1 && at.reached && !at.menuOpen && at.keyboard === "scrubber" && at.shown.timeline && at.shown.past === "now" && at.shown.asOf === "Now" && at.shown.ticks.length === 6 && at.shown.index === at.shown.max,
    ),
  ),
  historyIsInTheAppMenuBeforeAnythingHasHappenedAndSaysNoChangesYet: every((run) => run.historyEmptyLog === 0 && run.historyEmpty?.named === 1 && run.historyEmpty.shown.timeline && run.historyEmpty.shown.caption === "No changes yet" && run.historyEmpty.shown.ticks.length === 0),
  restoreToHereIsOneChangeBackToThatMoment: every((run) => run.restoreOffered && !run.restored.timeline && run.restoredStore?.same && run.restoredStore.touched.wrote.length > 0 && run.restoredStore.touched.wrong.length === 0 && run.restoredStore?.oneUndo && /^Restore to /.test(run.restoredStore?.intent ?? "")),
  // FR-196: with the host's archive the scrubber reaches the start, and seq 1 is drawn as the uncompacted store stood there.
  aCompactedStoresScrubberReachesSeqOneThroughTheArchive: every((run) => run.compacted?.horizon > 1 && run.compacted.archived === run.compacted.horizon && run.atOne?.shown.past === "1" && run.atOne.shown.index === 1 && run.atStart?.shown.past === "0"),
  theMomentBehindTheHorizonIsTheUncompactedStoresGraph: every((run) => [run.atOne, run.atLastArchived, run.atStart].every((at) => at?.store.key !== null && at.store.key === at.was.key && exactly(at.shown, at.was))),
  theArchiveIsReadInChunksNotPerTick: every((run) => run.atStart?.store.asked.length === 1 && run.atStart.store.asked[0][0] === 0 && run.atStart.store.asked[0][1] === run.compacted.horizon),
  nothingIsRestoredOrChangedBehindTheHorizon: every((run) => [run.atOne, run.atLastArchived].every((at) => !at.shown.restore && at.shown.acts === 0 && at.shown.undo === 0 && at.store.present && at.store.horizon === run.compacted.horizon)),
  aRefusedArchiveIsSaidAndThePresentIsUntouched: every((run) => /Forbidden/.test(run.refused?.store.refused ?? "") && run.refused.store.present && run.refused.store.length === run.compacted.length && run.refused.shown.past === run.refused.opened),
  withoutAnArchiveTheTimelineBeginsAtTheHorizonAndSaysSo: every((run) => /archived/.test(run.noArchive?.store.saysArchived ?? "") && !run.noArchive.store.band && run.noArchive.shown.past === String(run.noArchive.horizon)),
  // FR-213, FR-214: a plan's window of history is a quiet line with its link, its first stop the epoch the archive begins at, drawn as it stood; nothing wholly before the kept time is asked.
  aHostsKeptWindowIsAQuietLineWithItsLinkNotAnAlert: every((run) => [run.window, run.before].every((at) => at?.store.kept?.startsWith(KEPT_SENTENCE) && at.store.keptHref === "#plans" && at.store.alerts === 0 && at.store.refused === null && at.store.present)),
  theScrubbersFirstStopIsTheEpochTheArchiveBeginsAtDrawnAsItStood: every((run) => run.window?.keptFrom > 0 && run.window.keptFrom < run.window.horizon && run.window.shown.past === String(run.window.keptFrom) && run.window.shown.index === 0 && run.window.store.key === run.window.was.key && exactly(run.window.shown, run.window.was) && run.window.after.store.key === run.window.after.was.key && exactly(run.window.after.shown, run.window.after.was)),
  aRangeWhollyBeforeTheKeptTimeIsNeverAsked: every((run) => run.before?.store.asked.length === 0 && run.before.shown.past === String(run.before.horizon) && run.before.shown.index === 0),
  // A change of many records is said in a line or two a person reads, never a wall of ids: wide and at a phone's width.
  aSyncOfManyRecordsIsCaptionedInTwoLinesAtMost: every((run) => run.oldSync?.length === 2 && run.oldSync.every((at) => at.sync.records >= 10 && at.opened && at.read.text.length > 0 && at.read.lines <= 2 && !at.read.cut)),
  noTickCaptionShowsARecordsIdOrAFieldsKey: every((run) => run.oldSync?.length === 2 && run.oldSync.every((at) => at.read.ids.length === 0 && at.read.details.ids.length === 0)),
  whatAChangeDidKindByKindIsBehindDetails: every((run) => run.oldSync?.length === 2 && run.oldSync.every((at) => at.read.details.present && at.read.details.open && at.read.details.lines.length === at.sync.kinds)),
  noPageErrors: every((run) => run.errors.length === 0),
};
report.ok = Object.values(report.checks).every(Boolean) && !report.error;
mkdirSync(resolve(repoRoot, "docs"), { recursive: true });
// An engine a part (lib/parts.mjs): a part writes beside the harness's verdict, which the chain makes from the parts.
writeFileSync(partPath(resolve(repoRoot, "docs/playback.json")), `${JSON.stringify(report, null, 2)}\n`);
for (const [name, ok] of Object.entries(report.checks)) process.stdout.write(`${ok ? "✓" : "✗"} ${name}\n`);
if (report.error) process.stdout.write(`\n${report.error}\n`);
for (const run of report.runs) if (run.error) process.stdout.write(`\n${run.engine}: ${run.error}\n`);
process.stdout.write(`wrote ${partPath("docs/playback.json")}\n`);
process.exit(report.ok ? 0 : 1);
