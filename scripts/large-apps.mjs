#!/usr/bin/env node
/**
 * THE LARGE-APP SUITE, NIGHTLY (Graview HQ feature:f-large-app-suite;
 * docs/larger-apps.md, D6 and section 7, item 1).
 *
 * The made-up app of `scripts/lib/large-app.mjs` at 100,000 and 1,000,000
 * records, kept as a host keeps it (a snapshot, a checkpoint at the horizon
 * and the last 1,000 ops after it), timed on what a host does with it:
 *
 *   open        a store opened on the snapshot, the checkpoint and the tail
 *   fold        the tail folded onto the checkpoint's graph (what verify and a checkpoint do first)
 *   checkpoint  `store.checkpoint` half way along the tail
 *   compaction  a stepped compaction: the horizon moved on by 50 ops (`checkpoint` then `compact`)
 *   act         a live act by a staff seat (`set-status`), the median of five and the slowest
 *   find        `search` as a staff seat
 *   list        a staff seat's tasks as the list page arranges them (`shownList`)
 *   count       a staff seat's count of tasks: the first, again, and after an act,
 *               each the best of five (the first of a view made anew each time)
 *   heap        the heap once open, and the most the process held
 *   long log    at 100,000 records, a store holding 900,000 ops after its
 *               horizon: open, a seat's log (`logSeenBy`) and a find
 *
 * Each group of steps runs in a process of its own under a deadline, so a
 * step that outlives it (a fold that costs the whole app per op) is
 * recorded as having taken longer than that, not left to hang the night.
 *
 * THE VERDICT, `docs/large-apps.json`, is named claims of two sorts:
 *   - no slower than main was: each number within its budget, the time
 *     measured when this suite was written plus a margin, stretched by how
 *     much slower this machine runs a reference than the machine it was
 *     measured on (`factor`, as the several bar's test does); the counts'
 *     and the find's time is the runners' own (RUNNER_TIMES). One over fails the job;
 *   - D6's targets for 0.4 (an act ≤ 20 ms, a page of find or a list
 *     ≤ 100 ms, a checkpoint step ≤ 50 ms, a working set ≤ 64 MB at
 *     1,000,000 records): main does not meet them yet, so each that it
 *     misses is `known`, with its number, and fails nothing. 0.4 turns them.
 *
 *   node scripts/large-apps.mjs                       100k and 1m, the verdict written
 *   node scripts/large-apps.mjs --sizes 1k,20k        other sizes (budgets only where measured)
 *   node scripts/large-apps.mjs --deadline-scale 0.5  every deadline halved
 *   node scripts/large-apps.mjs --groups fold         only these groups (reads, fold, checkpoint, compaction)
 *
 * Run on Nightly only (`nightly.yml`, the `large-apps` job), never per pull
 * request: 1,000,000 records hold about 10 GB at their peak.
 */
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { bestOf, timedBestOf } from "./lib/best-of.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const here = fileURLToPath(import.meta.url);
const args = process.argv.slice(2);
const option = (name, otherwise) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : otherwise;
};

/** The ops kept after the horizon: a host's `keepOps` default. */
const TAIL = 1_000;
/** How far a stepped compaction moves the horizon. */
const STEP = 50;

/*
 * THE REFERENCE: script work like a store's — numbers made, kept in a map,
 * sorted by a comparator — so a slower or busier machine slows both alike.
 * The median of seven took REFERENCE_MS on the machine the budgets were
 * measured on (an Apple M2 Max, 2026-12-21). The verdict keeps all seven
 * (`machine.referenceRounds`), so a night's pace can be read back.
 */
const REFERENCE_MS = 75;
const PACE_CEILING = 4;
function referenceRounds() {
  const times = [];
  for (let round = 0; round < 7; round++) {
    const began = performance.now();
    const kept = new Map();
    let seed = 7;
    for (let i = 0; i < 200_000; i++) kept.set(`k${i}`, (seed = (seed * 16807) % 2147483647));
    [...kept.values()].sort((a, b) => a - b);
    times.push(Math.round((performance.now() - began) * 10) / 10);
  }
  return times;
}

/*
 * WHAT MAIN TOOK, measured when this suite was written (2026-12-21, main at
 * 0.3.13, before #1042, on the reference machine: `--sizes 100k,1m`): the budget is this
 * times MARGIN, times the machine's factor. Milliseconds, and megabytes for
 * the heap, which no machine's speed changes.
 */
const MEASURED = {
  "100k": { open: 633, fold: 16_280, checkpoint: 25_757, compaction: 18_769, act: 41, actSlowest: 50, find: 297, list: 18, countFirst: 204, countAgain: 4, countAfterAct: 164, heap: 205, heapMost: 334, openLongLog: 4_464, logSeenByLongLog: 7_970, findLongLog: 2_020 },
  "1m": { open: 10_245, fold: 167_769, checkpoint: 273_084, compaction: 209_032, act: 439, actSlowest: 441, find: 5_467, list: 176, countFirst: 3_828, countAgain: 49, countAfterAct: 3_303, heap: 1_791, heapMost: 3_485 },
};
const MARGIN = 2;

/*
 * THE COUNTS AND THE FIND, MEASURED ON RUNNERS. Neither keeps pace with the
 * reference: on GitHub's runners a seat's count of tasks, and a find as a
 * seat, took about 1.7 to 1.9 times longer, against the reference, than on
 * the machine above, so the laptop's number times MARGIN sat inside a
 * runner's noise (a night's first count over by 2 to 8 per cent: 657
 * against 645, 589 against 579; a find at 100,000 records 630 against
 * 594, on 2027-01-02, the reference at 75.1 ms). Each count is the best of
 * COUNTS, the find the middle of three words, and each budget is the
 * slowest that runners took at the reference machine's pace (each number
 * divided by its run's factor), plus RUNNER_ROOM, times this machine's
 * factor.
 *
 * The runners: forty-five runs on ubuntu-24.04. Sixteen on 2026-12-27
 * (two throwaway workflow runs of eight, 52203061289 and 52204087861), and
 * the twenty-nine Nightly runs of this repository from 52601619446
 * (2026-12-29) to 53311108659 (2027-01-02), their `verdicts-large-apps`
 * artifacts. At 100,000 records, at the reference's pace, the find's
 * median was 516 and its slowest 630, the first count's 306 and 380; the
 * slowest runner took 1.5 times what the fastest did, at 1,000,000 records
 * 1.3 times. The find moved with the count (0.98 across the runs) far more
 * than with the reference (0.77), so what differs is a runner's pace at a
 * store's kind of work, which the reference reads only in part
 * (`machine.cpu` names each night's processor).
 *
 * What that buys, by arithmetic over the twenty-nine: no limit both passes
 * every healthy runner and fails every run 10 per cent slower. With 10 per
 * cent of room over the slowest of forty-five, at 100,000 records a find
 * or a count 20 per cent slower fails on one runner in seven to ten, 30
 * per cent slower on about a third, 50 per cent slower on most; at
 * 1,000,000 records, 20 per cent slower on a quarter to two fifths and 30
 * per cent slower on two thirds or more. Some budgets are tighter than they
 * were: the find at 1,000,000 records (8,791 × 1.1 against 5,467 × 2), the
 * count after an act at both sizes and the count again at 1,000,000 (100 ×
 * 1.1, where the slowest of the twenty-nine took 83). A number that
 * creeps by less, night by night, is read in the verdicts' `numbers`,
 * each with its `machine`, never from one night's limit.
 */
const RUNNER_TIMES = {
  "100k": { find: 630, countFirst: 380, countAgain: 6, countAfterAct: 363 },
  "1m": { find: 8_791, countFirst: 4_982, countAgain: 100, countAfterAct: 5_136 },
};
const RUNNER_ROOM = 1.1;
/** No time's budget is under this: a number of a few milliseconds is mostly the machine's noise. */
const FLOOR_MS = 50;
const HEAP_MARGIN = 1.3;

/** D6's targets for 0.4.0, where the design names one. Milliseconds; the working set (the most heap held) in megabytes, at 1,000,000 records. */
const TARGETS = { act: 20, actSlowest: 20, find: 100, list: 100, checkpoint: 50, compaction: 50, heapMost: 64 };

/**
 * Each group of steps, and how many minutes its process may take at each
 * size on the reference machine before what it has not said is recorded
 * as over: stretched by the machine's factor (up to twice), as the
 * budgets are, so a slower runner is not taken for a regression. Every
 * deadline is about three times what its group took on the reference
 * machine, or more. A group with no minutes at
 * a size is not run there: the long log, 1,000,000 ops of which 900,000
 * are held after the horizon, runs at 100,000 records only.
 */
const GROUPS = {
  reads: { "1k": 2, "20k": 2, "100k": 3, "1m": 10 },
  fold: { "1k": 2, "20k": 2, "100k": 5, "1m": 15 },
  checkpoint: { "1k": 2, "20k": 2, "100k": 5, "1m": 15 },
  compaction: { "1k": 2, "20k": 2, "100k": 5, "1m": 15 },
  longLog: { "100k": 8 },
};
/** The long log: this many ops in all, of which all but the records' own are held after the horizon. */
const LONG_LOG_OPS = 1_000_000;

/** The steps each group says, so one its process never reached is said as over its deadline. */
const STEPS = {
  reads: ["open", "heap", "countFirst", "countAgain", "list", "find", "act", "actSlowest", "countAfterAct", "heapMost"],
  fold: ["fold"],
  checkpoint: ["checkpoint"],
  compaction: ["compaction"],
  longLog: ["openLongLog", "logSeenByLongLog", "findLongLog"],
};

/**
 * How many times each count is taken, the best of them kept
 * (scripts/lib/best-of.mjs): one count on a runner sat inside its noise,
 * and one slow sample stood for the night.
 */
const COUNTS = 5;

const SIZES = { "1k": 1_000, "20k": 20_000, "100k": 100_000, "1m": 1_000_000 };

// Run as a script; imported (a test reading the claims), nothing runs.
if (process.argv[1] && resolve(process.argv[1]) === here) {
  if (args[0] === "--child") await child(args[1], args[2]);
  else await parent();
}

/* ── the parent: a process per group, the verdict ─────────────────────── */

async function parent() {
  const sizes = String(option("sizes", "100k,1m")).split(",").filter(Boolean);
  const scale = Number(option("deadline-scale", "1"));
  const groups = String(option("groups", Object.keys(GROUPS).join(","))).split(",");
  const out = resolve(root, option("out", "docs/large-apps.json"));
  const rounds = referenceRounds();
  const ms = [...rounds].sort((a, b) => a - b)[3];
  const factor = Math.min(PACE_CEILING, Math.max(1, Math.round((ms / REFERENCE_MS) * 100) / 100));
  console.log(`the reference took ${ms.toFixed(1)} ms here, ${REFERENCE_MS} ms on the machine the budgets were measured on: budgets × ${factor}`);
  const began = Date.now();
  const numbers = {};
  for (const size of sizes) {
    if (!(size in SIZES)) throw new Error(`No size ${size}: ${Object.keys(SIZES).join(", ")}.`);
    numbers[size] = {};
    for (const [group, deadlines] of Object.entries(GROUPS).filter(([name, at]) => groups.includes(name) && at[size] !== undefined)) {
      // Stretched by the factor up to twice: past that a deadline would outlast the job's own limit (nightly.yml).
      const minutes = deadlines[size] * scale * Math.min(2, factor);
      const said = await run(size, group, minutes * 60_000);
      Object.assign(numbers[size], said);
      console.log(`${size} ${group}: ${JSON.stringify(said)}`);
    }
  }
  const checks = claimsOf(numbers, factor);
  const failed = Object.entries(checks).filter(([, claim]) => !claim.ok && !claim.known);
  const verdict = {
    at: new Date().toISOString(),
    about: "The large-app suite (scripts/large-apps.mjs): the made-up app of scripts/lib/large-app.mjs, kept as a host keeps it, timed at each size. A claim not ok and known is a D6 target main does not meet yet; one not ok and not known is a regression.",
    // The processor too: a runner slow at a store's work while the reference says it is not is read back by its model.
    machine: { referenceMs: Math.round(ms * 10) / 10, referenceRounds: rounds, referenceMsWhereMeasured: REFERENCE_MS, factor, cpu: cpus()[0]?.model ?? null },
    tail: TAIL,
    step: STEP,
    minutes: Math.round(((Date.now() - began) / 60_000) * 10) / 10,
    numbers,
    checks,
    ok: failed.length === 0,
  };
  writeFileSync(out, `${JSON.stringify(verdict, null, 2)}\n`);
  for (const [name, claim] of Object.entries(checks)) console.log(`${claim.ok ? "✓" : claim.known ? "known" : "✗"} ${name}${claim.ok ? "" : `: ${claim.said}`}`);
  const budgeted = Object.values(checks).some((claim) => claim.budget !== undefined);
  console.log(`${out}: ${!budgeted ? "no budgets at these sizes" : failed.length === 0 ? "every regression budget held" : `${failed.length} over budget: ${failed.map(([name]) => name).join(", ")}`} (${verdict.minutes} min)`);
  if (failed.length > 0) process.exitCode = 1;
}

/** One group's process: what it said, and each step it did not reach said as over its deadline. */
function run(size, group, deadline) {
  return new Promise((done) => {
    const said = {};
    const kid = spawn(process.execPath, ["--max-old-space-size=12288", "--expose-gc", here, "--child", size, group], { stdio: ["ignore", "pipe", "inherit"] });
    let buffer = "";
    kid.stdout.on("data", (chunk) => {
      buffer += chunk;
      let at;
      while ((at = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 1);
        if (line.startsWith("{")) Object.assign(said, JSON.parse(line));
      }
    });
    const timer = setTimeout(() => {
      said.overDeadline = { group, ms: deadline };
      kid.kill("SIGKILL");
    }, deadline);
    kid.on("exit", (code, signal) => {
      clearTimeout(timer);
      if (code !== 0 && !said.overDeadline) said.exited = { group, code, signal };
      // A step never reached: past the deadline, or the process stopped before it (out of memory, an error).
      const missing = STEPS[group].filter((step) => !(step in said));
      for (const step of missing) said[step] = said.overDeadline ? { over: deadline } : { stopped: `${code ?? signal}` };
      delete said.overDeadline;
      done(said);
    });
  });
}

/** The claims: a budget for every number measured at that size, and D6's targets, known where main misses them. */
export function claimsOf(numbers, factor) {
  const checks = {};
  const spoken = { open: "opens from a snapshot", fold: "folds its tail", checkpoint: "takes a checkpoint", compaction: "moves its horizon on by 50 ops", act: "takes a live act", actSlowest: "takes its slowest live act", find: "finds as a seat", list: "arranges a seat's list", countFirst: "counts a seat's tasks on a view made anew (the best of five, the first its first count)", countAgain: "counts a seat's tasks again (the best of five)", countAfterAct: "counts a seat's tasks after an act (the best of five)", heap: "holds its heap once open", heapMost: "holds at most", openLongLog: "opens with a long log held", logSeenByLongLog: "serves a seat its long log", findLongLog: "finds as a seat with a long log held" };
  for (const [size, said] of Object.entries(numbers)) {
    const measured = MEASURED[size];
    for (const [step, words] of Object.entries(spoken)) {
      const value = said[step];
      // A step this run did not take (`--groups`) is claimed nothing of.
      if (value === undefined) continue;
      const number = typeof value === "number" ? value : undefined;
      const over = typeof value === "object" && value?.over;
      const stopped = typeof value === "object" && value?.stopped;
      if (measured?.[step] !== undefined) {
        const megabytes = step === "heap" || step === "heapMost";
        const onARunner = RUNNER_TIMES[size]?.[step];
        const budget = megabytes ? Math.round(measured[step] * HEAP_MARGIN) : Math.max(FLOOR_MS, Math.round(onARunner !== undefined ? onARunner * RUNNER_ROOM * factor : measured[step] * MARGIN * factor));
        const ok = number !== undefined && number <= budget;
        checks[`at${size}TheAppNoSlowerThanMainWas.${step}`] = { ok, measured: number ?? null, budget, unit: megabytes ? "MB" : "ms", said: ok ? `${words} in ${number}` : over ? `${words}: not done in ${over} ms` : stopped ? `${words}: its process stopped (${stopped}) before it` : `${words} in ${number}, over ${budget}` };
      }
      if (size === "1m" && TARGETS[step] !== undefined) {
        const ok = number !== undefined && number <= TARGETS[step] * (step === "heapMost" ? 1 : factor);
        checks[`at1mD6Target.${step}`] = { ok, ...(ok ? {} : { known: true }), measured: number ?? null, target: TARGETS[step], unit: step === "heapMost" ? "MB" : "ms", said: ok ? `${words} within D6's ${TARGETS[step]}` : `${words} in ${number ?? (over ? `more than ${over}` : "nothing: its process stopped")}, D6's 0.4 target is ${TARGETS[step]}` };
      }
    }
  }
  return checks;
}

/* ── a child: one group of steps at one size ──────────────────────────── */

async function child(size, group) {
  const records = SIZES[size];
  const dist = (path) => import(pathToFileURL(resolve(root, "packages/core/dist", path)).href);
  const { Store, logSeenBy } = await dist("index.js");
  const { forgetSeatView } = await dist("seat.js");
  await dist("field-sight.js");
  const { compileDocument } = await dist("check.js");
  const { search } = await dist("search.js");
  const { shownList } = await dist("shown.js");
  const { arrangeable } = await dist("arrange.js");
  const { largeAppDocument, largeAppKept, largeAppSeats } = await import(pathToFileURL(resolve(root, "scripts/lib/large-app.mjs")).href);
  const compiled = compileDocument(largeAppDocument());
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app;
  const say = (values) => process.stdout.write(`${JSON.stringify(values)}\n`);
  const timed = (work) => {
    const began = performance.now();
    const result = work();
    return [Math.round(performance.now() - began), result];
  };
  const megabytes = () => {
    globalThis.gc?.();
    return Math.round(process.memoryUsage().heapUsed / 1e6);
  };
  let n = 10_000_000;
  const options = {
    schema: app.schema,
    mutations: app.mutations ?? [],
    invariants: app.invariants ?? [],
    policy: app.policy,
    now: () => "2026-12-01T12:00:00.000Z",
    sightClock: () => Date.parse("2026-12-01T12:00:00.000Z"),
    ids: () => `op${++n}`,
    seatMarks: (me) => `m${me.length}`,
    invariantOptions: { today: "2026-12-01" },
  };
  const seats = largeAppSeats();
  if (group === "longLog") {
    // Every op after the records' own is held: the log a host keeps when it never compacts, read whole by logSeenBy and search's weights.
    const long = largeAppKept({ records, ops: LONG_LOG_OPS, tail: LONG_LOG_OPS - records });
    const [openLongLog, held] = timed(() => new Store({ ...options, snapshot: long.head, epochs: [long.checkpoint], log: long.tail }));
    say({ openLongLog });
    const [logSeenByLongLog] = timed(() => logSeenBy(held, seats.staffA).length);
    say({ logSeenByLongLog });
    const [findLongLog] = timed(() => search(held, "amber", { principal: seats.staffA, today: "2026-12-01" }));
    say({ findLongLog });
    return;
  }
  const kept = largeAppKept({ records, ops: records + TAIL, tail: TAIL });
  const staff = seats.staffA;

  if (group === "fold") {
    const [ms] = timed(() => new Store({ ...options, epochs: [kept.checkpoint], log: kept.tail }));
    say({ fold: ms });
    return;
  }
  const [open, store] = timed(() => new Store({ ...options, snapshot: kept.head, epochs: [kept.checkpoint], log: kept.tail }));
  if (group === "checkpoint") {
    const [ms, made] = timed(() => store.checkpoint({ seq: kept.horizon + TAIL / 2 }));
    if (!made || made.seq !== kept.horizon + TAIL / 2) throw new Error(`The checkpoint is at ${made?.seq}, not ${kept.horizon + TAIL / 2}.`);
    say({ checkpoint: ms });
    return;
  }
  if (group === "compaction") {
    const [ms] = timed(() => {
      const step = store.checkpoint({ seq: kept.horizon + STEP });
      if (!step || step.seq !== kept.horizon + STEP) throw new Error(`The step's checkpoint is at ${step?.seq}, not ${kept.horizon + STEP}.`);
      store.compact(step);
    });
    say({ compaction: ms });
    return;
  }
  // The reads, a live act among them.
  say({ open, heap: megabytes() });
  let most = process.memoryUsage().heapUsed;
  const sample = () => (most = Math.max(most, process.memoryUsage().heapUsed));
  const count = () => store.seenBy(staff).graph.count("task");
  const [countFirst] = timed(count);
  const [countAgain] = timed(count);
  sample();
  // The counts are said only as the best of COUNTS, below: a run stopped before then has them said as over its deadline, never as one sample.
  const [list] = timed(() => {
    const seen = store.seenBy(staff);
    const shown = shownList({ schema: seen.schema, graph: seen.graph, kind: "task", nodes: seen.graph.nodesOfKind("task"), arrangement: { sort: { by: "due", direction: "asc" } }, offers: arrangeable(seen.schema, "task"), today: "2026-12-01" });
    return shown.nodes.slice(0, 50);
  });
  sample();
  say({ list });
  const finds = [];
  for (const words of ["amber", "lantern", "seal copper"]) finds.push(timed(() => search(store, words, { principal: staff, today: "2026-12-01" }))[0]);
  sample();
  say({ find: finds.sort((a, b) => a - b)[1] });
  const theirs = store.seenBy(staff).graph.nodesOfKind("task").map((node) => node.id).sort()[0];
  const acts = [];
  for (const status of ["done", "todo", "doing", "done", "todo"]) acts.push(timed(() => store.apply({ name: "set-status", args: { id: theirs, status } }, { author: staff }))[0]);
  sample();
  const [countAfterAct] = timed(count);
  sample();
  say({ act: [...acts].sort((a, b) => a - b)[2], actSlowest: Math.max(...acts), heapMost: Math.round(most / 1e6) });

  // Each count the best of COUNTS: the samples past the first are taken once the most heap held is said, so the views they make do not move it.
  // The first count again of a view made anew (the seat's view let go of), again of the view as kept, and after another act; each sample on a collected heap.
  const fresh = timedBestOf(COUNTS - 1, count, {
    before: () => {
      forgetSeatView(store, staff);
      globalThis.gc?.();
    },
  });
  const cached = timedBestOf(COUNTS - 1, count);
  const statuses = ["doing", "done", "todo", "doing"];
  const acted = timedBestOf(COUNTS - 1, count, {
    before: (at) => {
      store.apply({ name: "set-status", args: { id: theirs, status: statuses[at % statuses.length] } }, { author: staff });
      globalThis.gc?.();
    },
  });
  const first = bestOf([countFirst, ...fresh.samples]);
  const again = bestOf([countAgain, ...cached.samples]);
  const after = bestOf([countAfterAct, ...acted.samples]);
  say({ countFirst: first.best, countAgain: again.best, countAfterAct: after.best, countFirstSamples: first.samples, countAgainSamples: again.samples, countAfterActSamples: after.samples });
}
