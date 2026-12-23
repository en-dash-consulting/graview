/*
 * `@graview/tools/workflows` — RUNNING WHAT THE APP DOES ON ITS OWN
 * (Roadmap f-jobs-declared, f-job-idempotency, f-job-pause-dry-run).
 *
 * `runWorkflow` runs one of the declaration's workflows once, as an
 * automated system author (`workflow:<name>`, named by its title) — or,
 * for one that says `runsAs`, as that role's seat — every
 * op it makes under one `lineage.run` so Activity reads the run as one
 * row. Each step goes to its runner (`STEP_RUNNERS`, keyed as core's
 * `STEP_KINDS` are) and every change through one door that applies,
 * previews, suggests or lets it go. The host keeps the runs
 * (`WorkflowLog`, `memoryWorkflowLog`). `workflowsOnHostChanged` runs
 * what the host's change to a kind it keeps starts. On no page.
 */
export { runWorkflow } from "./workflows/run.js";
export { memoryWorkflowLog } from "./workflows/log.js";
export { STEP_RUNNERS, stepRunnerOf } from "./workflows/steps.js";
export { runActStep } from "./workflows/run-act.js";
export { runAgentStep } from "./workflows/run-agent.js";
export { runGenerateStep } from "./workflows/run-generate.js";
export { runArchiveStep } from "./workflows/run-archive.js";
export { askedOf, type Asked, type AskedOptions } from "./workflows/ask.js";
export { runClassifyStep } from "./workflows/run-classify.js";
export { runPublishStep } from "./workflows/run-publish.js";
export { MOST_NUDGES, nudgeKey, runNudgeStep } from "./workflows/run-nudge.js";
export { MOST_CHAIN } from "./workflows/types.js";
export type { ChangeOutcome, FarActAnswer, FarActCall, FarApp, FarApps, FarOrigin, FarReached, FarStepChange, FarWrite, NudgeAnswer, NudgeAsk, NudgePerson, RunWorkflowOptions, SpendSaid, StepChange, StepContext, StepRunner, StepSpend, WorkflowLog, WorkflowOutcome, WorkflowPublished, WorkflowRun, WorkflowRunTrigger, WorkflowSpend, WorkflowTold } from "./workflows/types.js";
export { farAppShapeOf, farAppsOver, type FarHome } from "./workflows/far.js";
export { seatWorkflows } from "./workflows/seat.js";
export { workflowsOnHostChanged } from "./workflows/host-changed.js";
export { HOST_ECHO_MS } from "./workflows/host-echo.js";
export type { WorkflowTools } from "./agent/workflow-tools.js";
