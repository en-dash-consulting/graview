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
 */
export function stopOf({ code, output = "", overLimit = false, limit = null }) {
  if (overLimit) return { reason: "limit", said: `ran past its limit of ${spell(limit ?? 0)}` };
  if (code === 0) return null;
  // A claim its own deadline stopped (lib/deadline.mjs) came out false first, and the browser was closed after it: that is the second look's.
  if (DEADLINE_STOPPED.test(String(output))) return null;
  for (const line of String(output).split("\n")) if (BROWSER_WENT.some((pattern) => pattern.test(line))) return { reason: "closed", said: line.trim().slice(0, 200) };
  return null;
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
