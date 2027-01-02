/**
 * A BROWSER THAT STOPPED, NOT A CLAIM THAT CAME OUT FALSE.
 *
 * 0.4.20's first Nightly sat an hour on one part of one harness: Firefox
 * stopped answering under `quiet.firefox-steady`, the part waited out the
 * sixty minutes every part of `quiet` was given, and ended "Target page,
 * context or browser has been closed". WebKit closed under `playback` the
 * same way, and the shard ran out its own time with a harness unrun. A
 * browser that closes or hangs says nothing of the app: it is its own
 * verdict, `stopped`, and the unit is run once more at once.
 *
 * The rules, held by tests/a-stopped-browser-is-its-own-verdict.test.ts:
 *
 * - each harness and each part has a limit of its own, three times what it
 *   took the last time it ran (docs/watch/times.json, which every run writes
 *   from its last-run.json), never under ten minutes and never over the
 *   limit it had before; one never timed keeps that limit;
 * - a unit whose browser closed under it, or that ran past its limit, is
 *   `stopped`, and is run again once, right away, on the same worker;
 * - a claim that came out false is never run again for it: that is the
 *   second look's (lib/second-look.mjs), as it was;
 * - a browser that stops twice in one run fails the run (`stopped`);
 * - a unit that held once run again is `restarted`: it holds, and it is
 *   listed so in last-run.json, in its verdict's `timing.stops` and in
 *   docs/flakes.json, so a browser that keeps stopping is seen.
 *
 * Pure: verify-all.mjs runs the processes, this decides.
 */

/** What a harness prints when the browser it drives closed or went away under it (Playwright's words). */
export const BROWSER_WENT = [
  /Target page, context or browser has been closed/,
  /\bBrowser has been closed\b/i,
  /\bbrowser has disconnected\b/i,
  /\bBrowser closed\b/,
  /\bTarget closed\b/,
];

/** What lib/deadline.mjs says when a claim did not finish in time, before it puts the browser away. */
const DEADLINE_STOPPED = /^stopped at .+: it did not finish in \d+s$/m;

/** The least a timed unit is given, and how many times what it took last. */
export const FLOOR_SECONDS = 10 * 60;
export const TIMES_RECORDED = 3;

/**
 * The seconds a unit may run: `TIMES_RECORDED` times what it took the last
 * time (`took`, seconds, or null when never timed), times a throttle
 * (`slow`, GRAVIEW_SLOW), at least `FLOOR_SECONDS` and at most `ceiling`
 * (the limit a unit had before, which one never timed keeps). `said`
 * (GRAVIEW_HARNESS_MINUTES, in seconds) is every unit's limit.
 */
export function limitFor({ took = null, slow = 1, ceiling, said = null }) {
  if (said !== null && Number.isFinite(said) && said > 0) return said;
  if (typeof took !== "number" || !Number.isFinite(took) || took <= 0) return ceiling;
  const throttle = Number.isFinite(slow) && slow > 1 ? slow : 1;
  return Math.min(ceiling, Math.max(FLOOR_SECONDS, Math.ceil(took * TIMES_RECORDED * throttle)));
}

/**
 * Whether a look's browser stopped, and how: `limit` when the chain stopped
 * it past its limit, `closed` when the harness said its browser closed
 * under it. `output` is what it printed and what its verdict says. Null is
 * a look whose browser stayed up, whether its claims held or not.
 *
 * A browser that closed is a stop only when the look wrote no verdict, or
 * wrote one with no claim false (`verdicts`, what it wrote, parsed): a hang
 * a harness's own wait timed out on closes the page after the claim came
 * out false, and that claim is the second look's, named, never restarted.
 */
export function stopOf({ code, output = "", overLimit = false, limit = null, verdicts = [] }) {
  if (overLimit) return { reason: "limit", said: `ran past its limit of ${spell(limit ?? 0)}` };
  if (code === 0) return null;
  // A claim its own deadline stopped (lib/deadline.mjs) came out false first, and the browser was closed after it: that is the second look's.
  if (DEADLINE_STOPPED.test(String(output))) return null;
  if (verdicts.some((verdict) => claimsFalseIn(verdict).length > 0 && !everyRunWent(verdict))) return null;
  for (const line of String(output).split("\n")) if (BROWSER_WENT.some((pattern) => pattern.test(line))) return { reason: "closed", said: line.trim().slice(0, 200) };
  return null;
}

const CLAIM_HOLDERS = ["checks", "claims", "criteria"];
const NOT_CLAIMS = new Set(["ok", "passed"]);
const isFalse = (value) => value === false || (value !== null && typeof value === "object" && !Array.isArray(value) && (value.ok === false || value.passed === false));

/** The claims a verdict says came out false: those under `checks`, `claims` or `criteria`, and a top-level claim said `false`. */
export function claimsFalseIn(verdict) {
  if (verdict === null || typeof verdict !== "object" || Array.isArray(verdict)) return [];
  const found = [];
  for (const [key, value] of Object.entries(verdict)) {
    if (NOT_CLAIMS.has(key)) continue;
    if (CLAIM_HOLDERS.includes(key) && value !== null && typeof value === "object" && !Array.isArray(value)) {
      for (const [claim, held] of Object.entries(value)) if (!NOT_CLAIMS.has(claim) && isFalse(held)) found.push(claim);
    } else if (value === false) found.push(key);
  }
  return found;
}

const went = (text) => typeof text === "string" && BROWSER_WENT.some((pattern) => pattern.test(text));

/**
 * Whether every run a verdict says it made ended with its browser gone
 * (`runs[].error`, as verify-playback.mjs writes one an engine): a harness
 * that marks every claim false when a run has an error then says nothing
 * of the app, since no run it made finished. One run that finished is
 * enough for its false claims to be the app's.
 */
export function everyRunWent(verdict) {
  const runs = Array.isArray(verdict?.runs) ? verdict.runs : [];
  return runs.length > 0 && runs.every((run) => went(run?.error));
}

/**
 * The limit a restart is given: after a look that ran past its limit,
 * twice that limit, up to the harness's own ceiling, since the limit may be
 * what was wrong (a time recorded short); the same limit after a browser
 * that closed. Twice, not the ceiling: quiet's is an hour, and a part
 * stopped at ten minutes and restarted for sixty outlasts Nightly's job.
 */
export const restartLimit = (stop, { limit, ceiling }) => (stop?.reason === "limit" ? Math.max(limit, Math.min(ceiling, limit * 2)) : limit);

/** What a unit missed when its browser stopped and there was no time left in the job to start it again. */
export const NO_TIME_LEFT = "no time left to start it again";

/**
 * Whether a restart given `limit` seconds can end before the chain's
 * deadline (GRAVIEW_CHAIN_DEADLINE: the job's start plus its timeout, less a
 * margin, as epoch ms or an ISO time). No deadline is all the time there is.
 */
export function timeToRestart({ limit, deadline = null, now = Date.now() }) {
  const at = deadlineAt(deadline);
  return at === null || now + limit * 1000 <= at;
}

/** GRAVIEW_CHAIN_DEADLINE read: epoch ms, or an ISO time; null when unset or unreadable. */
export function deadlineAt(said) {
  if (said === null || said === undefined || String(said).trim() === "") return null;
  const text = String(said).trim();
  const at = /^\d+$/.test(text) ? Number(text) : Date.parse(text);
  return Number.isFinite(at) ? at : null;
}

/** A unit whose browser stopped and that the job had no time to start again: stopped, failing the run, and said so. */
export const stoppedWithNoTime = (first) => {
  const stops = [{ ...first.stop, look: 1 }];
  return { ...first, code: first.code || 1, verdict: "stopped", stops, timing: { ...(first.timing ?? {}), stops }, missed: [stopClaim(first.stop), NO_TIME_LEFT] };
};

/**
 * What a unit took last, for this run's limit and order: a whole run reads
 * only whole times, a quick one its quick time or else its whole.
 */
export const tookFrom = (recorded, { quick = false } = {}) =>
  new Map(
    Object.entries(recorded)
      .map(([name, one]) => [name, quick ? (one.quick ?? one.whole) : one.whole])
      .filter(([, seconds]) => typeof seconds === "number"),
  );

/**
 * The times a run keeps, by unit: only a unit that held — at once, on its
 * second look, or once restarted — with the wall time of the look that
 * held. A look that failed early or was stopped at its limit says nothing
 * of how long the unit takes, and would set its next limit wrong.
 */
export const timesFrom = (results) => results.filter((one) => holds(one.verdict)).map((one) => [one.name, one.timing?.wall ?? one.took]).filter(([, seconds]) => typeof seconds === "number");

/** `ps -A -o pid=,ppid=,pgid=,command=` read as rows. */
const rowsOf = (table) =>
  String(table)
    .split("\n")
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(\d+)\s*(.*)$/.exec(line))
    .filter(Boolean)
    .map(([, pid, ppid, pgid, command]) => ({ pid: Number(pid), ppid: Number(ppid), pgid: Number(pgid), command: command.trim() }));

/**
 * The process groups a look leads under `root` (the shell the chain
 * spawned), each as its leader `{ pgid, command }`. Playwright starts each
 * browser detached, the leader of a group of its own, so stopping the
 * harness's group does not reach it, and a harness killed outright never
 * closes it. `table` is `ps -A -o pid=,ppid=,pgid=,command=`, read while
 * the harness runs: once it has ended, its browsers are no longer under it.
 */
export function groupsUnder(table, root) {
  const rows = rowsOf(table);
  const under = new Set([root]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const { pid, ppid } of rows) if (under.has(ppid) && !under.has(pid)) (under.add(pid), (grew = true));
  }
  return rows.filter(({ pid, pgid }) => pid !== root && under.has(pid) && pid === pgid && pgid > 1).map(({ pgid, command }) => ({ pgid, command }));
}

/**
 * The groups of `seen` to stop now, read from `table` just before: only a
 * group still led by the same process that led it (its pid, as the group's
 * leader, with the same command), never one whose number a new process has
 * taken since.
 */
export function stillLeading(table, seen) {
  const rows = rowsOf(table);
  return seen.filter(({ pgid, command }) => rows.some((row) => row.pid === pgid && row.pgid === pgid && row.command === command)).map(({ pgid }) => pgid);
}

/** A limit in words: minutes, or seconds under two minutes. */
export const spell = (seconds) => (seconds >= 120 ? `${Math.round(seconds / 60)} minutes` : `${Math.round(seconds)} seconds`);

/** What is said of a stop, as a claim that did not hold. */
export const stopClaim = (stop) => `the browser stopped: ${stop.said}`;

/**
 * What comes after a unit's first look: `done` when it held, `restart`
 * when its browser stopped (once, now), and otherwise `second-look`, the
 * claim-that-came-out-false path, which `--strict` takes away.
 */
export function afterFirstLook(first) {
  if (first.stop) return "restart";
  return first.code === 0 ? "done" : "second-look";
}

/**
 * The unit's result once restarted: `restarted` when the second run held,
 * `stopped` when its browser stopped again (the run fails), and `failed`
 * when the second run's browser stayed up and a claim came out false —
 * which is not looked at again. Every one carries the stops it had.
 */
export function judgeRestart(first, again) {
  const stops = [first.stop, again.stop].filter(Boolean).map((stop, index) => ({ ...stop, look: index + 1 }));
  const timing = { ...(again.timing ?? {}), stops };
  if (again.stop) return { ...again, code: again.code || 1, verdict: "stopped", stops, timing, missed: stops.map(stopClaim) };
  if (again.code === 0) return { ...again, verdict: "restarted", stops, timing, missed: [stopClaim(first.stop)] };
  return { ...again, verdict: "failed", stops, timing };
}

/** The verdicts a run holds by: held, held the second time (flaky), held once its browser was started again (restarted). */
export const HOLDING = new Set(["held", "flaky", "restarted"]);
export const holds = (verdict) => HOLDING.has(verdict);

/**
 * A part's verdict when its browser stopped twice and the part wrote none
 * (the chain stopped it past its limit): enough for the harness made of its
 * parts to say which part stopped, and not a claim of the app's.
 */
export const stoppedVerdict = (stops, at = new Date().toISOString()) => ({ at, passed: false, checks: {}, browserStopped: stops });

/** Whether a part's verdict is of a browser that stopped: it says so, and its claims are not the app's. */
export const browserStoppedIn = (verdict) => Array.isArray(verdict?.browserStopped) && verdict.browserStopped.length > 0;
