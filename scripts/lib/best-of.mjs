/**
 * THE BEST OF SEVERAL TIMINGS: the least of them. A runner's noise only
 * ever adds time (another job's process, a collection, a frequency step),
 * so the fastest of a few samples is the nearest to what the work costs,
 * and one slow sample cannot stand for the run. Used by the large-app
 * suite's counts (scripts/large-apps.mjs).
 */

/** The best (least) of the samples, every sample in the order taken, and how far the slowest is from it (slowest ÷ best). */
export function bestOf(samples) {
  const kept = samples.filter((sample) => typeof sample === "number" && Number.isFinite(sample));
  if (kept.length === 0) throw new Error("No timing to take the best of.");
  const best = Math.min(...kept);
  const slowest = Math.max(...kept);
  return { best, samples: kept, spread: best > 0 ? Math.round((slowest / best) * 100) / 100 : 1 };
}

/**
 * Times `work` `times` times, rounding each to the millisecond, and says
 * the best. `before`, if given, runs untimed before each sample after the
 * first (what makes the next sample a fresh one, such as a view let go of).
 */
export function timedBestOf(times, work, { before, clock = () => performance.now() } = {}) {
  if (!Number.isInteger(times) || times < 1) throw new Error(`Time the work at least once, not ${times} times.`);
  const samples = [];
  for (let at = 0; at < times; at++) {
    if (at > 0) before?.(at);
    const began = clock();
    work(at);
    samples.push(Math.round(clock() - began));
  }
  return bestOf(samples);
}
