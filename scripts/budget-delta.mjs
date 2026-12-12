#!/usr/bin/env node
/**
 * WHAT A BUILD ADDS TO EVERY BYTE BUDGET (`.ndx/rex/workflow.md` rule 7).
 *
 * Measures every entry a test holds to a byte ceiling (`lib/budget-delta.mjs`)
 * and says each one's change from a base, every row, a zero row too. Run
 * after `pnpm build`, since Cloud's worker is measured from `dist/`.
 *
 *   node scripts/budget-delta.mjs --save <file>         measure, and keep every entry in <file> (on the base, after its first build)
 *   node scripts/budget-delta.mjs --against <file>      measure, and print the table of every entry against <file>
 *   node scripts/budget-delta.mjs --against <base> --now <file>   compare two kept measures without measuring
 *
 * `--save` and `--against` together keep this measure and compare it. With
 * `GITHUB_STEP_SUMMARY` set, the table is added to the job's summary too.
 */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { budgetDeltas, deltaMarkdown, measureEveryBudget } from "./lib/budget-delta.mjs";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name) => {
  const at = args.indexOf(name);
  if (at === -1) return undefined;
  const value = args[at + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} takes a file`);
  return value;
};
const save = option("--save");
const against = option("--against");
const nowFile = option("--now");
if (!save && !against) {
  process.stderr.write("usage: node scripts/budget-delta.mjs --save <file> | --against <file> [--now <file>]\n");
  process.exit(2);
}

const commit = () => {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
};
const read = (file) => JSON.parse(readFileSync(file, "utf8"));

let now;
if (nowFile) now = read(nowFile);
else {
  const entries = await measureEveryBudget(repo, { log: (name) => process.stderr.write(`measuring ${name}\n`) });
  now = { commit: commit(), entries };
}
if (save) {
  writeFileSync(save, `${JSON.stringify(now, null, 2)}\n`);
  process.stderr.write(`kept ${now.entries.length} entries at ${now.commit} in ${save}\n`);
}
if (against) {
  const base = read(against);
  const table = deltaMarkdown(budgetDeltas(base.entries, now.entries), { base: base.commit, now: now.commit });
  process.stdout.write(`${table}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`);
}
