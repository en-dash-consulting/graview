/**
 * `@graview/core/workflows` — WHAT THE APP DOES ON ITS OWN, AND WHEN
 * (Roadmap f-jobs-declared).
 *
 * The declaration's `workflows`, read: their shape (`WorkflowSpec`), the
 * closed set of step kinds (`STEP_KINDS`) and what each may name
 * (`workflowWorldOfDocument`, `workflowWorldOfApp`), each resolved with its
 * defaults (`workflowsOf`, dreaming among them), said in a sentence
 * (`workflowWords`), when it next runs on its clock (`nextRunAt`), what a
 * commit starts (`triggeredBy`) and what the checker says of them
 * (`workflowFindings`). Running one is
 * `@graview/tools/workflows`' (`runWorkflow`). An entry of its own, on no
 * page: nothing a page draws runs a workflow.
 */
export type { ActStep, AgentStep, ArchiveStep, ClassifyFloorRule, ClassifyStep, NudgeStep, PublishStep, GenerateFrom, GenerateStep, GenerateWindow, AppWorkflows, WorkflowApproval, WorkflowDeclaration, WorkflowOver, WorkflowSetter, WorkflowStep, WorkflowTrigger, WorkflowValue } from "./workflow-shape.js";
export { MOST_NUDGE_SAYS, MOST_STEPS, MOST_WORKFLOWS } from "./workflow-shape.js";
export { kindNoun, STEP_KINDS, stepKindOf, stepShapes, type KindNoun, type StepCheck, type StepKind, type StepKindKey, type StepShapes, type WorkflowFinding } from "./workflows/steps.js";
export { actStep, keyFields } from "./workflows/step-act.js";
export { agentStep } from "./workflows/step-agent.js";
export { classifyApplies, classifyAsks, classifyStep, classifyWords, floorLabel, linksIn, type FloorReading } from "./workflows/step-classify.js";
export { actsMaking, generateStep } from "./workflows/step-generate.js";
export { datesIn, generateWants, windowDays, type GenerateReading, type GenerateWants, type WantedRecord } from "./workflows/generate.js";
export { DEFAULT_GENERATE_KEY, MOST_GENERATED, MOST_WINDOW_DAYS } from "./workflows/generate-words.js";
export { afterMs, afterWords, archiveStep } from "./workflows/step-archive.js";
export { publishStep } from "./workflows/step-publish.js";
export { nudgeStep } from "./workflows/step-nudge.js";
export { followsFindings, keeps, policiesOf, policyApplies, policyInstruction, type WorkflowPolicy } from "./workflows/policies.js";
export { workflowWorldOfApp, workflowWorldOfDocument, type WorkflowConnection, type WorkflowWorld } from "./workflows/world.js";
export { WorkflowSpec, WorkflowStepSpec, WorkflowTriggerSpec, WorkflowsSpec } from "./document/workflow-spec.js";
export { declaredWorkflows, DREAMING, dreamingWorkflow, resolveWorkflow, workflowAuthor, workflowReach, workflowSeat, workflowsOf, type ResolvedWorkflow } from "./workflows/resolve.js";
export { seesWorkflowSetters, workflowSettersSeenBy } from "./document/maker-reach.js";
export { actsNamedBy, documentOwnersOf, isWorkflowOwner, reachesAnotherApp, setterAsKept, withoutWorkflowSetters, workflowOwnersOf, workflowsSetBy, type WorkflowBeyondItsSetter, WORKFLOW_SETTER_REFUSED, workflowSetterOf, workflowSetterRefusal } from "./workflows/setter.js";
export { scheduleOf, scheduleOfCron, scheduleOfWords, scheduleWords, SCHEDULE_WORDS, type Schedule } from "./workflows/schedule.js";
export { nextOf, nextRunAt } from "./workflows/next.js";
export { triggerWords, workflowWords } from "./workflows/words.js";
export { triggeredBy, workflowOrigin, type FiredTrigger, type HostChange, type WorkflowCommit, type WorkflowOrigin } from "./workflows/triggered.js";
export { documentWorkflowFindings, workflowFindings, workflowFindingsOf, type WorkflowCheckOptions } from "./workflows/findings.js";
export { farArgsFindings, farNamesOf, farReachOf, farReferenceFindings, farReferenceOf, farWords, isFarReference, type FarActShape, type FarAppResolver, type FarAppShape, type FarCheck, type FarReach, type FarReference } from "./workflows/far.js";
export { linksAnotherApp, reachedByWrites, type ReachedByWrites } from "./workflows/reached.js";
export { keyedId, recordsOver, workflowKey, workflowSpecHash, workflowValue } from "./workflows/values.js";
