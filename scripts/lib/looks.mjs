/**
 * THE LOOKS A UNIT GETS, put together: its first, a restart when its
 * browser stopped (lib/stopped-browser.mjs), a second look when a claim came
 * out false (lib/second-look.mjs), and the result the run keeps of it.
 * verify-all.mjs runs the processes through `look`; this decides which
 * look comes next and what the run makes of them, and
 * tests/a-stopped-browser-is-its-own-verdict.test.ts holds it.
 */
import { judge } from "./second-look.mjs";
import { afterFirstLook, judgeRestart, restartLimit, stopClaim, stoppedWithNoTime, timeToRestart } from "./stopped-browser.mjs";

/**
 * A unit's first look, and its restart when its browser stopped: `look(unit,
 * { kind, limit })` runs one ("first" or "restart"), `limitOf(unit)` and
 * `ceilingOf(unit)` are its limit and its harness's, and `beforeRestart`
 * puts away what the stopped look left. The first look is returned, with
 * what the restart made of it as `restarted`. A restart that could not end
 * before `deadline` (GRAVIEW_CHAIN_DEADLINE, lib/stopped-browser.mjs) is not
 * started: the unit is `stopped`, with no time left to start it again, so
 * the job ends with a verdict rather than being canceled with none.
 */
export async function lookWithRestart(unit, { look, limitOf, ceilingOf, beforeRestart = async () => {}, say = () => {}, deadline = null, now = () => Date.now() }) {
  const limit = limitOf(unit);
  const first = await look(unit, { kind: "first", limit });
  if (afterFirstLook(first) !== "restart") return first;
  const again = restartLimit(first.stop, { limit, ceiling: ceilingOf(unit) });
  if (!timeToRestart({ limit: again, deadline, now: now() })) {
    say(`stop  ${unit}: ${stopClaim(first.stop).slice(0, 100)}; no time left in the job to start it again\n`);
    return { ...first, restarted: stoppedWithNoTime(first) };
  }
  say(`again ${unit}: ${stopClaim(first.stop).slice(0, 120)}\n`);
  await beforeRestart(first);
  const second = await look(unit, { kind: "restart", limit: again });
  return { ...first, restarted: judgeRestart(first, second) };
}

/** The units a second look is for: a claim that came out false on the first look, and never a restarted one. `--strict` takes none. */
export const secondLooksFor = (firsts, { strict = false } = {}) => (strict ? [] : firsts.filter((one) => !one.restarted && afterFirstLook(one) === "second-look"));

/**
 * The run's result of each unit, in `units`' order: a restart's own, or
 * the second look's judgment. A browser that stopped on the second look is
 * said so, with the claims the first look missed, rather than as a claim.
 */
export function resultsOf(units, firsts, seconds) {
  const results = [];
  for (const unit of units) {
    const one = firsts.find((first) => first.name === unit);
    if (!one) continue;
    if (one.restarted) {
      results.push({ ...one.restarted, firstTiming: one.timing });
      continue;
    }
    const again = seconds.get(unit);
    const judged = { ...judge(one, again), timing: (again ?? one).timing, firstTiming: again ? one.timing : undefined };
    if (again?.stop && judged.verdict === "failed") {
      judged.secondLookStopped = again.stop;
      judged.missed = [...(judged.missed ?? []), `${stopClaim(again.stop)} (on the second look)`];
    }
    results.push(judged);
  }
  return results;
}

/** Whether a part file was written by the look that began at `began` (ms): an earlier look's is not this one's. */
export const writtenThisLook = (mtimeMs, began) => typeof mtimeMs === "number" && mtimeMs >= began - 1000;

/**
 * Whether the chain may read the process table or start a server now:
 * never while a unit that times something runs (`timingNow`, how many).
 * A `ps` of every process took 60 ms of a core each time it was read, every
 * ten seconds, and scene-at-scale's drag, measured beside it, came out over
 * its main-thread budget on both looks (1,677 ms against 1,423 ms) where it
 * held on every Nightly before. A unit that times something is read only
 * when its limit runs out, when the frames no longer matter.
 */
export const watchesNow = ({ timingNow = 0 } = {}) => timingNow === 0;
