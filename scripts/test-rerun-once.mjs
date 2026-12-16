#!/usr/bin/env node
// The unit tests, with each file that failed run once more, and a pass on
// that rerun said as a flake rather than taken as green (scripts/lib/flakes.mjs).
//
//   node scripts/test-rerun-once.mjs [vitest run's arguments, e.g. --shard=1/3]
//
// On CI (ci.yml's test job) it also reads:
//   FLAKES_OUT          where to write this run's flake list, uploaded as a `flakes-*` artifact
//   FLAKE_WHERE         which job this is, said with each flake ("node 24, 1/3")
//   GITHUB_TOKEN        to read the last week's flake lists; without it the twice-a-week check is skipped, and says so
//   GITHUB_STEP_SUMMARY the job summary a flake is said in
//
// A run that failed outside any test file (an unhandled error, no tests
// found) is not rerun: there is no file to rerun, and it fails as before.
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { annotation, FLAKE_WINDOW_DAYS, FLAKES_TO_FAIL, failedIn, flakesOf, readExcuses, recordedFlakes, repeated, summaryOf } from "./lib/flakes.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const scratch = mkdtempSync(join(tmpdir(), "graview-rerun-"));
const env = process.env;

function vitest(args, report) {
  const run = spawnSync("pnpm", ["vitest", "run", ...args, "--reporter=default", "--reporter=json", `--outputFile.json=${report}`], { cwd: root, stdio: "inherit", env });
  const read = existsSync(report) ? JSON.parse(readFileSync(report, "utf8")) : undefined;
  return { status: run.status ?? 1, report: read };
}

const first = vitest(process.argv.slice(2), join(scratch, "first.json"));
if (first.status === 0) process.exit(0);

const failed = failedIn(first.report, root);
if (!failed.length) {
  console.log("\nThe run failed outside any test file (an unhandled error, or no tests found): nothing to rerun.");
  process.exit(first.status);
}

console.log(`\nRunning ${failed.length} failed file${failed.length === 1 ? "" : "s"} once more: ${failed.map((one) => one.file).join(", ")}\n`);
const rerun = vitest(
  failed.map((one) => one.file),
  join(scratch, "rerun.json"),
);
const stillFailing = rerun.report ? failedIn(rerun.report, root) : failed;
const at = new Date().toISOString();
const runId = env.GITHUB_RUN_ID ? `${env.GITHUB_RUN_ID}.${env.GITHUB_RUN_ATTEMPT ?? "1"}` : "local";
const flakes = flakesOf(failed, stillFailing, at, runId).map((one) => ({ ...one, ...(env.FLAKE_WHERE ? { where: env.FLAKE_WHERE } : {}), ...(env.GITHUB_SHA ? { sha: env.GITHUB_SHA } : {}) }));

const excuses = readExcuses(root);
let history = [];
if (flakes.length && env.GITHUB_TOKEN && env.GITHUB_REPOSITORY) {
  try {
    history = await recordedFlakes({ repo: env.GITHUB_REPOSITORY, token: env.GITHUB_TOKEN, since: new Date(Date.now() - FLAKE_WINDOW_DAYS * 24 * 60 * 60 * 1000) });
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

if (stillFailing.length) {
  console.log(`\nFailed again on the rerun, so not a flake: ${stillFailing.map((one) => one.file).join(", ")}`);
  process.exit(1);
}
if (failing.length) process.exit(1);
console.log(`\n${flakes.length} flaky test${flakes.length === 1 ? "" : "s"} passed on the rerun; said above, and in the job summary.`);
