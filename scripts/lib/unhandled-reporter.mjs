// A vitest reporter that writes how many errors a run had outside any test
// (unhandled rejections, a worker's teardown) to GRAVIEW_UNHANDLED_OUT. Vitest
// fails a run on them, but its JSON report does not count them, and a rerun
// of the failed files must never wash one out (scripts/test-rerun-once.mjs).
import { writeFileSync } from "node:fs";

export default class UnhandledReporter {
  onTestRunEnd(_modules, unhandledErrors) {
    const out = process.env.GRAVIEW_UNHANDLED_OUT;
    if (out) writeFileSync(out, JSON.stringify({ unhandled: unhandledErrors.length }));
  }
}
