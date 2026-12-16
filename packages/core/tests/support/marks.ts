import { createMemoryAdapter, seatMark } from "../../src/index.js";

/*
 * ONE APP'S SECRET FOR A TEST THAT COMPARES TWO STORES. The marks on the
 * ids a seat mints are keyed by a secret of the app's own (`seatMark`); two
 * stores a test opens as the same app, one world with a record and one
 * without, are handed the same one, as one host keeps it.
 */
export const TEST_SECRET = "the app's own secret, in a test";

/** `StoreOptions.seatMarks` under the test's secret. */
export const testMarks = (me: string): string => seatMark(me, TEST_SECRET);

/** A memory adapter that keeps its meta, holding the test's secret from the first open, as a host's adapter keeps the app's. */
export function adapterWithSecret() {
  const metas = new Map<string, unknown>();
  return Object.assign(createMemoryAdapter(), {
    loadMeta: async (scope: string) => (metas.get(scope) ?? { idSecret: TEST_SECRET }) as never,
    saveMeta: async (scope: string, meta: unknown) => void metas.set(scope, meta),
  });
}
