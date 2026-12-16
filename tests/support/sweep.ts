import { it } from "vitest";

/**
 * HOW LONG A TEST THAT WALKS A WHOLE APP MAY TAKE. A sweep (every seat, act
 * and record of an app; every template in the catalog; every record of every
 * kind; a spread of grounds) takes one to five seconds on a laptop and two to
 * three times that on a CI shard sharing its runner, so vitest's default
 * 5 s failed them one at a time, each a rerun and a wait (#908, #912, and
 * HQ lesson:unit-tests-time-out-at-five-seconds-on-ci). A sweep says it is
 * one with `sweep`, rather than with a number of its own, so they share one
 * allowance and the next sweep written takes it too.
 *
 * It is room for a slow machine, not a measure: what a sweep costs is held,
 * where it matters, by a test of its own against a reference (the import
 * budgets, `tests/importing-the-framework-costs-little.test.ts`; acts on rota
 * in under 50 ms). The thousand-random-worlds tests keep their own longer
 * timeouts.
 */
export const SWEEP_MS = 120_000;

/** `it`, for a test that walks a whole app: given `SWEEP_MS`. */
export function sweep(name: string, test: () => unknown): void {
  it(name, test, SWEEP_MS);
}
