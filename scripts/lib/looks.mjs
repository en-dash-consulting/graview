/**
 * THE LOOKS A UNIT GETS, put together: its first, a restart when its
 * browser stopped (lib/stopped-browser.mjs), a second look when a claim came
 * out false (lib/second-look.mjs), and the result the run keeps of it.
 * verify-all.mjs runs the processes through `look`; this decides which
 * look comes next and what the run makes of them, and
 * tests/a-stopped-browser-is-its-own-verdict.test.ts holds it.
 */
import { judge } from "./second-look.mjs";
import { afterFirstLook, judgeRestart, restartLimit, stopClaim } from "./stopped-browser.mjs";

/**
 * A unit's first look, and its restart when its browser stopped: `look(unit,
 * { kind, limit })` runs one ("first" or "restart"), `limitOf(unit)` and
 * `ceilingOf(unit)` are its limit and its harness's, and `beforeRestart`
 * puts away what the stopped look left. The first look is returned, with
 * what the restart made of it as `restarted`.
 */
export async function lookWithRestart(unit, { look, limitOf, ceilingOf, beforeRestart = async () => {}, say = () => {} }) {
  const limit = limitOf(unit);
  const first = await look(unit, { kind: "first", limit });
  if (afterFirstLook(first) !== "restart") return first;
  say(`again ${unit}: ${stopClaim(first.stop).slice(0, 120)}\n`);
  await beforeRestart(first);
  const again = await look(unit, { kind: "restart", limit: restartLimit(first.stop, { limit, ceiling: ceilingOf(unit) }) });
  return { ...first, restarted: judgeRestart(first, again) };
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
