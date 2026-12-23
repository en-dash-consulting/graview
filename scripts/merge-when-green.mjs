#!/usr/bin/env node
/**
 * Merge a pull request once it is green, and only then.
 *
 *   node scripts/merge-when-green.mjs <number> [--every 30] [--for 120]
 *
 * Polls `gh pr view` every `--every` seconds for at most `--for` minutes and
 * does what `scripts/lib/merge-when-green.mjs` decides: merges (a merge
 * commit) when GitHub calls it CLEAN and every check is green, updates a
 * branch that is behind main (a release branch stops instead: its Nightly
 * must run on the tree main gets), and stops on a red check, a conflict or a
 * closed pull request. Exits 0 once merged, 1 otherwise. gh's own login is
 * used; set GH_TOKEN for another account.
 */
import { execFileSync } from "node:child_process";
import { decide } from "./lib/merge-when-green.mjs";

const args = process.argv.slice(2);
const number = args.find((arg) => /^\d+$/.test(arg));
const option = (name, fallback) => {
  const at = args.indexOf(name);
  return at === -1 ? fallback : Number(args[at + 1]);
};
if (!number) {
  process.stderr.write("usage: node scripts/merge-when-green.mjs <pull request number> [--every 30] [--for 120]\n");
  process.exit(1);
}
const every = option("--every", 30) * 1000;
const until = Date.now() + option("--for", 120) * 60_000;
const gh = (...rest) => execFileSync("gh", rest, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
/** Runs gh; answers nothing when it succeeded, and gh's last words when it was refused. */
const attempt = (...rest) => {
  try {
    gh(...rest);
    return undefined;
  } catch (error) {
    const said = String(error.stderr || error.message).trim().split("\n").filter(Boolean);
    return said.at(-1) ?? "no reason given";
  }
};

for (;;) {
  const pr = JSON.parse(gh("pr", "view", number, "--json", "state,headRefName,mergeStateStatus,statusCheckRollup"));
  const next = decide(pr);
  process.stdout.write(`#${number}: ${next.why}\n`);
  if (next.do === "merge") {
    // GitHub refuses a merge while another is in progress, or when main moved
    // since the read: say so and read the pull request again next round.
    const refused = attempt("pr", "merge", number, "--merge");
    if (!refused) {
      process.stdout.write(`#${number}: merged\n`);
      process.exit(0);
    }
    process.stdout.write(`#${number}: the merge was refused (${refused}); reading it again\n`);
  }
  if (next.do === "stop") process.exit(pr.state === "MERGED" ? 0 : 1);
  if (next.do === "update") {
    const refused = attempt("pr", "update-branch", number);
    if (refused) process.stdout.write(`#${number}: the update was refused (${refused}); reading it again\n`);
  }
  if (Date.now() > until) {
    process.stdout.write(`#${number}: still not green; stopped waiting\n`);
    process.exit(1);
  }
  await new Promise((done) => setTimeout(done, every));
}
