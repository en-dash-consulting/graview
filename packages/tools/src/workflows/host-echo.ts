import type { WorkflowLog } from "./types.js";

/*
 * WHAT A WORKFLOW'S RUNS ASKED THE HOST TO CHANGE, AND WHEN (Graview HQ
 * feature:f-host-backed-kinds): noted the moment a run asks the host's act,
 * before the host answers, beside the log the runs are kept in. A host that
 * says its change while the run is still waiting, or plainly with no
 * request, is matched against it (`workflowsOnHostChanged`), so a workflow
 * acting on the kind it starts on never wakes itself, however the timing falls.
 */

/** How long the records a run asked the host to change are its own change, when the host does not say whose it was (ms). */
export const HOST_ECHO_MS = 60_000;

const ASKED = new WeakMap<WorkflowLog, Map<string, { readonly id: string; readonly at: number }[]>>();

/** A run of `workflow` is asking the host to change `id` at `at`. */
export function noteHostAsk(log: WorkflowLog, workflow: string, id: string, at: number): void {
  let byWorkflow = ASKED.get(log);
  if (!byWorkflow) ASKED.set(log, (byWorkflow = new Map()));
  const kept = (byWorkflow.get(workflow) ?? []).filter((one) => at - one.at < HOST_ECHO_MS);
  kept.push({ id, at });
  byWorkflow.set(workflow, kept);
}

/** The records `workflow`'s runs asked the host to change within `HOST_ECHO_MS` before `now`. */
export function askedOfHost(log: WorkflowLog, workflow: string, now: number): ReadonlySet<string> {
  return new Set((ASKED.get(log)?.get(workflow) ?? []).filter((one) => now - one.at < HOST_ECHO_MS && one.at <= now + HOST_ECHO_MS).map((one) => one.id));
}
