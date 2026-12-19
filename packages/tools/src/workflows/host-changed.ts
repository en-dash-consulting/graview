import type { AnySchema } from "@graview/core";
import { triggeredBy, workflowsOf, type HostChange } from "@graview/core/workflows";
import { askedOfHost } from "./host-echo.js";
import { runWorkflow } from "./run.js";
import type { RunWorkflowOptions, WorkflowRun } from "./types.js";

/*
 * WHAT THE HOST'S CHANGE STARTS (Graview HQ feature:f-host-backed-kinds).
 * The host tells the room that records of a kind it keeps changed — the
 * same change it hands the handler's `hostChanged` — and here every
 * workflow that starts on it (`{ "hostChanged": "<kind>" }`) and says the
 * seat it acts as (`runsAs`) runs once, as that seat: it reads the records
 * the host named through `host`, as that seat is served them, and asks the
 * host's acts as that seat. A workflow that says no seat is never started.
 * A change one of its own runs asked for (`HostChange.by`) never starts it
 * again; another's carries the chain, which stops at `chainLimit`. A host
 * that says its change plainly is held to the same: the records a run of
 * the workflow asked the host to change in the last `HOST_ECHO_MS` (noted
 * as it asks, before the host answers) are not a change that starts it
 * again, so a workflow that acts on the kind it starts on never wakes
 * itself. The cost: an outside change to one of those records within that
 * minute is not seen as one, and when the host names the whole kind rather
 * than its records, any such record holds the run back.
 */

/** Every workflow the host's change starts, each run once and kept in the host's log; none when none starts on it. */
export async function workflowsOnHostChanged<S extends AnySchema>(options: Omit<RunWorkflowOptions<S>, "workflow" | "trigger"> & { readonly changed: HostChange }): Promise<WorkflowRun[]> {
  const { changed, ...rest } = options;
  const runs: WorkflowRun[] = [];
  for (const workflow of workflowsOf(options.app)) {
    if (workflow.builtIn) continue;
    const fired = triggeredBy(workflow, { hostChanged: changed }, options.store);
    if (fired.length === 0) continue;
    const by = fired.find((one) => one.by)?.by;
    let records = [...new Set(fired.flatMap((one) => one.records))];
    if (changed.by === undefined) {
      // What its own runs asked the host to change, said back plainly: not a change that starts it again.
      const now = options.now === undefined ? Date.now() : new Date(options.now).getTime();
      const echoed = askedOfHost(options.log, workflow.name, now);
      if (echoed.size > 0) {
        if (records.length === 0) continue;
        records = records.filter((id) => !echoed.has(id));
        if (records.length === 0) continue;
      }
    }
    runs.push(await runWorkflow({ ...rest, workflow: workflow.name, trigger: { kind: "hostChanged", of: changed.kind, records, ...(by ? { by } : {}) } }));
  }
  return runs;
}
