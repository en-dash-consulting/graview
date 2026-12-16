// A UNIT TEST THAT FAILS AND THEN PASSES IS A FLAKE, AND IS SAID.
//
// CI reruns the files a unit test run failed in, once (`scripts/test-rerun-once.mjs`).
// A file that passes on that rerun does not turn the job silently green: each
// test that failed first is a flake, said as a GitHub annotation and a line in
// the job's summary, and written to a flake list the job uploads as an
// artifact (`flakes-*`). The dev-sync pass reads those artifacts from main's
// runs and files each flaky test on Graview HQ as a lesson.
//
// A file that flakes twice in a week fails outright. The record the check
// reads is those same artifacts, every CI run's in the last seven days, read
// through GitHub's API with the job's own token: they are what CI saw, kept
// by CI, so the check needs no one to have committed anything first and
// cannot be argued with by a stale file. What a person decides is committed
// instead: `tests/flakes.json` excuses a file (or one test in it) with a
// reason, and an excused flake passes on its rerun as before, still said.
//
// Browser harnesses are never rerun here: `pnpm verify` is left as it is.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

/** How far back a flake counts toward failing its file outright. */
export const FLAKE_WINDOW_DAYS = 7;
/** How many flakes of one file in the window fail it outright, this one included. */
export const FLAKES_TO_FAIL = 2;
/** The artifacts a flake list is uploaded as: `flakes-<anything>`. */
export const FLAKE_ARTIFACT_PREFIX = "flakes-";

/**
 * What a vitest JSON report says failed: each failed file, relative to
 * `root`, with the full names of the tests that failed in it (a file that
 * failed to load, with no test failed, names "(the file)").
 */
export function failedIn(report, root) {
  const files = [];
  for (const result of report?.testResults ?? []) {
    if (result.status !== "failed") continue;
    const tests = (result.assertionResults ?? []).filter((one) => one.status === "failed").map((one) => one.fullName ?? one.title);
    files.push({ file: relative(root, result.name), tests: tests.length ? tests : ["(the file)"] });
  }
  return files;
}

/**
 * The flakes: every test that failed in the first run, in a file the rerun
 * passed. A file that failed again is not a flake, it is a failure.
 */
export function flakesOf(first, rerun, at, run) {
  const stillFailing = new Set(rerun.map((one) => one.file));
  return first.filter((one) => !stillFailing.has(one.file)).flatMap((one) => one.tests.map((test) => ({ file: one.file, test, at, run })));
}

/** Whether a flake is excused by `tests/flakes.json`: its file named, and its test too when the excuse names one. */
export function excuseFor(flake, excuses) {
  return (excuses ?? []).find((one) => one.file === flake.file && (one.test === undefined || one.test === flake.test) && typeof one.reason === "string" && one.reason.trim().length > 0);
}

/**
 * The files that fail outright: a file with this run's flake and at least
 * one more in the window, counted once a run (the node 22 and node 24 shards
 * of one run are one flake), and not excused.
 */
export function repeated(flakes, history, excuses, now = new Date()) {
  const since = now.getTime() - FLAKE_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const out = [];
  for (const file of new Set(flakes.map((one) => one.file))) {
    const mine = flakes.filter((one) => one.file === file);
    if (mine.every((one) => excuseFor(one, excuses))) continue;
    const runs = new Set([...history, ...mine].filter((one) => one.file === file && Date.parse(one.at) >= since).map((one) => one.run));
    if (runs.size >= FLAKES_TO_FAIL) out.push({ file, runs: [...runs], tests: [...new Set(mine.map((one) => one.test))] });
  }
  return out;
}

const escapeData = (text) => String(text).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const escapeProperty = (text) => escapeData(text).replace(/:/g, "%3A").replace(/,/g, "%2C");

/** A GitHub workflow command: `::warning file=…,title=…::message`. */
export function annotation(level, { file, title }, message) {
  return `::${level} file=${escapeProperty(file)},title=${escapeProperty(title)}::${escapeData(message)}`;
}

/** The job summary's lines for this run's flakes, and the files that now fail outright. */
export function summaryOf(flakes, failing, excuses) {
  if (!flakes.length) return "";
  const lines = ["### Flaky unit tests", "", "Failed, then passed when the file ran again. Each is filed on Graview HQ by the next dev-sync pass.", "", "| File | Test | |", "|---|---|---|"];
  for (const flake of flakes) {
    const excuse = excuseFor(flake, excuses);
    const fails = failing.some((one) => one.file === flake.file);
    lines.push(`| \`${flake.file}\` | ${flake.test.replace(/\|/g, "\\|")} | ${fails ? `**fails: flaked in ${FLAKES_TO_FAIL} runs this week**` : excuse ? `excused: ${excuse.reason}` : "flaked"} |`);
  }
  return `${lines.join("\n")}\n`;
}

/** `tests/flakes.json`'s excuses: `{ excused: [{ file, test?, reason }] }`. */
export function readExcuses(root) {
  try {
    const parsed = JSON.parse(readFileSync(join(root, "tests/flakes.json"), "utf8"));
    return Array.isArray(parsed.excused) ? parsed.excused : [];
  } catch {
    return [];
  }
}

async function github(path, token) {
  const response = await fetch(`https://api.github.com${path}`, { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" } });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
  return response;
}

/**
 * Every flake CI recorded in `repo` since `since` (a Date): the `flakes-*`
 * artifacts of its runs, each downloaded and read. With `branch`, only runs
 * on that branch. Each flake carries its artifact's branch.
 */
export async function recordedFlakes({ repo, token, since, branch }) {
  const found = [];
  const scratch = mkdtempSync(join(tmpdir(), "graview-flakes-"));
  try {
    for (let page = 1; page <= 10; page += 1) {
      const { artifacts } = await (await github(`/repos/${repo}/actions/artifacts?per_page=100&page=${page}`, token)).json();
      for (const artifact of artifacts) {
        if (!artifact.name.startsWith(FLAKE_ARTIFACT_PREFIX) || artifact.expired) continue;
        if (Date.parse(artifact.created_at) < since.getTime()) continue;
        if (branch && artifact.workflow_run?.head_branch !== branch) continue;
        const zip = join(scratch, `${artifact.id}.zip`);
        writeFileSync(zip, Buffer.from(await (await github(`/repos/${repo}/actions/artifacts/${artifact.id}/zip`, token)).arrayBuffer()));
        const listed = JSON.parse(execFileSync("unzip", ["-p", zip], { encoding: "utf8" }));
        for (const flake of listed.flakes ?? []) found.push({ ...flake, branch: artifact.workflow_run?.head_branch });
      }
      // Newest first: once a page ends before the window, the rest are older.
      if (artifacts.length < 100 || Date.parse(artifacts.at(-1).created_at) < since.getTime()) break;
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  return found;
}
