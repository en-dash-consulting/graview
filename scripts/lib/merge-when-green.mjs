/**
 * WHEN A PULL REQUEST MAY MERGE. A pure decision over what `gh pr view
 * --json state,mergeStateStatus,statusCheckRollup` answers, so the rules are
 * held by a test rather than by a shell loop written afresh each time (one
 * such loop merged on the first two of nine checks, another reused the PR
 * number's variable for a count).
 *
 * - Any check that failed, was cancelled or timed out: red, never merge.
 * - GitHub's own verdict decides the rest: CLEAN merges; BEHIND updates the
 *   branch from main (main requires it up to date) and waits; anything else
 *   (BLOCKED while required checks run, UNKNOWN while it computes) waits.
 * - CLEAN with a check still running waits too: a check outside the required
 *   set still has to finish green before anything lands.
 */
const BAD = new Set(["FAILURE", "CANCELLED", "TIMED_OUT", "ACTION_REQUIRED", "STARTUP_FAILURE", "ERROR"]);
const DONE = new Set(["SUCCESS", "SKIPPED", "NEUTRAL"]);

/** One check's outcome: a check run's conclusion, or a status context's state. */
export const outcomeOf = (check) => (check.conclusion || check.state || "PENDING").toUpperCase();

/**
 * @param {{ state: string, mergeStateStatus?: string, statusCheckRollup?: Array<{ name?: string, context?: string, conclusion?: string, state?: string }> }} pr
 * @returns {{ do: "merge" | "wait" | "update" | "stop", why: string, failed?: string[] }}
 */
export function decide(pr) {
  if (pr.state === "MERGED") return { do: "stop", why: "already merged" };
  if (pr.state === "CLOSED") return { do: "stop", why: "closed without merging" };
  const checks = pr.statusCheckRollup ?? [];
  const failed = checks.filter((check) => BAD.has(outcomeOf(check))).map((check) => check.name ?? check.context ?? "a check");
  if (failed.length) return { do: "stop", why: `red: ${failed.join(", ")}`, failed };
  const status = (pr.mergeStateStatus ?? "UNKNOWN").toUpperCase();
  if (status === "BEHIND") return { do: "update", why: "behind main; updating the branch" };
  if (status === "DIRTY") return { do: "stop", why: "conflicts with main; resolve them by hand" };
  const running = checks.filter((check) => !DONE.has(outcomeOf(check))).length;
  if (status === "CLEAN" && checks.length > 0 && running === 0) return { do: "merge", why: `clean, ${checks.length} checks green` };
  return { do: "wait", why: `${status.toLowerCase()}, ${checks.length - running} of ${checks.length} checks green` };
}
