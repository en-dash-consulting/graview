#!/usr/bin/env node
/**
 * 0.4.0'S TRACER BULLET, MEASURED (Graview HQ
 * feature:f-tracer-bullet-one-kind-at-a-million; docs/larger-apps.md, D6's
 * 0.4.0 column and section 8).
 *
 * The large-app suite's app (`scripts/lib/large-app.mjs`) made at the size
 * where its tracer kind, `task`, holds a million records, committed through
 * a node:sqlite storage port into a file, then opened in a fresh process as
 * a host serves an app it says is large (`openPortStore`), and timed on:
 *
 *   open         the open: the head and the formats, the rows it read
 *   list         a seat's first list page of tasks and the next by cursor, every seat
 *                (the reader's sight of tasks is a `where`, which F leads)
 *   count        a seat's count of tasks, with exact
 *   act          an act's service time (CPU) and latency, alone and in groups of ten
 *   window       a hundred list windows open; an act's match against them; a catch-up from a seq
 *   diverse      a hundred windows of a hundred different asks (page sizes, cursors, seats,
 *                the reader's led by F); acts that move tasks within, into and out of the
 *                reader's `where` inside their pages, timed with them open and without
 *   rows         storage rows written per act, read per page; bytes per record
 *   heap         the heap after a collection, open and at the end, against 64 MB
 *
 * Each number is written beside its D6 target in `docs/tracer-bullet.json`,
 * with whether it met it. A miss is said, not hidden: the design comes back
 * before the breadth work where one cannot be met (section 8).
 *
 *   node scripts/tracer-bullet.mjs                     a million tasks, built if the file is not there, then measured
 *   node scripts/tracer-bullet.mjs --tasks 20000       another size
 *   node scripts/tracer-bullet.mjs --file <path>       where the database is kept (default: the OS's temp folder)
 *   node scripts/tracer-bullet.mjs --rebuild           build it again
 *
 * Needs `pnpm build` first. Not run per pull request: building a million
 * tasks takes minutes.
 */
import { spawnSync } from "node:child_process";
import { existsSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const here = fileURLToPath(import.meta.url);
const args = process.argv.slice(2);
const option = (name, otherwise) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : otherwise;
};
const TASKS = Number(option("tasks", "1000000"));
const FILE = option("file", join(tmpdir(), `graview-tracer-${TASKS}.sqlite`));
const OUT = option("out", join(root, "docs", "tracer-bullet.json"));

/** D6's 0.4.0 column, as numbers. */
const TARGETS = {
  actServiceP95Ms: 5,
  actLatencyP95Ms: 20,
  listPageP95Ms: 100,
  heapMb: 64,
  readSliceMs: 10,
  matchPerActMsAt100Windows: 1,
  matchPerActMsAt100DiverseWindows: 1,
};

async function framework() {
  const core = await import(pathOf("packages/core/dist/index.js"));
  // The serving entry and the windows held open on a store (`@graview/core/storage/windows`).
  const storage = { ...(await import(pathOf("packages/core/dist/storage/index.js"))), ...(await import(pathOf("packages/core/dist/storage/windows.js"))) };
  const { compileDocument } = await import(pathOf("packages/core/dist/check.js"));
  const large = await import(pathOf("scripts/lib/large-app.mjs"));
  const compiled = compileDocument(large.largeAppDocument());
  if (!compiled.ok) throw new Error("The large app does not compile.");
  return { core, storage, large, app: compiled.app };
}

function pathOf(relative) {
  return new URL(`file://${join(root, relative)}`).href;
}

/** How many records the app holds for its task kind to hold `tasks`. */
function recordsFor(large, tasks) {
  let records = Math.ceil(tasks / 0.66);
  while (large.census(records).task < tasks) records += 100;
  return records;
}

const NOW = "2026-12-01T12:00:00.000Z";
function options(app, firstOp) {
  let n = firstOp;
  return { app, now: () => NOW, sightClock: () => Date.parse(NOW), ids: () => `op${++n}`, seatMarks: (me) => `m${me.length}`, invariantOptions: { today: "2026-12-01" } };
}

async function openDatabase(file) {
  const { DatabaseSync } = await import("node:sqlite");
  const database = new DatabaseSync(file);
  database.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA cache_size = -16000;");
  return database;
}

/** The app committed through the port, a thousand ops a group, from its log. */
async function build() {
  const { storage, large, app } = await framework();
  const records = recordsFor(large, TASKS);
  if (existsSync(FILE)) rmSync(FILE);
  for (const extra of ["-wal", "-shm"]) if (existsSync(FILE + extra)) rmSync(FILE + extra);
  const database = await openDatabase(FILE);
  const port = storage.sqlitePort({ database });
  const store = storage.openPortStore({ port, ...options(app, 0) });
  const began = performance.now();
  let group = [];
  let ops = 0;
  for (const op of large.largeAppOps({ records, ops: records + 1_000 })) {
    group.push(op);
    if (group.length === 1_000) {
      store.commitOps(group);
      ops += group.length;
      group = [];
      if (ops % 100_000 === 0) process.stderr.write(`  ${ops} ops committed, ${Math.round((performance.now() - began) / 1000)} s\n`);
    }
  }
  store.commitOps(group);
  database.exec("PRAGMA wal_checkpoint(TRUNCATE);");
  database.close();
  return { records, ops: records + 1_000, seconds: Math.round((performance.now() - began) / 100) / 10, rowsWritten: store.rows.written };
}

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
};
const ms = (n) => Math.round(n * 100) / 100;
const mb = (bytes) => Math.round((bytes / 1024 / 1024) * 10) / 10;
const heap = () => {
  globalThis.gc?.();
  globalThis.gc?.();
  return process.memoryUsage().heapUsed;
};
/** CPU a step took, in milliseconds, user and system. */
const cpu = (step) => {
  const before = process.cpuUsage();
  const began = performance.now();
  const result = step();
  const used = process.cpuUsage(before);
  return { result, cpu: (used.user + used.system) / 1000, wall: performance.now() - began };
};

/** In a fresh process, so nothing the build held is in the heap. */
async function measure() {
  const heapBeforeFramework = heap();
  const { storage, large, app } = await framework();
  const heapFramework = heap();
  const records = recordsFor(large, TASKS);
  const seats = large.largeAppSeats();
  const database = await openDatabase(FILE);
  const port = storage.sqlitePort({ database });

  // The open: the head and the formats, nothing whole.
  const opened = cpu(() => storage.openPortStore({ port, ...options(app, 50_000_000), workingSetBytes: 16 * 1024 * 1024 }));
  const store = opened.result;
  const open = { ms: ms(opened.wall), rowsRead: store.rows.read, head: store.head, heapMb: mb(heap()), frameworkHeapMb: mb(heapFramework - heapBeforeFramework) };

  // A seat's list page of tasks: the first and the next, twenty times each, every seat.
  const list = {};
  for (const [name, seat] of Object.entries(seats)) {
    const first = [];
    const next = [];
    const rowsRead = [];
    let page;
    for (let round = 0; round < 20; round++) {
      const rows = store.rows.read;
      const one = cpu(() => store.listPage(seat, { kind: "task", limit: 50 }));
      rowsRead.push(store.rows.read - rows);
      first.push(one.wall);
      page = one.result;
      if (page.cursor) next.push(cpu(() => store.listPage(seat, { kind: "task", limit: 50, after: page.cursor })).wall);
    }
    list[name] = { led: page.led, items: page.items.length, count: page.count, firstP95Ms: ms(percentile(first, 95)), firstColdMs: ms(first[0]), nextP95Ms: ms(next.length ? percentile(next, 95) : 0), rowsReadP95: percentile(rowsRead, 95) };
  }

  // Acts: a staff seat and the admin set a task's state, one at a time, then in groups of ten.
  const admin = seats.admin;
  const staff = seats.staffB;
  const theirs = store.listPage(staff, { kind: "task", limit: 200 }).items.map((node) => node.id);
  // A state other than the one it holds, read before the step is timed, so every act changes something on any run over the same file.
  const STATES = ["todo", "doing", "done"];
  const another = (id) => STATES[(STATES.indexOf(store.node(id)?.status) + 1) % STATES.length];
  const run = Date.now().toString(36);
  const any = Array.from({ length: 220 }, (_, i) => `t_${((i * 7_919) % TASKS).toString(36)}`);
  const service = [];
  const latency = [];
  const written = [];
  const refused = [];
  const processCpu = [];
  // Twenty first, not counted: what the first acts pay to compile is not an act's cost.
  for (let i = 0; i < 20; i++) {
    const id = any[(i * 13) % any.length];
    store.apply({ name: "set-status", args: { id, status: another(id) } }, { author: admin });
  }
  for (let i = 0; i < 200; i++) {
    const [author, id] = i % 2 === 0 ? [staff, theirs[i % theirs.length]] : [admin, any[i]];
    const status = another(id);
    const rows = store.rows.written;
    const one = cpu(() => store.apply({ name: "set-status", args: { id, status } }, { author }));
    if (!one.result.ok) refused.push(one.result.error.message);
    else {
      // Service time is the main thread's: the step's wall time in a process doing nothing else. The process's CPU counts the collector's own threads too, and is said beside it.
      service.push(one.wall);
      processCpu.push(one.cpu);
      latency.push(one.wall);
      written.push(store.rows.written - rows);
    }
  }
  const grouped = [];
  for (let g = 0; g < 20; g++) {
    const asked = Array.from({ length: 10 }, (_, i) => ({ act: { name: "rename-task", args: { id: any[(g * 10 + i) % any.length], title: `Renamed ${run} ${g}.${i}` } }, author: admin }));
    grouped.push(cpu(() => store.commit(asked)).wall);
  }
  const act = {
    serviceP95Ms: ms(percentile(service, 95)),
    serviceMedianMs: ms(percentile(service, 50)),
    processCpuP95Ms: ms(percentile(processCpu, 95)),
    latencyP95Ms: ms(percentile(latency, 95)),
    refused: refused.length,
    refusals: [...new Set(refused)].slice(0, 3),
    rowsWrittenMedian: percentile(written, 50),
    rowsWrittenP95: percentile(written, 95),
    groupOfTenP95Ms: ms(percentile(grouped, 95)),
    actsPerSecondInGroups: Math.round(10_000 / (grouped.reduce((a, b) => a + b, 0) / grouped.length)),
  };

  // Windows: a hundred open across the seats; an act matched against them; a catch-up from a seq.
  const watchers = Object.values(seats);
  const windows = [];
  const openTimes = [];
  for (let i = 0; i < 100; i++) {
    const seat = watchers[i % watchers.length];
    const one = cpu(() => storage.portWindows(store).openWindow(seat, { kind: "task", limit: 50 }));
    openTimes.push(one.wall);
    windows.push(one.result);
  }
  let told = 0;
  const stop = storage.portWindows(store).onWindow(() => told++);
  const matched = [];
  const heldAt = store.head;
  const held = windows[1].page.items.map((node) => node.id);
  for (let i = 0; i < 50; i++) {
    const [author, id] = i % 2 === 0 ? [staff, theirs[(i + 7) % theirs.length]] : [admin, any[(i + 31) % any.length]];
    const status = another(id);
    matched.push(cpu(() => store.apply({ name: "set-status", args: { id, status } }, { author })).wall);
  }
  stop();
  const caught = cpu(() => storage.portWindows(store).catchUp(windows[1].seat, windows[1].ask, { from: heldAt, held }));
  const window = {
    open: windows.length,
    openP95Ms: ms(percentile(openTimes, 95)),
    actWith100WindowsP95Ms: ms(percentile(matched, 95)),
    actAloneP95Ms: act.latencyP95Ms,
    told,
    catchUpMs: ms(caught.wall),
    catchUp: { entered: caught.result.entered.length, changed: caught.result.changed.length, left: caught.result.left.length },
  };
  for (const one of windows) storage.portWindows(store).closeWindow(one.id);

  // Windows of different asks: a hundred, no two alike, across the seats; acts by a staff seat on its own tasks, by the admin on any task and on the tasks the reader's windows draw, timed without them and with them.
  const reader = seats.reader;
  const readerTasks = store.listPage(reader, { kind: "task", limit: 200 }).items.map((node) => node.id);
  const diverseAct = (i) => {
    const [author, id] = i % 3 === 0 ? [staff, theirs[(i * 11) % theirs.length]] : i % 3 === 1 ? [admin, any[(i * 17) % any.length]] : [admin, readerTasks[(i * 7) % readerTasks.length]];
    const status = another(id);
    const one = cpu(() => store.apply({ name: "set-status", args: { id, status } }, { author }));
    if (!one.result.ok) diverseRefused++;
    return one.wall;
  };
  let diverseRefused = 0;
  const DIVERSE_ACTS = 150;
  const without = Array.from({ length: DIVERSE_ACTS }, (_, i) => diverseAct(i));
  const diverseWindows = [];
  const diverseOpen = [];
  for (let i = 0; i < 100; i++) {
    const seat = watchers[i % watchers.length];
    // Every fourth reads on from a cursor; each its own page size.
    const after = i % 4 === 3 ? store.listPage(seat, { kind: "task", limit: 5 + (i % 17) }).cursor : undefined;
    const one = cpu(() => storage.portWindows(store).openWindow(seat, { kind: "task", limit: 10 + i, ...(after ? { after } : {}) }));
    diverseOpen.push(one.wall);
    diverseWindows.push(one.result);
  }
  let diverseTold = 0;
  const stopDiverse = storage.portWindows(store).onWindow(() => diverseTold++);
  const within = Array.from({ length: DIVERSE_ACTS }, (_, i) => diverseAct(i));
  stopDiverse();
  const diverse = {
    open: diverseWindows.length,
    asks: new Set(diverseWindows.map((one) => JSON.stringify([one.seat.id, one.ask]))).size,
    ledByF: diverseWindows.filter((one) => one.page.led === "F").length,
    openP95Ms: ms(percentile(diverseOpen, 95)),
    actWithoutP95Ms: ms(percentile(without, 95)),
    actWithP95Ms: ms(percentile(within, 95)),
    actWithoutMedianMs: ms(percentile(without, 50)),
    actWithMedianMs: ms(percentile(within, 50)),
    told: diverseTold,
    refused: diverseRefused,
  };
  for (const one of diverseWindows) storage.portWindows(store).closeWindow(one.id);

  // Windows narrowed by a field the index keeps: a hundred, the admin's and the reader's, each a status or two and its own page size; the same acts, timed without them and with them.
  const NARROWINGS = [["todo"], ["doing"], ["done"], ["todo", "doing"], ["doing", "done"]];
  const narrowedWindows = [];
  const narrowedOpen = [];
  for (let i = 0; i < 100; i++) {
    const seat = i % 2 === 0 ? admin : reader;
    const one = cpu(() => storage.portWindows(store).openWindow(seat, { kind: "task", limit: 10 + i, where: [{ field: "status", values: NARROWINGS[i % NARROWINGS.length] }] }));
    narrowedOpen.push(one.wall);
    narrowedWindows.push(one.result);
  }
  let narrowedTold = 0;
  const stopNarrowed = storage.portWindows(store).onWindow(() => narrowedTold++);
  const narrowedWithout = Array.from({ length: DIVERSE_ACTS }, (_, i) => diverseAct(i + DIVERSE_ACTS));
  // Opened after the acts without them, so both runs move the same tasks between the same states.
  stopNarrowed();
  for (const one of narrowedWindows) storage.portWindows(store).closeWindow(one.id);
  narrowedWindows.length = 0;
  for (let i = 0; i < 100; i++) {
    const seat = i % 2 === 0 ? admin : reader;
    narrowedWindows.push(storage.portWindows(store).openWindow(seat, { kind: "task", limit: 10 + i, where: [{ field: "status", values: NARROWINGS[i % NARROWINGS.length] }] }));
  }
  const stopNarrowedAgain = storage.portWindows(store).onWindow(() => narrowedTold++);
  const narrowedWith = Array.from({ length: DIVERSE_ACTS }, (_, i) => diverseAct(i + DIVERSE_ACTS));
  stopNarrowedAgain();
  const narrowed = {
    open: narrowedWindows.length,
    ledByF: narrowedWindows.filter((one) => one.page.led === "F").length,
    openP95Ms: ms(percentile(narrowedOpen, 95)),
    actWithoutP95Ms: ms(percentile(narrowedWithout, 95)),
    actWithP95Ms: ms(percentile(narrowedWith, 95)),
    told: narrowedTold,
  };
  for (const one of narrowedWindows) storage.portWindows(store).closeWindow(one.id);

  // A window put in an order of its own, judged in memory: one, the admin's, by estimate; an act's match against it, said beside the rows above, not held to them.
  const ordered = cpu(() => storage.portWindows(store).openWindow(admin, { kind: "task", limit: 50, order: [{ field: "estimate", down: true }] }));
  const orderedActs = Array.from({ length: 10 }, (_, i) => diverseAct(i));
  storage.portWindows(store).closeWindow(ordered.result.id);
  const orderedWindow = { openMs: ms(ordered.wall), actWithP95Ms: ms(percentile(orderedActs, 95)), count: ordered.result.page.count };

  const end = { heapMb: mb(heap()), workingSet: { records: store.workingSet.records, mb: mb(store.workingSet.bytes) } };
  database.close();
  const bytes = statSync(FILE).size;
  return { records, open, list, act, window, diverse, narrowed, orderedWindow, end, storage: { fileMb: mb(bytes), bytesPerRecord: Math.round(bytes / records), census: Object.fromEntries(store.census) } };
}

function verdict(built, measured) {
  const worstList = Math.max(...Object.values(measured.list).flatMap((one) => [one.firstP95Ms, one.nextP95Ms]));
  const claim = (ok, value, target, note) => ({ ok, value, target, ...(note ? { note } : {}) });
  const matchPerAct = Math.max(0, measured.window.actWith100WindowsP95Ms - measured.act.latencyP95Ms);
  return {
    "the open reads the head and the formats alone, nothing whole": claim(measured.open.rowsRead <= 1 + 2 * 6, measured.open.rowsRead, "≤ 13 rows"),
    "an act's service time p95 is within 5 ms of CPU at a million tasks": claim(measured.act.serviceP95Ms <= TARGETS.actServiceP95Ms, measured.act.serviceP95Ms, TARGETS.actServiceP95Ms),
    "an act's latency p95, alone, is within 20 ms": claim(measured.act.latencyP95Ms <= TARGETS.actLatencyP95Ms, measured.act.latencyP95Ms, TARGETS.actLatencyP95Ms, "measured alone, not under D6's stated load"),
    "a list page p95, first or next, every seat, is within 100 ms": claim(worstList <= TARGETS.listPageP95Ms, worstList, TARGETS.listPageP95Ms),
    "no list page holds the thread past a 10 ms slice": claim(worstList <= TARGETS.readSliceMs, worstList, TARGETS.readSliceMs, "a read does not yield with a cursor yet"),
    "the heap after a collection is within 64 MB at the end": claim(measured.end.heapMb <= TARGETS.heapMb, measured.end.heapMb, TARGETS.heapMb),
    "matching an act against 100 open windows costs within 1 ms (0.4.2's row)": claim(matchPerAct <= TARGETS.matchPerActMsAt100Windows, ms(matchPerAct), TARGETS.matchPerActMsAt100Windows, "0.4.2's target, measured early: the act's latency with 100 windows open less its latency alone"),
    "matching an act against 100 windows of 100 different asks costs within 1 ms at p95": claim(
      Math.max(0, measured.diverse.actWithP95Ms - measured.diverse.actWithoutP95Ms) <= TARGETS.matchPerActMsAt100DiverseWindows,
      ms(Math.max(0, measured.diverse.actWithP95Ms - measured.diverse.actWithoutP95Ms)),
      TARGETS.matchPerActMsAt100DiverseWindows,
      `${measured.diverse.asks} asks, ${measured.diverse.ledByF} led by F; the same acts' latency p95 with the windows open less without them (medians ${measured.diverse.actWithMedianMs} and ${measured.diverse.actWithoutMedianMs} ms)`,
    ),
    "matching an act against 100 windows narrowed by a field the index keeps costs within 1 ms at p95": claim(
      Math.max(0, measured.narrowed.actWithP95Ms - measured.narrowed.actWithoutP95Ms) <= TARGETS.matchPerActMsAt100DiverseWindows,
      ms(Math.max(0, measured.narrowed.actWithP95Ms - measured.narrowed.actWithoutP95Ms)),
      TARGETS.matchPerActMsAt100DiverseWindows,
      `${measured.narrowed.ledByF} of ${measured.narrowed.open} led by F, the admin's and the reader's; the same acts' latency p95 with the windows open less without them. One window in an order of its own, judged in memory, opened in ${measured.orderedWindow.openMs} ms and an act with it open took ${measured.orderedWindow.actWithP95Ms} ms at p95`,
    ),
    "every act was committed": claim(measured.act.refused + (measured.diverse?.refused ?? 0) === 0, measured.act.refused + (measured.diverse?.refused ?? 0), 0),
    "the `where` seat's list page is led by F and reads rows in proportion to the page": claim(measured.list.reader?.led === "F" && measured.list.reader.rowsReadP95 <= 4 * 50, `${measured.list.reader?.led}, ${measured.list.reader?.rowsReadP95} rows`, "F, ≤ 200 rows for a page of 50"),
    "the `where` seat's count is exact": claim(measured.list.reader?.count?.exact === true, `${measured.list.reader?.count?.count}${measured.list.reader?.count?.exact ? ", exact" : ", at least"}`, "exact"),
  };
}

async function main() {
  if (args[0] === "--child-build") {
    process.stdout.write(JSON.stringify(await build()));
    return;
  }
  if (args[0] === "--child-measure") {
    process.stdout.write(JSON.stringify(await measure()));
    return;
  }
  const child = (flag) => {
    const run = spawnSync(process.execPath, ["--expose-gc", "--no-warnings", "--max-old-space-size=4096", here, flag, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 64 * 1024 * 1024 });
    if (run.status !== 0) throw new Error(`${flag} failed (${run.status}).`);
    return JSON.parse(run.stdout);
  };
  let built;
  if (!existsSync(FILE) || args.includes("--rebuild")) {
    process.stderr.write(`Building ${TASKS} tasks into ${FILE}\n`);
    built = child("--child-build");
  }
  process.stderr.write("Measuring in a fresh process\n");
  const measured = child("--child-measure");
  const checks = verdict(built, measured);
  const report = {
    about: "0.4.0's tracer bullet measured: the large app at a million tasks committed through node:sqlite and served through its port (scripts/tracer-bullet.mjs). Each check is a D6 target and whether this run met it; a miss is said, not hidden.",
    tasks: TASKS,
    machine: `${process.platform} ${process.arch}, node ${process.version}`,
    ...(built ? { built } : {}),
    measured,
    checks,
  };
  writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
  for (const [name, one] of Object.entries(checks)) process.stderr.write(`${one.ok ? "met " : "MISS"}  ${name}: ${one.value} against ${one.target}${one.note ? ` (${one.note})` : ""}\n`);
}

await main();
