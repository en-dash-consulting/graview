#!/usr/bin/env node
// The flaky unit tests CI recorded (scripts/lib/flakes.mjs), one per test,
// with each run it flaked in: what the dev-sync pass files on Graview HQ.
//
//   node scripts/flakes.mjs                  main's runs, the last 7 days
//   node scripts/flakes.mjs --days 14 --branch batch/0-3-1
//   node scripts/flakes.mjs --all-branches
//
// The token is GH_TOKEN or GITHUB_TOKEN, or with neither, that of the
// account GRAVIEW_GH_USER names (`gh auth token --user`); the repository GITHUB_REPOSITORY,
// or en-dash-consulting/graview. Prints JSON: [{ lesson, file, test, runs: [{ run, at, where, sha, branch }] }],
// the most runs first; `lesson` is the HQ lesson id the pass files it under,
// the same for the same test every time.
import { createHash } from "node:crypto";
import { basename } from "node:path";
import { execFileSync } from "node:child_process";
import { recordedFlakes } from "./lib/flakes.mjs";
import { tokenFor } from "./lib/on-github.mjs";

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const days = Number(value("--days", "7"));
const branch = args.includes("--all-branches") ? undefined : value("--branch", "main");
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || tokenFor(process.env, (args) => execFileSync("gh", args, { encoding: "utf8" }));
if (!token) {
  console.error("Set GRAVIEW_GH_USER (or GH_TOKEN) to read CI's flake lists.");
  process.exit(2);
}
const repo = process.env.GITHUB_REPOSITORY ?? "en-dash-consulting/graview";
const found = await recordedFlakes({ repo, token, since: new Date(Date.now() - days * 24 * 60 * 60 * 1000), branch });

const byTest = new Map();
for (const flake of found) {
  const key = `${flake.file}\u0000${flake.test}`;
  const one = byTest.get(key) ?? { lesson: lessonId(flake), file: flake.file, test: flake.test, runs: [] };
  one.runs.push({ run: flake.run, at: flake.at, where: flake.where, sha: flake.sha, branch: flake.branch });
  byTest.set(key, one);
}
/** `lesson:flaky-<file's name>-<six hex of the test's name>`. */
function lessonId({ file, test }) {
  const stem = basename(file).replace(/\.test\.tsx?$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  return `lesson:flaky-${stem}-${createHash("sha1").update(test).digest("hex").slice(0, 6)}`;
}
const listed = [...byTest.values()].sort((a, b) => b.runs.length - a.runs.length);
process.stdout.write(`${JSON.stringify(listed, null, 2)}\n`);
