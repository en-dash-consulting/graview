#!/usr/bin/env node
// The unit tests, with each file that failed run once more, and a pass on
// that rerun said as a flake rather than taken as green (scripts/lib/flakes.mjs).
//
//   node scripts/test-rerun-once.mjs [vitest run's arguments, e.g. --shard=1/3]
//
// On CI (ci.yml's test job) it also reads:
//   FLAKES_OUT          where to write this run's flake list, uploaded as a flake-list artifact
//   FLAKE_WHERE         which job this is, said with each flake ("node 24, 1/3")
//   GITHUB_TOKEN        to read the last week's flake lists; without it the twice-a-week check is skipped, and says so.
//                       The script keeps it: the tests are run without it.
//   GITHUB_STEP_SUMMARY the job summary a flake is said in
//
// Only a failure a rerun can clear is rerun: a run with an error outside any
// test (an unhandled rejection, a worker's teardown, no tests found) fails as
// before, and so does a rerun that fails, errs, or leaves a file unrun.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { annotation, FLAKE_WINDOW_DAYS, FLAKES_TO_FAIL, failedIn, flakesOf, passedIn, readExcuses, recordedFlakes, repeated, rerunCleared, summaryOf } from "./lib/flakes.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const scratch = mkdtempSync(join(tmpdir(), "graview-rerun-"));
const { GITHUB_TOKEN: token, ...testEnv } = process.env;
const env = process.env;

function vitest(args, name) {
  const report = join(scratch, `${name}.json`);
  const unhandled = join(scratch, `${name}-unhandled.json`);
  const run = spawnSync(
    "pnpm",
    ["vitest", "run", ...args, "--reporter=default", "--reporter=json", `--outputFile.json=${report}`, "--reporter=./scripts/lib/unhandled-reporter.mjs"],
    { cwd: root, stdio: "inherit", env: { ...testEnv, GRAVIEW_UNHANDLED_OUT: unhandled } },
  );
  const read = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : undefined);
  // No count written is a run that ended before its reporters did: an error outside any test.
  return { status: run.status ?? 1, report: read(report), unhandled: read(unhandled)?.unhandled ?? 1 };
}

const first = vitest(process.argv.slice(2), "first");
if (first.status === 0) process.exit(0);

const failed = failedIn(first.report, root);
if (!failed.length || first.unhandled > 0) {
  console.log(`\nNot rerun: the run failed ${first.unhandled > 0 ? `with ${first.unhandled} error${first.unhandled === 1 ? "" : "s"} outside any test` : "outside any test file (no tests found, or a run cut short)"}, which a rerun of a file cannot clear.`);
  process.exit(first.status);
}

console.log(`\nRunning ${failed.length} failed file${failed.length === 1 ? "" : "s"} once more: ${failed.map((one) => one.file).join(", ")}\n`);
const rerun = vitest(
  failed.map((one) => one.file),
  "rerun",
);
const rerunPassed = passedIn(rerun.report, root);
const verdict = rerunCleared({ firstUnhandled: first.unhandled, rerunStatus: rerun.status, rerunUnhandled: rerun.unhandled, first: failed, rerunPassed });
const at = new Date().toISOString();
const runId = env.GITHUB_RUN_ID ? `${env.GITHUB_RUN_ID}.${env.GITHUB_RUN_ATTEMPT ?? "1"}` : "local";
const flakes = flakesOf(failed, rerunPassed, at, runId).map((one) => ({ ...one, ...(env.FLAKE_WHERE ? { where: env.FLAKE_WHERE } : {}), ...(env.GITHUB_SHA ? { sha: env.GITHUB_SHA } : {}) }));

const excuses = readExcuses(root);
let history = [];
if (flakes.length && token && env.GITHUB_REPOSITORY) {
  try {
    history = await recordedFlakes({ repo: env.GITHUB_REPOSITORY, token, since: new Date(Date.now() - FLAKE_WINDOW_DAYS * 24 * 60 * 60 * 1000) });
  } catch (error) {
    console.log(annotation("warning", { file: flakes[0].file, title: "Flake record unread" }, `The last week's flake lists could not be read (${error.message}), so whether a file flaked ${FLAKES_TO_FAIL} times this week was not checked.`));
  }
} else if (flakes.length) {
  console.log(`No GITHUB_TOKEN: whether a file flaked ${FLAKES_TO_FAIL} times this week was not checked.`);
}
const failing = repeated(flakes, history, excuses);

for (const flake of flakes) {
  if (failing.some((one) => one.file === flake.file)) continue;
  console.log(annotation("warning", { file: flake.file, title: "Flaky test" }, `"${flake.test}" failed, then passed when its file ran again. Not green by luck: it is on this run's flake list, for HQ.`));
}
for (const one of failing) {
  console.log(annotation("error", { file: one.file, title: "Flaked twice this week" }, `${one.tests.join("; ")}: this file flaked in ${one.runs.length} runs in ${FLAKE_WINDOW_DAYS} days (${one.runs.join(", ")}), so it fails until it is fixed or excused with a reason in tests/flakes.json.`));
}
if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, summaryOf(flakes, failing, excuses));
if (flakes.length && env.FLAKES_OUT) writeFileSync(env.FLAKES_OUT, `${JSON.stringify({ run: runId, at, flakes }, null, 2)}\n`);

if (!verdict.cleared) {
  console.log(`\nStill failing, so not a flake: ${verdict.why}.`);
  process.exit(1);
}
if (failing.length) process.exit(1);
console.log(`\n${flakes.length} flaky test${flakes.length === 1 ? "" : "s"} passed on the rerun; said above, and in the job summary.`);
