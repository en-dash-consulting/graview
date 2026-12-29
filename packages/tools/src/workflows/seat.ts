import type { AnySchema, GraviewApp, Store } from "@graview/core";
import { declaredWorkflows, isWorkflowOwner, workflowOwnersOf } from "@graview/core/workflows";
import type { HostAi } from "../ai.js";
import type { WorkflowTools } from "../agent/workflow-tools.js";
import { runWorkflow } from "./run.js";
import type { FarApps, RunWorkflowOptions, WorkflowLog } from "./types.js";

/**
 * WHAT A HOST HANDS AN OWNER'S SEAT (Roadmap f-jobs-declared): a way to run
 * the app's workflows over its store, kept in its log, an agent step asking
 * its model — `createToolRuntime(store, { workflows: seatWorkflows(…) })`
 * then lists `run_workflow`, and with `edit` (the host's write of the
 * declaration) `pause_workflow` and `resume_workflow`. A run is the app's
 * own actor's, `workflow:<name>`, whoever pressed it.
 */
export function seatWorkflows<S extends AnySchema>(options: {
  readonly app: GraviewApp<S>;
  readonly store: Store<S>;
  readonly log: WorkflowLog;
  readonly ai?: HostAi;
  /** The host's way into other apps, for a step that names another app's kind or act. */
  readonly farApps?: FarApps;
  /** The host's binding, for a workflow that reaches a kind it keeps (`RunWorkflowOptions.host`). */
  readonly host?: RunWorkflowOptions["host"];
  /** The host's way to tell a person, and who a person is now, for a nudge step (`RunWorkflowOptions.tell`, `member`). */
  readonly tell?: RunWorkflowOptions["tell"];
  readonly member?: RunWorkflowOptions["member"];
  /** Who set a workflow is now, so a run acts with no more than they may (`RunWorkflowOptions.setter`). */
  readonly setter?: RunWorkflowOptions["setter"];
  readonly edit?: WorkflowTools["edit"];
}): WorkflowTools {
  return {
    // Read at each call: a pause the host wrote is what the next call sees.
    declared: () => Object.entries(declaredWorkflows(options.app) ?? {}).map(([name, one]) => ({ name, title: one.title, status: one.status === "paused" ? "paused" : "active" })),
    run: (name, { dryRun, who }) =>
      runWorkflow({
        app: options.app,
        store: options.store,
        workflow: name,
        log: options.log,
        trigger: { kind: "byHand", ...(who !== undefined ? { who } : {}) },
        ...(dryRun ? { dryRun: true } : {}),
        ...(options.ai ? { ai: options.ai } : {}),
        ...(options.farApps ? { farApps: options.farApps } : {}),
        ...(options.host ? { host: options.host } : {}),
        ...(options.tell ? { tell: options.tell } : {}),
        ...(options.member ? { member: options.member } : {}),
        ...(options.setter ? { setter: options.setter } : {}),
      }),
    owns: (seat) => isWorkflowOwner(seat, workflowOwnersOf(options.store.policy)),
    ...(options.edit ? { edit: options.edit } : {}),
  };
}
